'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  Clock,
  FileSearch,
  Loader2,
  MessagesSquare,
  Play,
  Sparkles,
  Target,
} from 'lucide-react';
import { useWorkspace } from '@/components/WorkspaceProvider';
import { resolveCompanyOrSmallStartup } from '@/data/china-companies';

interface DocSummary {
  id: string;
  title: string;
  targetRole: string;
  variants: Array<{ id: string; companyName: string; targetRole: string; matchScore: number }>;
}

export default function MockInterviewHubPage() {
  const router = useRouter();
  const { activeTarget, setBattlePanelOpen, recentSessions, refreshRecentSessions } = useWorkspace();

  const [doc, setDoc] = useState<DocSummary | null>(null);
  const [selectedVariantId, setSelectedVariantId] = useState<string>('master');
  const [roundType, setRoundType] = useState<'auto' | 'pragmatic'>('auto');
  const [launching, setLaunching] = useState(false);
  const [errMsg, setErrMsg] = useState('');

  useEffect(() => {
    refreshRecentSessions();
    fetch('/api/resume/documents')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.documents?.[0]) {
          const d = data.documents[0];
          setDoc({
            id: d.id,
            title: d.title,
            targetRole: d.data?.profile?.targetRole || '开发实习生',
            variants: (d.variants || []).map(
              (v: { id: string; companyName: string; targetRole: string; matchScore: number }) => ({
                id: v.id,
                companyName: v.companyName,
                targetRole: v.targetRole,
                matchScore: v.matchScore,
              })
            ),
          });
        }
      })
      .catch(() => {});
  }, [refreshRecentSessions]);

  const chosenVariant = useMemo(
    () => doc?.variants.find((v) => v.id === selectedVariantId) || null,
    [doc, selectedVariantId]
  );

  const effectiveCompany = chosenVariant?.companyName || activeTarget?.company || '';
  const effectiveRole = chosenVariant?.targetRole || activeTarget?.role || doc?.targetRole || '软件开发实习生';
  const companyProfile = useMemo(
    () => resolveCompanyOrSmallStartup(effectiveCompany, effectiveRole),
    [effectiveCompany, effectiveRole]
  );

  const handleLaunch = async () => {
    setLaunching(true);
    setErrMsg('');
    try {
      const res = await fetch('/api/interview/create', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          documentId: chosenVariant ? undefined : doc?.id,
          variantId: chosenVariant ? chosenVariant.id : undefined,
          companyName: effectiveCompany || undefined,
          targetRole: effectiveRole,
          targetJd: activeTarget?.jd || undefined,
          companyIntelBrief: activeTarget?.intel?.companyProfileSummary || undefined,
          interviewStyle: roundType,
          recommendedProblemSlug: activeTarget?.intel?.recommendedProblemSlugs?.[0],
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '创建模拟面试失败');
      await refreshRecentSessions();
      router.push(`/interview/${data.sessionId}`);
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : '启动模拟面试失败');
      setLaunching(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* 标题行 */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="inline-block rounded-full bg-[#EBF4F0] px-3 py-1 text-xs font-bold text-[#0F3D2E] dark:bg-[#1F7A5C]/25 dark:text-[#9DE0C3]">
            STEP 04 · 真实压力模拟面试（语音 / 文字）
          </span>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-[#14261E] dark:text-white">
            选好面风与简历版本，1 秒开聊真追问
          </h1>
          <p className="mt-1 text-sm text-[#65786E] dark:text-[#889E94]">
            支持浏览器免费语音转文字口述，卡壳随时点「教我 3 句大白话」，面完直接去第 5 步生成左右对照复盘报告。
          </p>
        </div>
        <Link
          href="/review"
          className="minimal-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-semibold"
        >
          下一步：面试复盘
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

      {errMsg && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800 dark:border-rose-500/35 dark:bg-rose-500/15 dark:text-rose-200">
          {errMsg}
        </div>
      )}

      {/* 极简开面配置卡片 */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="minimal-card space-y-5 rounded-3xl p-6 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E3DA] pb-4 dark:border-[#20362F]">
            <div>
              <div className="text-xs font-semibold text-[#65786E] dark:text-[#889E94]">当前对阵目标</div>
              <div className="mt-1 text-lg font-bold text-[#14261E] dark:text-white">
                {companyProfile.canonicalName} · {effectiveRole}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setBattlePanelOpen(true)}
              className="minimal-btn-secondary flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold"
            >
              <Target className="h-3.5 w-3.5" />
              更换目标公司 / JD
            </button>
          </div>

          {/* 1. 选择面风 */}
          <div className="space-y-2.5">
            <label className="block text-sm font-bold text-[#14261E] dark:text-white">
              1. 选择本场面试强度
            </label>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setRoundType('auto')}
                className={`rounded-2xl border p-4 text-left transition ${
                  roundType === 'auto'
                    ? 'border-[#0F3D2E] bg-[#0F3D2E] text-white shadow-sm dark:border-[#26916D] dark:bg-[#164A39]'
                    : 'border-[#E5E3DA] bg-[#F7F6F1] text-[#14261E] hover:border-[#0F3D2E]/40 dark:border-[#20362F] dark:bg-[#182823] dark:text-white'
                }`}
              >
                <div className={`text-sm font-bold ${roundType === 'auto' ? 'text-[#E8F7B4]' : ''}`}>
                  按该司真实面风开面（推荐）
                </div>
                <div className={`mt-1 text-xs ${roundType === 'auto' ? 'text-white/85' : 'text-[#65786E] dark:text-[#889E94]'}`}>
                  自动匹配：{companyProfile.tierLabel} · {companyProfile.interviewStyleLabel}
                </div>
              </button>

              <button
                type="button"
                onClick={() => setRoundType('pragmatic')}
                className={`rounded-2xl border p-4 text-left transition ${
                  roundType === 'pragmatic'
                    ? 'border-[#0F3D2E] bg-[#0F3D2E] text-white shadow-sm dark:border-[#26916D] dark:bg-[#164A39]'
                    : 'border-[#E5E3DA] bg-[#F7F6F1] text-[#14261E] hover:border-[#0F3D2E]/40 dark:border-[#20362F] dark:bg-[#182823] dark:text-white'
                }`}
              >
                <div className={`text-sm font-bold ${roundType === 'pragmatic' ? 'text-[#E8F7B4]' : ''}`}>
                  中小厂务实热身一面
                </div>
                <div className={`mt-1 text-xs ${roundType === 'pragmatic' ? 'text-white/85' : 'text-[#65786E] dark:text-[#889E94]'}`}>
                  节奏温和、聚焦项目跑通与大白话表达，最适合零基础找手感
                </div>
              </button>
            </div>
          </div>

          {/* 2. 选择携入简历 */}
          <div className="space-y-2">
            <label className="block text-sm font-bold text-[#14261E] dark:text-white">
              2. 本场携带的简历版本
            </label>
            {doc ? (
              <select
                value={selectedVariantId}
                onChange={(e) => setSelectedVariantId(e.target.value)}
                className="minimal-input w-full rounded-xl px-4 py-2.5 text-sm font-medium"
              >
                <option value="master">母版简历：{doc.title}</option>
                {doc.variants.map((v) => (
                  <option key={v.id} value={v.id}>
                    定制版：{v.companyName} · {v.targetRole}（匹配度 {v.matchScore} 分）
                  </option>
                ))}
              </select>
            ) : (
              <div className="rounded-xl border border-dashed border-[#D0CEC2] bg-[#F7F6F1] p-3.5 text-xs text-[#65786E] dark:border-[#20362F] dark:bg-[#182823]">
                尚未创建简历（也可直接开面，或先去{' '}
                <Link href="/" className="font-bold text-[#0F3D2E] underline dark:text-[#9DE0C3]">
                  第 1 步写改简历
                </Link>{' '}
                导入模板，追问更精准）
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={launching}
            onClick={handleLaunch}
            className="minimal-btn-primary flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 text-base disabled:opacity-50"
          >
            {launching ? <Loader2 className="h-5 w-5 animate-spin" /> : <Play className="h-5 w-5" />}
            {launching ? '正在请面试官入场...' : '立即进入模拟面试室'}
          </button>
        </div>

        {/* 右侧：最近面试记录 + 直通第 5 步左右对照复盘 */}
        <div className="minimal-card space-y-4 rounded-3xl p-6 lg:col-span-5">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-bold text-[#14261E] dark:text-white">
              <MessagesSquare className="h-4.5 w-4.5 text-[#0F3D2E] dark:text-[#9DE0C3]" />
              最近模拟面试记录 ({recentSessions.length})
            </h2>
            <Link
              href="/prep?tab=defense"
              className="text-xs font-semibold text-[#0F3D2E] hover:underline dark:text-[#9DE0C3]"
            >
              去防穿帮单点突击 →
            </Link>
          </div>

          {recentSessions.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#D0CEC2] bg-[#F7F6F1] p-8 text-center text-sm text-[#65786E] dark:border-[#20362F] dark:bg-[#182823] dark:text-[#889E94]">
              <Sparkles className="mx-auto mb-2 h-6 w-6 opacity-60" />
              还没有模拟面试记录，点左侧「立即进入模拟面试室」开启你的第 1 场！
            </div>
          ) : (
            <div className="max-h-[420px] space-y-2.5 overflow-y-auto pr-1">
              {recentSessions.map((s) => (
                <div
                  key={s.id}
                  className="space-y-2.5 rounded-2xl border border-[#E5E3DA] bg-[#F7F6F1] p-4 dark:border-[#20362F] dark:bg-[#182823]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-bold text-[#14261E] dark:text-white">
                        {s.title}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#65786E] dark:text-[#889E94]">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          {s.updatedAt.slice(5, 10)}
                        </span>
                        <span>
                          {s.stage === 'completed'
                            ? `已完成${s.overallScore !== null ? ` · ${s.overallScore}分` : ''}`
                            : `进行中 · 第 ${s.roundCount}/${s.maxRounds} 轮`}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Link
                      href={`/interview/${s.id}`}
                      className="minimal-btn-primary inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs"
                    >
                      <Play className="h-3.5 w-3.5" />
                      {s.stage === 'completed' ? '回看对话' : '继续面试'}
                    </Link>
                    <Link
                      href={`/review?sessionId=${s.id}`}
                      className="minimal-btn-secondary inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-semibold"
                    >
                      <FileSearch className="h-3.5 w-3.5" />
                      第 5 步左右对照复盘
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
