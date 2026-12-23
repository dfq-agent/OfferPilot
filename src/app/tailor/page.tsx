'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Briefcase,
  Check,
  Copy,
  Download,
  Flame,
  Loader2,
  Printer,
  SlidersHorizontal,
  Sparkles,
  Target,
  X,
} from 'lucide-react';
import {
  STRUCTURED_PRESETS,
  type ResumeTemplateId,
  type StructuredResume,
} from '@/lib/resume-schema';
import { computeResumeBulletDiffs } from '@/lib/review-types';
import { A4ResumeCanvas, buildA4ResumeHtml } from '@/components/A4ResumeCanvas';
import { useWorkspace } from '@/components/WorkspaceProvider';
import {
  getByokHeaders,
  loadStudioUiState,
  saveStudioUiState,
} from '@/lib/client-settings';

interface VariantRecord {
  id: string;
  companyName: string;
  targetRole: string;
  targetJd: string;
  data: StructuredResume;
  matchedKeywords: string[];
  missingKeywords: string[];
  hrGreeting: string;
  followUpMessage: string;
  matchScore: number;
  createdAt: string;
}

interface ResumeDocumentRecord {
  id: string;
  title: string;
  templateId: ResumeTemplateId;
  density: 'normal' | 'compact';
  data: StructuredResume;
  variants: VariantRecord[];
}

export default function TailorByJdPage() {
  const { byok, activeTarget, generateTargetIntel } = useWorkspace();

  const [loading, setLoading] = useState(true);
  const [doc, setDoc] = useState<ResumeDocumentRecord | null>(null);
  const [activeVariantId, setActiveVariantId] = useState<string | null>(null);

  const [jdCompany, setJdCompany] = useState('');
  const [jdRole, setJdRole] = useState('');
  const [jdText, setJdText] = useState('');
  const [tailoring, setTailoring] = useState(false);
  const [addingApp, setAddingApp] = useState(false);
  const [copiedKey, setCopiedKey] = useState('');
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const flash = (type: 'ok' | 'err', text: string) => {
    setNotice({ type, text });
    setTimeout(() => setNotice((p) => (p?.text === text ? null : p)), 4800);
  };

  useEffect(() => {
    const saved = loadStudioUiState();
    setJdCompany(saved.jdCompany || activeTarget?.company || '');
    setJdRole(saved.jdRole || activeTarget?.role || '');
    setJdText(saved.jdText || activeTarget?.jd || '');

    try {
      const handoffRaw = window.sessionStorage.getItem('offerpilot_tailor_handoff');
      if (handoffRaw) {
        const handoff = JSON.parse(handoffRaw) as { company?: string; role?: string };
        window.sessionStorage.removeItem('offerpilot_tailor_handoff');
        if (handoff.company && handoff.role) {
          setNotice({
            type: 'ok',
            text: `已从「每日直投岗」带入「${handoff.company} · ${handoff.role}」完整官方 JD，点下方按钮立即定制简历！`,
          });
        }
      }
    } catch {
      // ignore
    }

    fetch('/api/resume/documents')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.documents?.[0]) {
          const first = data.documents[0] as ResumeDocumentRecord;
          setDoc(first);
          if (saved.activeVariantId && first.variants.some((v) => v.id === saved.activeVariantId)) {
            setActiveVariantId(saved.activeVariantId);
          } else if (first.variants[0]) {
            setActiveVariantId(first.variants[0].id);
          }
        }
      })
      .finally(() => setLoading(false));
  }, [activeTarget?.company, activeTarget?.role, activeTarget?.jd]);

  useEffect(() => {
    if (loading) return;
    saveStudioUiState({ jdCompany, jdRole, jdText, activeVariantId });
  }, [loading, jdCompany, jdRole, jdText, activeVariantId]);

  const activeVariant = useMemo(
    () => (doc && activeVariantId ? doc.variants.find((v) => v.id === activeVariantId) || null : null),
    [doc, activeVariantId]
  );

  const diffReport = useMemo(() => {
    if (!doc || !activeVariant) return null;
    return computeResumeBulletDiffs(doc.data, activeVariant.data);
  }, [doc, activeVariant]);

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(''), 1800);
    } catch {
      flash('err', '复制失败，请手动选中复制');
    }
  };

  const handleTailor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!doc) return;
    if (!jdRole.trim() || jdText.trim().length < 15) {
      flash('err', '请填写目标岗位，并粘贴至少 15 字的岗位 JD');
      return;
    }
    setTailoring(true);
    try {
      const res = await fetch(`/api/resume/documents/${doc.id}/tailor`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...getByokHeaders(byok) },
        body: JSON.stringify({
          companyName: jdCompany.trim() || '目标公司',
          targetRole: jdRole.trim(),
          targetJd: jdText.trim(),
          data: doc.data,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '生成定制版失败');
      setDoc({ ...doc, variants: [data.variant, ...doc.variants] });
      setActiveVariantId(data.variant.id);
      generateTargetIntel({
        company: jdCompany.trim() || data.variant.companyName,
        role: jdRole.trim(),
        jd: jdText.trim(),
        openPanel: false,
      });
      flash(
        'ok',
        `已生成「${data.variant.companyName}」专属定制版（匹配度 ${data.variant.matchScore} 分），下方可查看红绿逐句改动对照！`
      );
    } catch (err) {
      flash('err', err instanceof Error ? err.message : '按 JD 定制失败');
    } finally {
      setTailoring(false);
    }
  };

  const handleSyncToApply = async (v: VariantRecord) => {
    setAddingApp(true);
    try {
      const res = await fetch('/api/applications', {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...getByokHeaders(byok) },
        body: JSON.stringify({
          company: v.companyName || '目标公司',
          role: v.targetRole,
          channel: 'Boss直聘',
          jdText: v.targetJd,
          status: 'planned',
          variantId: v.id,
          hrGreeting: v.hrGreeting,
          followUpMessage: v.followUpMessage,
          autoGenerateIcebreaker: false,
        }),
      });
      if (!res.ok) throw new Error('同步失败');
      flash('ok', `已同步「${v.companyName} · ${v.targetRole}」到投递作战台！`);
    } catch {
      flash('err', '同步投递作战台失败');
    } finally {
      setAddingApp(false);
    }
  };

  const handleExportPdf = () => {
    if (!doc) return;
    const resumeToExport = activeVariant ? activeVariant.data : doc.data;
    const html = buildA4ResumeHtml(resumeToExport, doc.templateId, doc.density, { autoPrint: true });
    const win = window.open('', '_blank');
    if (!win) {
      flash('err', '浏览器拦截了打印窗口，请允许弹出窗口或点击「可编辑 HTML」');
      return;
    }
    win.document.open();
    win.document.write(html);
    win.document.close();
  };

  const handleDownloadHtml = () => {
    if (!doc) return;
    const resumeToExport = activeVariant ? activeVariant.data : doc.data;
    const html = buildA4ResumeHtml(resumeToExport, doc.templateId, doc.density, { editable: true });
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${resumeToExport.profile.name || '简历'}-${activeVariant?.companyName || '定制版'}.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return (
      <div className="flex min-h-[45vh] items-center justify-center gap-2.5 text-sm text-[#65786E]">
        <Loader2 className="h-5 w-5 animate-spin text-[#0F3D2E]" />
        正在加载按 JD 定制工作台...
      </div>
    );
  }

  if (!doc) {
    return (
      <div className="minimal-card mx-auto max-w-xl space-y-4 rounded-3xl p-10 text-center">
        <SlidersHorizontal className="mx-auto h-8 w-8 text-[#0F3D2E] dark:text-[#9DE0C3]" />
        <h1 className="text-xl font-bold text-[#14261E] dark:text-white">请先在第 1 步导入或创建母版简历</h1>
        <p className="text-sm text-[#65786E] dark:text-[#889E94]">
          有了母版简历后，你就可以在这里针对每家公司的 JD 派生定制版，并清楚看到红绿改动对照。
        </p>
        <Link
          href="/"
          className="minimal-btn-primary inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm"
        >
          回到第 1 步：写改简历
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {notice && (
        <div
          className={`flex items-center justify-between rounded-2xl border px-4 py-3 text-sm font-medium ${
            notice.type === 'ok'
              ? 'border-[#CBE0D5] bg-[#EBF4F0] text-[#0F3D2E] dark:border-[#1F7A5C]/40 dark:bg-[#1F7A5C]/20 dark:text-[#9DE0C3]'
              : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-500/35 dark:bg-rose-500/15 dark:text-rose-200'
          }`}
        >
          <span>{notice.text}</span>
          <button type="button" onClick={() => setNotice(null)}>
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* 顶部标题 + 下一步导航 */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="inline-block rounded-full bg-[#EBF4F0] px-3 py-1 text-xs font-bold text-[#0F3D2E] dark:bg-[#1F7A5C]/25 dark:text-[#9DE0C3]">
            STEP 02 · 按 JD 定制（母版零污染）
          </span>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-[#14261E] dark:text-white">
            贴入目标岗位 JD，生成专属定制版与红绿改动对照
          </h1>
          <p className="mt-1 text-sm text-[#65786E] dark:text-[#889E94]">
            绝不改姓名学历与时间线，也不编造假技能：只自动前置匹配技能、微调 2–4 条最相关项目措辞，并顺手写好 Boss 前 17 字破冰句。
          </p>
        </div>
        <Link
          href="/prep"
          className="minimal-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-semibold"
        >
          下一步：面试准备
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

      {/* 已生成定制版本切换条 */}
      {doc.variants.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-[#65786E] dark:text-[#889E94]">已生成定制版：</span>
          {doc.variants.map((v) => (
            <button
              key={v.id}
              type="button"
              onClick={() => setActiveVariantId(v.id)}
              className={`flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                activeVariantId === v.id
                  ? 'border-[#0F3D2E] bg-[#0F3D2E] text-[#E8F7B4] shadow-xs dark:border-[#26916D] dark:bg-[#164A39]'
                  : 'border-[#E5E3DA] bg-white text-[#3D5248] hover:border-[#0F3D2E]/40 dark:border-[#20362F] dark:bg-[#121E1A] dark:text-[#C5D4CD]'
              }`}
            >
              <Target className="h-3.5 w-3.5" />
              <span>{v.companyName}</span>
              <span className="opacity-75">· {v.matchScore}分</span>
            </button>
          ))}
        </div>
      )}

      {/* 主体两栏：左 JD 输入 + 红绿改动对照；右 1:1 A4 实时成品 */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-6">
          {/* 1. JD 输入卡 */}
          <form onSubmit={handleTailor} className="minimal-card space-y-4 rounded-2xl p-6">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-[#14261E] dark:text-white">输入目标公司与岗位 JD</h2>
              <button
                type="button"
                onClick={() => {
                  const preset = STRUCTURED_PRESETS[0];
                  setJdCompany('Momenta · C&B 团队');
                  setJdRole('AI Agent 实习生');
                  setJdText(preset.sampleJd);
                }}
                className="text-xs font-semibold text-[#0F3D2E] hover:underline dark:text-[#9DE0C3]"
              >
                填入示例 JD
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <input
                value={jdCompany}
                onChange={(e) => setJdCompany(e.target.value)}
                placeholder="目标公司（如 Momenta / 小米 / 字节）"
                className="minimal-input rounded-xl px-3.5 py-2.5 text-sm"
              />
              <input
                required
                value={jdRole}
                onChange={(e) => setJdRole(e.target.value)}
                placeholder="目标岗位（如 AI Agent 实习生 / Android）"
                className="minimal-input rounded-xl px-3.5 py-2.5 text-sm"
              />
            </div>

            <textarea
              required
              rows={6}
              value={jdText}
              onChange={(e) => setJdText(e.target.value)}
              placeholder="直接把 Boss 直聘 / 牛客 / 官网上的岗位职责与任职要求粘贴到这里..."
              className="minimal-input w-full rounded-xl p-3.5 text-sm leading-relaxed"
            />

            <button
              type="submit"
              disabled={tailoring}
              className="minimal-btn-primary flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm disabled:opacity-50"
            >
              {tailoring ? <Loader2 className="h-4.5 w-4.5 animate-spin" /> : <Flame className="h-4.5 w-4.5" />}
              {tailoring ? '正在精准微调并生成红绿改动对照...' : '生成该公司专属定制简历 + 红绿改动对照'}
            </button>
          </form>

          {/* 2. 红绿改动对照卡（核心亮点：一眼看出相对母版改了哪几句！） */}
          {activeVariant && diffReport && (
            <div className="minimal-card space-y-4 rounded-2xl p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E3DA] pb-3.5 dark:border-[#20362F]">
                <div>
                  <h2 className="text-base font-bold text-[#14261E] dark:text-white">
                    改动对照 · 「{activeVariant.companyName}」匹配度 {activeVariant.matchScore} 分
                  </h2>
                  <p className="mt-0.5 text-xs text-[#65786E] dark:text-[#889E94]">
                    共微调 {diffReport.changedBullets.length} 条项目表述
                    {diffReport.reorderedSkills ? ' · 已将最匹配技能组置顶' : ''}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={addingApp}
                  onClick={() => handleSyncToApply(activeVariant)}
                  className="minimal-btn-secondary flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold"
                >
                  {addingApp ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Briefcase className="h-3.5 w-3.5" />}
                  同步进投递作战台
                </button>
              </div>

              {/* 关键词命中与缺失 */}
              <div className="flex flex-wrap gap-1.5">
                {activeVariant.matchedKeywords.map((kw, i) => (
                  <span
                    key={`m-${i}`}
                    className="rounded-lg border border-[#CBE0D5] bg-[#EBF4F0] px-2.5 py-1 text-xs font-semibold text-[#0F3D2E] dark:border-[#1F7A5C]/40 dark:bg-[#1F7A5C]/20 dark:text-[#9DE0C3]"
                  >
                    ✓ 命中：{kw}
                  </span>
                ))}
                {activeVariant.missingKeywords.map((kw, i) => (
                  <span
                    key={`x-${i}`}
                    className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-900 dark:border-amber-500/35 dark:bg-amber-500/15 dark:text-amber-300"
                  >
                    待补：{kw}
                  </span>
                ))}
              </div>

              {/* 逐句红删绿增 Diff 列表 */}
              {diffReport.changedBullets.length > 0 ? (
                <div className="space-y-3">
                  {diffReport.changedBullets.map((d, i) => (
                    <div
                      key={i}
                      className="space-y-2 rounded-xl border border-[#E5E3DA] bg-[#F7F6F1] p-3.5 text-sm dark:border-[#20362F] dark:bg-[#182823]"
                    >
                      <div className="text-xs font-bold text-[#65786E] dark:text-[#889E94]">
                        {d.expTitle} · 第 {d.bulletIndex + 1} 条改动
                      </div>
                      <div className="rounded-lg border border-rose-200 bg-rose-50/80 px-3 py-2 text-xs text-rose-900 line-through dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">
                        原句：{d.before}
                      </div>
                      <div className="rounded-lg border border-emerald-200 bg-emerald-50/90 px-3 py-2 text-sm text-emerald-950 dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-100">
                        <strong className="text-emerald-800 dark:text-emerald-300">定制后：</strong>
                        {d.after}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="rounded-xl bg-[#F7F6F1] p-3.5 text-sm text-[#65786E] dark:bg-[#182823] dark:text-[#889E94]">
                  母版与该 JD 契合度已很高，主要通过技能排序优化重点呈现。
                </p>
              )}

              {/* Boss 前 17 字破冰句 */}
              {activeVariant.hrGreeting && (
                <div className="space-y-2 rounded-xl border border-[#CBE0D5] bg-[#EBF4F0]/60 p-4 dark:border-[#1F7A5C]/40 dark:bg-[#1F7A5C]/10">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-xs font-bold text-[#0F3D2E] dark:text-[#9DE0C3]">
                      <Sparkles className="h-3.5 w-3.5" />
                      Boss 直聘破冰句（高亮为 HR 第一眼看到的前 17 字）
                    </span>
                    <button
                      type="button"
                      onClick={() => copyText('greet', activeVariant.hrGreeting)}
                      className="minimal-btn-secondary flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs"
                    >
                      {copiedKey === 'greet' ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                      {copiedKey === 'greet' ? '已复制' : '复制'}
                    </button>
                  </div>
                  <p className="text-sm leading-relaxed text-[#14261E] dark:text-[#E9F1ED]">
                    <span className="rounded bg-[#E8F7B4] px-1 font-bold text-[#0F3D2E]">
                      {activeVariant.hrGreeting.slice(0, 17)}
                    </span>
                    {activeVariant.hrGreeting.slice(17)}
                  </p>
                </div>
              )}
            </div>
          )}
        </div>

        {/* 右栏：1:1 定制成品 A4 实时预览 + 导出 */}
        <div className="space-y-3 lg:sticky lg:top-20 lg:col-span-6">
          <div className="minimal-card flex flex-wrap items-center justify-between gap-2 rounded-2xl px-4 py-3">
            <span className="text-sm font-bold text-[#14261E] dark:text-white">
              {activeVariant ? `定制成品：${activeVariant.companyName}` : '当前母版预览'}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadHtml}
                className="minimal-btn-secondary flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold"
              >
                <Download className="h-3.5 w-3.5" />
                可编辑 HTML
              </button>
              <button
                type="button"
                onClick={handleExportPdf}
                className="minimal-btn-primary flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs"
              >
                <Printer className="h-3.5 w-3.5" />
                导出 1 页 PDF
              </button>
            </div>
          </div>

          <A4ResumeCanvas
            resume={activeVariant ? activeVariant.data : doc.data}
            templateId={doc.templateId}
            density={doc.density}
          />
        </div>
      </div>
    </div>
  );
}
