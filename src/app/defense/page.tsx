'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Loader2,
  Play,
  Plus,
  Save,
  ShieldAlert,
  Smartphone,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { TermChipsBar } from '@/components/TermChipsBar';
import { useWorkspace } from '@/components/WorkspaceProvider';
import { getByokHeaders } from '@/lib/client-settings';

interface DefenseClaimItem {
  id: string;
  documentId: string | null;
  sourceType: 'resume' | 'real_interview';
  section: string;
  claimText: string;
  status: 'unverified' | 'shaky' | 'defended';
  riskLevel: 'high' | 'medium' | 'low';
  probeLadder: string[];
  plainAnswer: string;
  honestFallback: string;
  sourceCompany: string;
  practiceCount: number;
  lastPracticedAt: string | null;
}

const STATUS_CFG = {
  unverified: {
    label: '🔴 未验证高危',
    badge: 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-300',
  },
  shaky: {
    label: '🟡 曾卡壳待稳固',
    badge: 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-300',
  },
  defended: {
    label: '🟢 已扛过拷打',
    badge: 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-300',
  },
};

export default function DefenseLedgerPage() {
  const router = useRouter();
  const { byok, activeTarget, refreshRecentSessions } = useWorkspace();

  const [claims, setClaims] = useState<DefenseClaimItem[]>([]);
  const [latestDocId, setLatestDocId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | 'unverified' | 'shaky' | 'defended'>('all');
  const [extracting, setExtracting] = useState(false);
  const [launchingId, setLaunchingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editPlain, setEditPlain] = useState('');
  const [editFallback, setEditFallback] = useState('');

  // 考前 5 分钟手机救命速览模式
  const [cramMode, setCramMode] = useState(false);
  const [cramIndex, setCramIndex] = useState(0);

  // 弹窗：导入真实面试挂题 / 手动添加高危项
  const [modalMode, setModalMode] = useState<'real' | 'manual' | null>(null);
  const [realCompany, setRealCompany] = useState('');
  const [realRole, setRealRole] = useState('');
  const [realQuestion, setRealQuestion] = useState('');
  const [realMyAnswer, setRealMyAnswer] = useState('');
  const [manualSection, setManualSection] = useState('核心项目经历');
  const [manualText, setManualText] = useState('');
  const [submittingModal, setSubmittingModal] = useState(false);

  const flash = (type: 'ok' | 'err', text: string) => {
    setNotice({ type, text });
    setTimeout(() => setNotice((p) => (p?.text === text ? null : p)), 4800);
  };

  const loadAll = async () => {
    try {
      const [cRes, dRes] = await Promise.all([
        fetch('/api/defense/claims'),
        fetch('/api/resume/documents'),
      ]);
      if (cRes.ok) {
        const cData = await cRes.json();
        setClaims(cData.claims || []);
      }
      if (dRes.ok) {
        const dData = await dRes.json();
        if (dData.documents?.[0]?.id) setLatestDocId(dData.documents[0].id);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleExtractFromMaster = async () => {
    if (!latestDocId) {
      flash('err', '你还没有母版简历，请先去「简历工坊」上传或选一个起步模板');
      return;
    }
    setExtracting(true);
    try {
      const res = await fetch('/api/defense/claims', {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...getByokHeaders(byok) },
        body: JSON.stringify({
          action: 'extract_from_document',
          documentId: latestDocId,
          userLevel: 'beginner',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '拆解失败');
      await loadAll();
      flash(
        'ok',
        data.createdCount > 0
          ? `已从母版简历新拆出 ${data.createdCount} 张红灯防守卡（含 3 层追问 + 3 句大白话答法）`
          : '母版简历里的核心要点已全部在你的账本中'
      );
    } catch (err) {
      flash('err', err instanceof Error ? err.message : '拆解简历失败');
    } finally {
      setExtracting(false);
    }
  };

  const handleSubmitModal = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingModal(true);
    try {
      if (modalMode === 'real') {
        const res = await fetch('/api/defense/claims', {
          method: 'POST',
          headers: { 'content-type': 'application/json', ...getByokHeaders(byok) },
          body: JSON.stringify({
            action: 'import_real_interview',
            company: realCompany.trim() || '真实面试',
            role: realRole.trim() || '开发岗',
            question: realQuestion.trim(),
            myAnswer: realMyAnswer.trim() || '当时卡壳没答上来',
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || '导入失败');
        setClaims((prev) => [data.claim, ...prev]);
        flash('ok', '已将真实面试挂题复盘并存入账本（附下次 3 句大白话答法）！');
      } else if (modalMode === 'manual') {
        const res = await fetch('/api/defense/claims', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            action: 'create_manual',
            section: manualSection.trim() || '项目经历',
            claimText: manualText.trim(),
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || '添加失败');
        setClaims((prev) => [data.claim, ...prev]);
        flash('ok', '已手动添加防守卡');
      }
      setModalMode(null);
      setRealCompany('');
      setRealRole('');
      setRealQuestion('');
      setRealMyAnswer('');
      setManualText('');
    } catch (err) {
      flash('err', err instanceof Error ? err.message : '提交失败');
    } finally {
      setSubmittingModal(false);
    }
  };

  const handlePatchClaim = async (
    id: string,
    patch: Partial<Pick<DefenseClaimItem, 'status' | 'plainAnswer' | 'honestFallback'>>
  ) => {
    setClaims((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
    await fetch('/api/defense/claims', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id, ...patch }),
    });
  };

  const handleDeleteClaim = async (id: string) => {
    setClaims((prev) => prev.filter((c) => c.id !== id));
    await fetch(`/api/defense/claims?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
  };

  const handleStartSingleDrill = async (claim: DefenseClaimItem) => {
    setLaunchingId(claim.id);
    try {
      const res = await fetch('/api/interview/create', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          claimId: claim.id,
          companyName: claim.sourceCompany || activeTarget?.company || undefined,
          interviewStyle: 'auto',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '启动单点拷打失败');
      await refreshRecentSessions();
      router.push(`/interview/${data.sessionId}`);
    } catch (err) {
      flash('err', err instanceof Error ? err.message : '启动失败');
      setLaunchingId(null);
    }
  };

  const counts = useMemo(() => {
    const unverified = claims.filter((c) => c.status === 'unverified').length;
    const shaky = claims.filter((c) => c.status === 'shaky').length;
    const defended = claims.filter((c) => c.status === 'defended').length;
    return { total: claims.length, unverified, shaky, defended };
  }, [claims]);

  const filtered = useMemo(
    () => (filter === 'all' ? claims : claims.filter((c) => c.status === filter)),
    [claims, filter]
  );

  // 考前 5 分钟救命速览模式（大字清晰版）
  if (cramMode && claims.length > 0) {
    const safeIdx = Math.min(cramIndex, claims.length - 1);
    const card = claims[safeIdx];
    return (
      <div className="mx-auto max-w-2xl space-y-5 py-2">
        <div className="flex items-center justify-between gap-3">
          <div>
            <span className="inline-block rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-900 dark:bg-amber-500/20 dark:text-amber-300">
              📱 考前 5 分钟救命速览模式
            </span>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
              第 {safeIdx + 1} / {claims.length} 张 · 面试前扫一遍大白话主线和兜底句，稳住心态！
            </p>
          </div>
          <button
            type="button"
            onClick={() => setCramMode(false)}
            className="minimal-btn-secondary rounded-xl px-4 py-2 text-sm font-semibold"
          >
            退出速览
          </button>
        </div>

        <div className="minimal-card space-y-5 rounded-3xl p-6 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className={`rounded-full border px-3 py-1 text-xs font-bold ${STATUS_CFG[card.status].badge}`}>
              {STATUS_CFG[card.status].label}
            </span>
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">{card.section}</span>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-base font-bold leading-relaxed text-slate-900 dark:border-slate-800 dark:bg-slate-900/70 dark:text-white">
            {card.claimText}
          </div>

          <div className="space-y-2 rounded-2xl border border-emerald-200 bg-emerald-50/80 p-5 dark:border-emerald-500/30 dark:bg-emerald-500/10">
            <div className="text-sm font-bold text-emerald-800 dark:text-emerald-300">
              直接张嘴说这 3 句大白话（别背八股腔）：
            </div>
            <p className="whitespace-pre-wrap text-[15px] leading-7 text-slate-800 dark:text-slate-100">
              {card.plainAnswer || '建议先在列表页补充 3 句大白话口述思路。'}
            </p>
          </div>

          <div className="space-y-1.5 rounded-2xl border border-amber-200 bg-amber-50/80 p-4 dark:border-amber-500/30 dark:bg-amber-500/10">
            <div className="text-xs font-bold text-amber-900 dark:text-amber-300">
              万一被追到最底层实在不会？诚实体面兜底句：
            </div>
            <p className="text-sm leading-relaxed text-amber-950 dark:text-amber-100">{card.honestFallback}</p>
          </div>

          {card.probeLadder.length > 0 && (
            <div className="space-y-1.5 border-t border-slate-200 pt-4 text-sm text-slate-600 dark:border-slate-800 dark:text-slate-400">
              <div className="font-bold text-slate-800 dark:text-slate-200">面试官可能这样连环追问：</div>
              {card.probeLadder.map((p, i) => (
                <div key={i}>• {p}</div>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            disabled={safeIdx === 0}
            onClick={() => setCramIndex((i) => Math.max(0, i - 1))}
            className="minimal-btn-secondary flex flex-1 items-center justify-center gap-1 rounded-2xl py-3.5 text-sm font-semibold disabled:opacity-35"
          >
            <ChevronLeft className="h-4 w-4" />
            上一张
          </button>
          <button
            type="button"
            disabled={safeIdx >= claims.length - 1}
            onClick={() => setCramIndex((i) => Math.min(claims.length - 1, i + 1))}
            className="minimal-btn-primary flex flex-1 items-center justify-center gap-1 rounded-2xl py-3.5 text-sm font-semibold disabled:opacity-35"
          >
            下一张
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {notice && (
        <div
          className={`flex items-center justify-between rounded-xl border px-4 py-3 text-sm font-medium ${
            notice.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-200'
              : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-500/35 dark:bg-rose-500/15 dark:text-rose-200'
          }`}
        >
          <span>{notice.text}</span>
          <button type="button" onClick={() => setNotice(null)}>
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* 顶部红绿灯总进度看板 */}
      <div className="minimal-card space-y-4 rounded-2xl p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-5 w-5 text-amber-500" />
              <h1 className="text-xl font-bold text-slate-900 dark:text-white">简历防穿帮红绿灯账本</h1>
            </div>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              写进简历的每句话都是面试官的追问靶子！逐条看懂 3 句大白话答法，点「5 分钟死磕」扛过追问自动变绿！
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {claims.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setCramIndex(0);
                  setCramMode(true);
                }}
                className="flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-amber-600"
              >
                <Smartphone className="h-4 w-4" />
                考前 5 分钟救命速览
              </button>
            )}
            <button
              type="button"
              disabled={extracting}
              onClick={handleExtractFromMaster}
              className="minimal-btn-primary flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold disabled:opacity-50"
            >
              {extracting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              从母版简历一键拆解
            </button>
            <button
              type="button"
              onClick={() => setModalMode('real')}
              className="minimal-btn-secondary flex items-center gap-1 rounded-xl px-3.5 py-2 text-xs font-semibold"
            >
              <Plus className="h-4 w-4 text-amber-600 dark:text-amber-400" />
              导入真实面试挂题
            </button>
            <button
              type="button"
              onClick={() => setModalMode('manual')}
              className="minimal-btn-secondary flex items-center gap-1 rounded-xl px-3.5 py-2 text-xs font-semibold"
            >
              <Plus className="h-4 w-4" />
              手动添加
            </button>
          </div>
        </div>

        {/* 红绿灯进度条 */}
        {counts.total > 0 && (
          <div className="flex flex-wrap items-center gap-4 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm dark:border-slate-800 dark:bg-slate-900/60">
            <div className="flex flex-wrap items-center gap-4">
              <span className="font-bold text-emerald-700 dark:text-emerald-300">🟢 已稳过 {counts.defended}</span>
              <span className="font-bold text-amber-700 dark:text-amber-300">🟡 曾卡壳 {counts.shaky}</span>
              <span className="font-bold text-rose-700 dark:text-rose-300">🔴 未验证 {counts.unverified}</span>
            </div>
            <div className="h-2.5 min-w-[140px] flex-1 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
              <div
                className="h-full rounded-full bg-emerald-500 transition-all"
                style={{ width: `${Math.round((counts.defended / counts.total) * 100)}%` }}
              />
            </div>
            <span className="font-mono text-xs font-bold text-slate-700 dark:text-slate-300">
              上场安全度 {Math.round((counts.defended / counts.total) * 100)}%
            </span>
          </div>
        )}
      </div>

      {/* 筛选栏 */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: 'all', label: `全部 (${counts.total})` },
            { id: 'unverified', label: `🔴 优先消灭 (${counts.unverified})` },
            { id: 'shaky', label: `🟡 曾卡壳 (${counts.shaky})` },
            { id: 'defended', label: `🟢 已稳过 (${counts.defended})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
              filter === tab.id
                ? 'bg-slate-900 text-white shadow-sm dark:bg-white dark:text-slate-900'
                : 'border border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* 卡片列表 */}
      {loading ? (
        <div className="flex justify-center py-14 text-slate-400">
          <Loader2 className="h-6 w-6 animate-spin text-blue-600" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="minimal-card space-y-3 rounded-2xl p-10 text-center">
          <p className="text-base font-bold text-slate-900 dark:text-white">
            {claims.length === 0 ? '账本还是空的！点击上方「从母版简历一键拆解」' : '当前状态分类下没有卡片'}
          </p>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            系统会自动挑出你简历里最容易被连环追问的 5–7 个点，配上 3 句大白话救命讲法和诚实兜底话术。
          </p>
          {claims.length === 0 && (
            <div className="flex justify-center gap-2.5 pt-2">
              <button
                type="button"
                disabled={extracting}
                onClick={handleExtractFromMaster}
                className="minimal-btn-primary rounded-xl px-5 py-2.5 text-sm font-semibold"
              >
                立即拆解我的母版简历
              </button>
              <Link href="/" className="minimal-btn-secondary rounded-xl px-5 py-2.5 text-sm font-semibold">
                先去简历工坊
              </Link>
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {filtered.map((claim) => {
            const isEditing = editingId === claim.id;
            return (
              <div key={claim.id} className="minimal-card space-y-3.5 rounded-2xl p-5 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${STATUS_CFG[claim.status].badge}`}
                    >
                      {STATUS_CFG[claim.status].label}
                    </span>
                    <span className="rounded-lg bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      {claim.section}
                    </span>
                    {claim.sourceType === 'real_interview' && (
                      <span className="rounded-lg bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                        真实面试真题
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span>已练 {claim.practiceCount} 次</span>
                    <button
                      type="button"
                      onClick={() => handleDeleteClaim(claim.id)}
                      className="rounded-lg p-1 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {/* 简历原句 / 挂题原题 */}
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-[15px] font-semibold leading-relaxed text-slate-900 dark:border-slate-800 dark:bg-slate-900/70 dark:text-white">
                  {claim.claimText}
                </div>

                <TermChipsBar text={claim.claimText} limit={3} />

                {/* 3 层追问阶梯 */}
                {claim.probeLadder.length > 0 && (
                  <div className="space-y-1.5 rounded-xl border border-slate-200 bg-white p-3.5 text-xs dark:border-slate-800 dark:bg-slate-900/50">
                    <div className="font-bold text-slate-800 dark:text-slate-200">面试官 3 层连环追问预告：</div>
                    {claim.probeLadder.map((p, i) => (
                      <div key={i} className="leading-relaxed text-slate-600 dark:text-slate-400">
                        • {p}
                      </div>
                    ))}
                  </div>
                )}

                {/* 3 句大白话答法 & 诚实兜底 */}
                {isEditing ? (
                  <div className="space-y-2.5">
                    <textarea
                      rows={4}
                      value={editPlain}
                      onChange={(e) => setEditPlain(e.target.value)}
                      placeholder="写下你最顺口的 3 句大白话答法..."
                      className="minimal-input w-full rounded-xl p-3 text-sm"
                    />
                    <input
                      value={editFallback}
                      onChange={(e) => setEditFallback(e.target.value)}
                      placeholder="实在不会时的 1 句诚实兜底话术..."
                      className="minimal-input w-full rounded-xl px-3 py-2 text-sm"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="minimal-btn-secondary rounded-xl px-3.5 py-1.5 text-xs font-medium"
                      >
                        取消
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await handlePatchClaim(claim.id, {
                            plainAnswer: editPlain,
                            honestFallback: editFallback,
                          });
                          setEditingId(null);
                          flash('ok', '已更新你的专属大白话口述稿');
                        }}
                        className="minimal-btn-primary flex items-center gap-1 rounded-xl px-4 py-1.5 text-xs font-semibold"
                      >
                        <Save className="h-3.5 w-3.5" />
                        保存口述稿
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 p-3.5 dark:border-emerald-500/30 dark:bg-emerald-500/10">
                      <div className="mb-1.5 flex items-center justify-between">
                        <span className="text-xs font-bold text-emerald-800 dark:text-emerald-300">
                          3 句大白话救命答法：
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(claim.id);
                            setEditPlain(claim.plainAnswer);
                            setEditFallback(claim.honestFallback);
                          }}
                          className="flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline dark:text-blue-300"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          改顺口
                        </button>
                      </div>
                      <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-800 dark:text-slate-100">
                        {claim.plainAnswer || '点击右上角「改顺口」写下你自己的大白话讲法'}
                      </p>
                    </div>

                    {claim.honestFallback && (
                      <div className="rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-xs leading-relaxed text-amber-950 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
                        <strong>诚实兜底句：</strong>
                        {claim.honestFallback}
                      </div>
                    )}
                  </div>
                )}

                {/* 底部操作条 */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    disabled={launchingId === claim.id}
                    onClick={() => handleStartSingleDrill(claim)}
                    className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-700 disabled:opacity-50"
                  >
                    {launchingId === claim.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Play className="h-3.5 w-3.5" />
                    )}
                    5 分钟单点死磕这条
                  </button>

                  {claim.status !== 'defended' ? (
                    <button
                      type="button"
                      onClick={() => handlePatchClaim(claim.id, { status: 'defended' })}
                      className="minimal-btn-secondary flex items-center gap-1 rounded-xl px-3 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      我已稳过（点亮绿灯）
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handlePatchClaim(claim.id, { status: 'shaky' })}
                      className="minimal-btn-secondary rounded-xl px-3 py-2 text-xs font-medium text-slate-500 dark:text-slate-400"
                    >
                      标回待巩固
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 弹窗：导入真实面试挂题 / 手动添加 */}
      {modalMode && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
          onClick={() => setModalMode(null)}
        >
          <div
            className="minimal-card w-full max-w-lg space-y-4 rounded-2xl p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 dark:border-slate-800">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {modalMode === 'real' ? '导入真实面试挂题（越面越强）' : '手动添加一条高危防守卡'}
              </h3>
              <button
                type="button"
                onClick={() => setModalMode(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitModal} className="space-y-3">
              {modalMode === 'real' ? (
                <>
                  <div className="grid grid-cols-2 gap-2.5">
                    <input
                      value={realCompany}
                      onChange={(e) => setRealCompany(e.target.value)}
                      placeholder="面试公司名（如 美团/小米）"
                      className="minimal-input rounded-xl px-3.5 py-2.5 text-sm"
                    />
                    <input
                      value={realRole}
                      onChange={(e) => setRealRole(e.target.value)}
                      placeholder="岗位（如 Android / Agent 实习生）"
                      className="minimal-input rounded-xl px-3.5 py-2.5 text-sm"
                    />
                  </div>
                  <textarea
                    required
                    rows={3}
                    value={realQuestion}
                    onChange={(e) => setRealQuestion(e.target.value)}
                    placeholder="面试官当时问倒你的原题（必填）..."
                    className="minimal-input w-full rounded-xl p-3 text-sm"
                  />
                  <textarea
                    rows={2}
                    value={realMyAnswer}
                    onChange={(e) => setRealMyAnswer(e.target.value)}
                    placeholder="你当时怎么答的 / 哪里卡壳了（选填）..."
                    className="minimal-input w-full rounded-xl p-3 text-sm"
                  />
                </>
              ) : (
                <>
                  <input
                    value={manualSection}
                    onChange={(e) => setManualSection(e.target.value)}
                    placeholder="所属板块（如 项目经历 / 实习经历 / 408）"
                    className="minimal-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                  />
                  <textarea
                    required
                    rows={3}
                    value={manualText}
                    onChange={(e) => setManualText(e.target.value)}
                    placeholder="贴入你简历上最怕被面试官追问的一句话..."
                    className="minimal-input w-full rounded-xl p-3 text-sm"
                  />
                </>
              )}
              <button
                type="submit"
                disabled={submittingModal}
                className="minimal-btn-primary flex w-full items-center justify-center gap-1.5 rounded-xl py-3 text-sm font-semibold disabled:opacity-50"
              >
                {submittingModal && <Loader2 className="h-4 w-4 animate-spin" />}
                {modalMode === 'real' ? '生成复盘诊断与 3 句大白话答法并入账' : '添加到防穿帮账本'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
