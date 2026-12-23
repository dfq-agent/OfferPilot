'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  FilePenLine,
  FileSearch,
  Loader2,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import { A4ResumeCanvas } from '@/components/A4ResumeCanvas';
import { useWorkspace } from '@/components/WorkspaceProvider';
import {
  applyWritebackSuggestions,
  type ResumeWritebackSuggestion,
} from '@/lib/review-types';
import type { ResumeTemplateId, StructuredResume } from '@/lib/resume-schema';

interface ResumeDocumentRecord {
  id: string;
  title: string;
  templateId: ResumeTemplateId;
  density: 'normal' | 'compact';
  githubUrl: string;
  data: StructuredResume;
}

export default function WritebackResumePage() {
  const { latestReview, updateLatestReview } = useWorkspace();

  const [loadingDoc, setLoadingDoc] = useState(true);
  const [doc, setDoc] = useState<ResumeDocumentRecord | null>(null);
  const [suggestions, setSuggestions] = useState<ResumeWritebackSuggestion[]>([]);
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});
  const [applying, setApplying] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    fetch('/api/resume/documents')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.documents?.[0]) {
          setDoc(data.documents[0] as ResumeDocumentRecord);
        }
      })
      .finally(() => setLoadingDoc(false));
  }, []);

  useEffect(() => {
    if (latestReview?.writebackSuggestions) {
      setSuggestions(latestReview.writebackSuggestions);
      const initSel: Record<string, boolean> = {};
      for (const s of latestReview.writebackSuggestions) {
        if (!s.applied) initSel[s.id] = true;
      }
      setSelectedIds(initSel);
    }
  }, [latestReview]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const updateAfterText = (id: string, val: string) => {
    setSuggestions((prev) => prev.map((s) => (s.id === id ? { ...s, afterText: val } : s)));
  };

  const selectedCount = suggestions.filter((s) => selectedIds[s.id] && !s.applied).length;

  const handleApplyWriteback = async () => {
    if (!doc || selectedCount === 0) return;
    setApplying(true);
    setNotice(null);
    try {
      const approvedIds = suggestions.filter((s) => selectedIds[s.id] && !s.applied).map((s) => s.id);
      const { updatedResume, appliedCount } = applyWritebackSuggestions(
        doc.data,
        suggestions,
        approvedIds
      );

      if (appliedCount === 0) {
        setNotice({
          type: 'err',
          text: '未能自动定位对应原句，请先在第 1 步确认母版简历包含该项目要点，或手动复制校准句修改。',
        });
        return;
      }

      const res = await fetch(`/api/resume/documents/${doc.id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          title: doc.title,
          templateId: doc.templateId,
          density: doc.density,
          githubUrl: doc.githubUrl,
          data: updatedResume,
        }),
      });
      if (!res.ok) throw new Error('保存母版简历失败');

      setDoc({ ...doc, data: updatedResume });
      const nextSugs = suggestions.map((s) =>
        approvedIds.includes(s.id) ? { ...s, applied: true } : s
      );
      setSuggestions(nextSugs);
      if (latestReview) {
        updateLatestReview({ ...latestReview, writebackSuggestions: nextSugs });
      }
      setNotice({
        type: 'ok',
        text: `已成功将 ${appliedCount} 条面试反哺校准回写到母版简历！右侧 1:1 A4 简历已实时更新，现在可以开启下一轮面试准备了。`,
      });
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : '回写简历失败，请稍后重试',
      });
    } finally {
      setApplying(false);
    }
  };

  if (loadingDoc) {
    return (
      <div className="flex min-h-[45vh] items-center justify-center gap-2 text-sm text-[#65786E]">
        <Loader2 className="h-5 w-5 animate-spin text-[#0F3D2E]" />
        正在加载回写工作台...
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

      {/* 标题行 */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="inline-block rounded-full bg-[#EBF4F0] px-3 py-1 text-xs font-bold text-[#0F3D2E] dark:bg-[#1F7A5C]/25 dark:text-[#9DE0C3]">
            STEP 06 · 面试反哺回写简历（口径校准 · 越面越稳）
          </span>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-[#14261E] dark:text-white">
            把面试暴露的漏洞与真亮点，精准回写进母版简历
          </h1>
          <p className="mt-1 text-sm text-[#65786E] dark:text-[#889E94]">
            由你逐条审阅决定改不改（防止盲目过度优化）：勾选确认后一键写入母版，点击「开启下一轮」回到第 3 步循环进化。
          </p>
        </div>

        <Link
          href="/prep"
          className="minimal-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-semibold text-[#0F3D2E] dark:text-[#9DE0C3]"
        >
          <RotateCcw className="h-4 w-4" />
          开启下一轮：面试准备
        </Link>
      </div>

      {!latestReview || suggestions.length === 0 ? (
        <div className="minimal-card mx-auto max-w-xl space-y-4 rounded-3xl p-10 text-center">
          <FileSearch className="mx-auto h-9 w-9 text-[#0F3D2E] dark:text-[#9DE0C3]" />
          <h2 className="text-lg font-bold text-[#14261E] dark:text-white">
            还没有来自面试复盘的待回写建议
          </h2>
          <p className="text-sm text-[#65786E] dark:text-[#889E94]">
            先去第 5 步「面试复盘」贴入一段真实面试录音文字稿（或导入一场模拟面试），系统会自动提炼需要降级防穿帮或补充真实证据的简历条目。
          </p>
          <Link
            href="/review"
            className="minimal-btn-primary inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm"
          >
            前往第 5 步：面试复盘
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          {/* 左栏：待确认的红绿回写清单 */}
          <div className="space-y-4 lg:col-span-6">
            <div className="minimal-card flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4">
              <div className="text-sm">
                <span className="font-bold text-[#14261E] dark:text-white">
                  来源：{latestReview.company} · {latestReview.roundLabel}
                </span>
                <span className="ml-2 text-xs text-[#65786E] dark:text-[#889E94]">
                  共 {suggestions.length} 条候选回写
                </span>
              </div>
              <button
                type="button"
                disabled={applying || selectedCount === 0 || !doc}
                onClick={handleApplyWriteback}
                className="minimal-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs disabled:opacity-45"
              >
                {applying ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FilePenLine className="h-3.5 w-3.5" />}
                一键回写已勾选的 {selectedCount} 条到母版
              </button>
            </div>

            {suggestions.map((s) => {
              const checked = Boolean(selectedIds[s.id]);
              return (
                <div
                  key={s.id}
                  className={`minimal-card space-y-3 rounded-2xl p-5 transition ${
                    s.applied
                      ? 'border-[#CBE0D5] bg-[#EBF4F0]/45 dark:border-[#1F7A5C]/35 dark:bg-[#1F7A5C]/10'
                      : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        disabled={Boolean(s.applied)}
                        onClick={() => toggleSelect(s.id)}
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 transition ${
                          s.applied || checked
                            ? 'border-[#0F3D2E] bg-[#0F3D2E] text-[#E8F7B4] dark:border-[#1F7A5C] dark:bg-[#1F7A5C] dark:text-white'
                            : 'border-[#CFCDC2] bg-white dark:border-[#2D4A40] dark:bg-[#121E1A]'
                        }`}
                      >
                        {(s.applied || checked) && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                      </button>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-md bg-[#0F3D2E] px-2 py-0.5 font-mono text-[11px] font-bold text-[#E8F7B4] dark:bg-[#1F7A5C] dark:text-white">
                          {s.sourceQuestionId}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                            s.changeType === 'soften_risk'
                              ? 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-300'
                              : s.changeType === 'add_detail'
                              ? 'bg-[#EBF4F0] text-[#0F3D2E] dark:bg-[#1F7A5C]/25 dark:text-[#9DE0C3]'
                              : 'bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-300'
                          }`}
                        >
                          {s.changeLabel}
                        </span>
                        <span className="text-xs font-semibold text-[#65786E] dark:text-[#889E94]">
                          {s.section}
                        </span>
                      </div>
                    </div>

                    {s.applied && (
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-[#0F3D2E] dark:text-[#9DE0C3]">
                        <CheckCircle2 className="h-4 w-4" />
                        已回写
                      </span>
                    )}
                  </div>

                  <p className="text-xs leading-relaxed text-[#5A6B62] dark:text-[#9DB2A7]">
                    <strong className="text-[#14261E] dark:text-white">回写依据：</strong>
                    {s.reason}
                  </p>

                  {s.beforeText && (
                    <div className="rounded-xl border border-rose-200 bg-rose-50/75 px-3.5 py-2.5 text-xs text-rose-900 line-through dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">
                      原句：{s.beforeText}
                    </div>
                  )}

                  <div className="space-y-1">
                    <label className="flex items-center gap-1 text-xs font-bold text-[#0F3D2E] dark:text-[#9DE0C3]">
                      <Sparkles className="h-3.5 w-3.5" />
                      校准后写入母版（可直接微调字句）：
                    </label>
                    <textarea
                      rows={3}
                      disabled={Boolean(s.applied)}
                      value={s.afterText}
                      onChange={(e) => updateAfterText(s.id, e.target.value)}
                      className="minimal-input w-full rounded-xl p-3 text-sm leading-relaxed disabled:opacity-65"
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {/* 右栏：实时 1:1 母版简历成品 */}
          <div className="space-y-3 lg:sticky lg:top-20 lg:col-span-6">
            <div className="minimal-card flex items-center justify-between rounded-2xl px-4 py-3">
              <span className="text-sm font-bold text-[#14261E] dark:text-white">
                母版简历实时效果（回写后自动同步）
              </span>
              <Link
                href="/"
                className="text-xs font-semibold text-[#0F3D2E] hover:underline dark:text-[#9DE0C3]"
              >
                去第 1 步导出 PDF →
              </Link>
            </div>
            {doc ? (
              <A4ResumeCanvas
                resume={doc.data}
                templateId={doc.templateId}
                density={doc.density}
              />
            ) : (
              <div className="minimal-card rounded-2xl p-8 text-center text-sm text-[#65786E]">
                暂未创建母版简历，请先在第 1 步导入或创建简历。
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
