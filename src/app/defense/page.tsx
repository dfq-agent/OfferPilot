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
    badge: 'border-rose-500/40 bg-rose-500/15 text-rose-300',
  },
  shaky: {
    label: '🟡 曾卡壳待稳固',
    badge: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
  },
  defended: {
    label: '🟢 已扛过拷打',
    badge: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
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

  // 编辑单张卡片大白话与兜底话术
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
    setTimeout(() => setNotice((p) => (p?.text === text ? null : p)), 4500);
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

  // 考前 5 分钟救命速览模式（手机友好大字版，优先展示红灯/黄灯）
  if (cramMode && claims.length > 0) {
    const safeIdx = Math.min(cramIndex, claims.length - 1);
    const card = claims[safeIdx];
    return (
      <div className="mx-auto max-w-2xl space-y-5 py-2">
        <div className="flex items-center justify-between">
          <div>
            <span className="rounded-full bg-amber-500/20 px-2.5 py-0.5 text-[11px] font-semibold text-amber-300">
              📱 考前 5 分钟救命速览模式
            </span>
            <p className="mt-1 text-xs text-zinc-400">
              第 {safeIdx + 1} / {claims.length} 张 · 面试前扫一遍大白话主线和兜底句，稳住心态！
            </p>
          </div>
          <button
            type="button"
            onClick={() => setCramMode(false)}
            className="minimal-btn-secondary rounded-xl px-3.5 py-2 text-xs font-medium"
          >
            退出速览
          </button>
        </div>

        <div className="minimal-card rounded-3xl p-6 sm:p-8 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${STATUS_CFG[card.status].badge}`}>
              {STATUS_CFG[card.status].label}
            </span>
            <span className="text-xs text-zinc-400">{card.section}</span>
          </div>

          <div className="rounded-2xl border border-zinc-800 bg-zinc-950/80 p-4 text-base font-semibold leading-relaxed text-white">
            {card.claimText}
          </div>

          <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/[0.07] p-5 space-y-2">
            <div className="text-xs font-semibold text-emerald-300">
              直接张嘴说这 3 句大白话（别背八股腔）：
            </div>
            <p className="whitespace-pre-wrap text-sm leading-7 text-zinc-100">
              {card.plainAnswer || '建议先在列表页补充 3 句大白话口述思路。'}
            </p>
          </div>

          <div className="rounded-2xl border border-amber-500/30 bg-amber-500/[0.06] p-4 space-y-1.5">
            <div className="text-xs font-semibold text-amber-300">
              万一被追到最底层实在不会？诚实体面兜底句：
            </div>
            <p className="text-sm leading-relaxed text-amber-100">{card.honestFallback}</p>
          </div>

          {card.probeLadder.length > 0 && (
            <div className="space-y-1.5 border-t border-zinc-800 pt-4 text-xs text-zinc-400">
              <div className="font-semibold text-zinc-300">面试官可能这样连环追问：</div>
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
            className="minimal-btn-secondary flex flex-1 items-center justify-center gap-1 rounded-2xl py-3 text-sm font-medium disabled:opacity-35"
          >
            <ChevronLeft className="h-4 w-4" />
            上一张
          </button>
          <button
            type="button"
            disabled={safeIdx >= claims.length - 1}
            onClick={() => setCramIndex((i) => Math.min(claims.length - 1, i + 1))}
            className="minimal-btn-primary flex flex-1 items-center justify-center gap-1 rounded-2xl py-3 text-sm font-semibold disabled:opacity-35"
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
          className={`flex items-center justify-between rounded-xl border px-4 py-2.5 text-xs ${
            notice.type === 'ok'
              ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
              : 'border-rose-500/35 bg-rose-500/10 text-rose-200'
          }`}
        >
          <span>{notice.text}</span>
          <button type="button" onClick={() => setNotice(null)}>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* 顶部红绿灯总进度看板 */}
      <div className="minimal-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4.5 w-4.5 text-amber-400" />
              <h1 className="text-lg font-bold text-white">简历防穿帮红绿灯账本</h1>
            </div>
            <p className="mt-1 text-xs text-zinc-400">
              写进简历的每一句话都是面试官的追问靶子！跨场次持久记录红灯/黄灯/绿灯，点单张卡「5 分钟死磕」扛过追问自动变绿！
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
                className="flex items-center gap-1.5 rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-amber-300"
              >
                <Smartphone className="h-3.5 w-3.5" />
                考前 5 分钟救命速览
              </button>
            )}
            <button
              type="button"
              disabled={extracting}
              onClick={handleExtractFromMaster}
              className="minimal-btn-primary flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold disabled:opacity-50"
            >
              {extracting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
              从母版简历一键拆解
            </button>
            <button
              type="button"
              onClick={() => setModalMode('real')}
              className="minimal-btn-secondary flex items-center gap-1 rounded-xl px-3 py-2 text-xs"
            >
              <Plus className="h-3.5 w-3.5 text-amber-400" />
              导入真实面试挂题
            </button>
            <button
              type="button"
              onClick={() => setModalMode('manual')}
              className="minimal-btn-secondary flex items-center gap-1 rounded-xl px-3 py-2 text-xs"
            >
              <Plus className="h-3.5 w-3.5" />
              手动添加
            </button>
          </div>
        </div>

        {/* 红绿灯进度条 */}
        {counts.total > 0 && (
          <div className="flex flex-wrap items-center gap-4 rounded-xl border border-zinc-800 bg-zinc-950/70 px-4 py-3 text-xs">
            <div className="flex items-center gap-3">
              <span className="text-emerald-300 font-semibold">🟢 已稳过 {counts.defended}</span>
              <span className="text-amber-300 font-semibold">🟡 曾卡壳 {counts.shaky}</span>
              <span className="text-rose-300 font-semibold">🔴 未验证 {counts.unverified}</span>
            </div>
            <div className="h-2 min-w-[140px] flex-1 overflow-hidden rounded-full bg-zinc-800">
              <div
                className="h-full rounded-full bg-emerald-400 transition-all"
                style={{ width: `${Math.round((counts.defended / counts.total) * 100)}%` }}
              />
            </div>
            <span className="font-mono text-zinc-300">
              上场安全度 {Math.round((counts.defended / counts.total) * 100)}%
            </span>
          </div>
        )}
      </div>

      {/* 筛选栏 */}
      <div className="flex flex-wrap gap-1.5">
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
            className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
              filter === tab.id
                ? 'bg-zinc-100 text-zinc-950'
                : 'border border-zinc-800 bg-zinc-900/60 text-zinc-400 hover:text-zinc-200'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* 卡片列表 */}
      {loading ? (
        <div className="flex justify-center py-12 text-zinc-400">
          <Loader2 className="h-5 w-5 animate-spin" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="minimal-card rounded-2xl p-10 text-center space-y-3">
          <p className="text-sm font-medium text-zinc-200">
            {claims.length === 0 ? '账本还是空的！点击上方「从母版简历一键拆解」' : '当前状态分类下没有卡片'}
          </p>
          <p className="text-xs text-zinc-500">
            系统会自动挑出你简历里最容易被连环追问的 5–7 个点，配上 3 句大白话救命讲法和诚实兜底话术。
          </p>
          {claims.length === 0 && (
            <div className="flex justify-center gap-2 pt-1">
              <button
                type="button"
                disabled={extracting}
                onClick={handleExtractFromMaster}
                className="minimal-btn-primary rounded-xl px-4 py-2 text-xs font-semibold"
              >
                立即拆解我的母版简历
              </button>
              <Link href="/" className="minimal-btn-secondary rounded-xl px-4 py-2 text-xs">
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
              <div key={claim.id} className="minimal-card rounded-2xl p-5 space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${STATUS_CFG[claim.status].badge}`}
                    >
                      {STATUS_CFG[claim.status].label}
                    </span>
                    <span className="rounded bg-zinc-800 px-2 py-0.5 text-[10.5px] text-zinc-300">
                      {claim.section}
                    </span>
                    {claim.sourceType === 'real_interview' && (
                      <span className="rounded bg-amber-500/15 px-2 py-0.5 text-[10.5px] text-amber-300">
                        真实面试真题
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 text-[11px] text-zinc-500">
                    <span>已练 {claim.practiceCount} 次</span>
                    <button
                      type="button"
                      onClick={() => handleDeleteClaim(claim.id)}
                      className="rounded p-1 hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* 简历原句 / 挂题原题 */}
                <div className="rounded-xl border border-zinc-800 bg-zinc-950/80 p-3 text-[13px] font-medium leading-relaxed text-white">
                  {claim.claimText}
                </div>

                <TermChipsBar text={claim.claimText} limit={3} />

                {/* 3 层追问阶梯 */}
                {claim.probeLadder.length > 0 && (
                  <div className="space-y-1 rounded-xl border border-zinc-800/70 bg-zinc-900/40 p-3">
                    <div className="font-semibold text-zinc-300">面试官 3 层连环追问预告：</div>
                    {claim.probeLadder.map((p, i) => (
                      <div key={i} className="text-zinc-400">
                        • {p}
                      </div>
                    ))}
                  </div>
                )}

                {/* 3 句大白话答法 & 诚实兜底（可编辑） */}
                {isEditing ? (
                  <div className="space-y-2">
                    <textarea
                      rows={4}
                      value={editPlain}
                      onChange={(e) => setEditPlain(e.target.value)}
                      placeholder="写下你最顺口的 3 句大白话答法..."
                      className="minimal-input w-full rounded-xl p-2.5 text-xs"
                    />
                    <input
                      value={editFallback}
                      onChange={(e) => setEditFallback(e.target.value)}
                      placeholder="实在不会时的 1 句诚实兜底话术..."
                      className="minimal-input w-full rounded-xl px-2.5 py-2 text-xs"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="minimal-btn-secondary rounded-lg px-2.5 py-1 text-[11px]"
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
                        className="minimal-btn-primary flex items-center gap-1 rounded-lg px-3 py-1 text-[11px] font-semibold"
                      >
                        <Save className="h-3 w-3" />
                        保存口述稿
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/[0.05] p-3">
                      <div className="mb-1 flex items-center justify-between">
                        <span className="font-semibold text-emerald-300">3 句大白话救命答法：</span>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(claim.id);
                            setEditPlain(claim.plainAnswer);
                            setEditFallback(claim.honestFallback);
                          }}
                          className="flex items-center gap-1 text-[11px] text-zinc-400 hover:text-white"
                        >
                          <Edit3 className="h-3 w-3" />
                          改顺口
                        </button>
                      </div>
                      <p className="whitespace-pre-wrap leading-relaxed text-zinc-200">
                        {claim.plainAnswer || '点击右上角「改顺口」写下你自己的大白话讲法'}
                      </p>
                    </div>

                    {claim.honestFallback && (
                      <div className="rounded-xl border border-amber-500/20 bg-amber-500/[0.05] px-3 py-2 text-[11.5px] text-amber-200/95">
                        <strong>诚实兜底句：</strong>
                        {claim.honestFallback}
                      </div>
                    )}
                  </div>
                )}

                {/* 底部操作条：5 分钟单点死磕 + 手动切换状态 */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    disabled={launchingId === claim.id}
                    onClick={() => handleStartSingleDrill(claim)}
                    className="flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-emerald-400 disabled:opacity-50"
                  >
                    {launchingId === claim.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Play className="h-3.5 w-3.5" />
                    )}
                    5 分钟单点死磕这条
                  </button>

                  <div className="flex items-center gap-1.5">
                    {claim.status !== 'defended' ? (
                      <button
                        type="button"
                        onClick={() => handlePatchClaim(claim.id, { status: 'defended' })}
                        className="minimal-btn-secondary flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] text-emerald-300"
                      >
                        <CheckCircle2 className="h-3 w-3" />
                        我已稳过（点亮绿灯）
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handlePatchClaim(claim.id, { status: 'shaky' })}
                        className="minimal-btn-secondary rounded-lg px-2.5 py-1.5 text-[11px] text-zinc-400"
                      >
                        标回待巩固
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 弹窗：导入真实面试挂题 / 手动添加 */}
      {modalMode && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setModalMode(null)}
        >
          <div
            className="minimal-card w-full max-w-lg rounded-2xl p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white">
                {modalMode === 'real' ? '导入真实面试挂题（越面越强）' : '手动添加一条高危防守卡'}
              </h3>
              <button type="button" onClick={() => setModalMode(null)} className="text-zinc-400 hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitModal} className="space-y-3">
              {modalMode === 'real' ? (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      value={realCompany}
                      onChange={(e) => setRealCompany(e.target.value)}
                      placeholder="面试公司名（如 美团/某AI初创）"
                      className="minimal-input rounded-xl px-3 py-2 text-xs"
                    />
                    <input
                      value={realRole}
                      onChange={(e) => setRealRole(e.target.value)}
                      placeholder="岗位（如 后端实习生）"
                      className="minimal-input rounded-xl px-3 py-2 text-xs"
                    />
                  </div>
                  <textarea
                    required
                    rows={3}
                    value={realQuestion}
                    onChange={(e) => setRealQuestion(e.target.value)}
                    placeholder="面试官当时问倒你的原题（必填）..."
                    className="minimal-input w-full rounded-xl p-3 text-xs"
                  />
                  <textarea
                    rows={2}
                    value={realMyAnswer}
                    onChange={(e) => setRealMyAnswer(e.target.value)}
                    placeholder="你当时怎么答的 / 哪里卡壳了（选填）..."
                    className="minimal-input w-full rounded-xl p-3 text-xs"
                  />
                </>
              ) : (
                <>
                  <input
                    value={manualSection}
                    onChange={(e) => setManualSection(e.target.value)}
                    placeholder="所属板块（如 项目经历 / 实习经历 / 408）"
                    className="minimal-input w-full rounded-xl px-3 py-2 text-xs"
                  />
                  <textarea
                    required
                    rows={3}
                    value={manualText}
                    onChange={(e) => setManualText(e.target.value)}
                    placeholder="贴入你简历上最怕被面试官追问的一句话..."
                    className="minimal-input w-full rounded-xl p-3 text-xs"
                  />
                </>
              )}
              <button
                type="submit"
                disabled={submittingModal}
                className="minimal-btn-primary flex w-full items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-semibold disabled:opacity-50"
              >
                {submittingModal && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {modalMode === 'real' ? '生成复盘诊断与 3 句大白话答法并入账' : '添加到防穿帮账本'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
