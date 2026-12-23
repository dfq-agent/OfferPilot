'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  Code2,
  Compass,
  ExternalLink,
  FileText,
  History,
  Loader2,
  Play,
  RotateCcw,
  Sparkles,
  Target,
  X,
} from 'lucide-react';
import { useWorkspace } from '@/components/WorkspaceProvider';
import { matchChinaCompany } from '@/data/china-companies';
import { saveStudioUiState } from '@/lib/client-settings';

const QUICK_TARGETS = [
  { company: '字节跳动', role: '大模型 Agent 开发实习生' },
  { company: '小米', role: 'Android 客户端开发工程师' },
  { company: '美团', role: 'Java 后端开发实习生' },
  { company: '华为', role: '软件开发工程师（ACM 机试）' },
];

export function ActiveTargetBar() {
  const pathname = usePathname();
  const router = useRouter();
  const {
    activeTarget,
    setActiveTarget,
    intelLoading,
    intelError,
    generateTargetIntel,
    battlePanelOpen,
    setBattlePanelOpen,
    recentSessions,
    refreshRecentSessions,
  } = useWorkspace();

  const [showHistoryMenu, setShowHistoryMenu] = useState(false);
  const [showEditForm, setShowEditForm] = useState(false);
  const [companyInput, setCompanyInput] = useState('');
  const [roleInput, setRoleInput] = useState('');
  const [jdInput, setJdInput] = useState('');
  const [launchingStyle, setLaunchingStyle] = useState<'auto' | 'pragmatic' | null>(null);

  useEffect(() => {
    if (battlePanelOpen) {
      setCompanyInput(activeTarget?.company || '');
      setRoleInput(activeTarget?.role || '');
      setJdInput(activeTarget?.jd || '');
      setShowEditForm(!activeTarget?.intel);
    }
  }, [battlePanelOpen, activeTarget]);

  // 每次路由切换刷新最近面试足迹并收起下拉菜单
  useEffect(() => {
    setShowHistoryMenu(false);
    refreshRecentSessions();
  }, [pathname, refreshRecentSessions]);

  const liveMatchPreview = useMemo(
    () => (companyInput.trim() ? matchChinaCompany(companyInput.trim()) : null),
    [companyInput]
  );

  const ongoingSession = useMemo(
    () => recentSessions.find((s) => s.stage !== 'completed') || null,
    [recentSessions]
  );

  const isViewingThatSession =
    ongoingSession && pathname === `/interview/${ongoingSession.id}`;

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roleInput.trim()) return;
    const plan = await generateTargetIntel({
      company: companyInput.trim(),
      role: roleInput.trim(),
      jd: jdInput.trim(),
      openPanel: true,
    });
    if (plan) setShowEditForm(false);
  };

  const handleLaunchInterviewFromTarget = async (style: 'auto' | 'pragmatic') => {
    if (!activeTarget) return;
    setLaunchingStyle(style);
    try {
      const intel = activeTarget.intel;
      const brief = intel
        ? [
            intel.companyProfileSummary,
            intel.livePosts.length > 0
              ? `近期公开面经高频参考：${intel.livePosts.map((p) => p.title).join('；')}`
              : '',
            intel.predictedQuestions.length > 0
              ? `优先围绕以下高频方向深挖：${intel.predictedQuestions.slice(0, 3).join('；')}`
              : '',
          ]
            .filter(Boolean)
            .join('\n')
        : '';

      const res = await fetch('/api/interview/create', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          companyName: activeTarget.company,
          targetRole: activeTarget.role,
          targetJd: activeTarget.jd || undefined,
          companyIntelBrief: brief || undefined,
          interviewStyle: style,
          recommendedProblemSlug: intel?.recommendedProblemSlugs?.[0],
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '启动失败');
      setBattlePanelOpen(false);
      await refreshRecentSessions();
      router.push(`/interview/${data.sessionId}`);
    } finally {
      setLaunchingStyle(null);
    }
  };

  const handleJumpToStudioTailor = () => {
    if (!activeTarget) return;
    saveStudioUiState({
      leftTab: 'tailor',
      jdCompany: activeTarget.company,
      jdRole: activeTarget.role,
      jdText: activeTarget.jd,
    });
    setBattlePanelOpen(false);
    router.push('/');
  };

  return (
    <>
      {/* 全局常驻「当前备战目标与操作足迹条」 */}
      <div className="border-b border-zinc-800/70 bg-zinc-950/90 backdrop-blur">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs sm:px-6">
          {/* 左侧：当前备战目标上下文 */}
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            {activeTarget ? (
              <>
                <button
                  type="button"
                  onClick={() => setBattlePanelOpen(true)}
                  className="flex min-w-0 items-center gap-2 rounded-lg border border-indigo-500/35 bg-indigo-500/10 px-2.5 py-1 text-left transition hover:border-indigo-400/60 hover:bg-indigo-500/15"
                >
                  <Target className="h-3.5 w-3.5 shrink-0 text-indigo-300" />
                  <span className="truncate font-semibold text-white">
                    {activeTarget.company || '目标团队'} · {activeTarget.role}
                  </span>
                  {activeTarget.intel && (
                    <span className="hidden rounded bg-indigo-500/25 px-1.5 py-0.5 text-[10px] font-medium text-indigo-200 md:inline">
                      {activeTarget.intel.interviewStyleLabel}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setBattlePanelOpen(true)}
                  className="flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900/80 px-2.5 py-1 text-[11px] font-medium text-emerald-300 transition hover:border-emerald-500/40"
                >
                  {intelLoading ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <Compass className="h-3 w-3" />
                  )}
                  全链路备战报告
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setShowEditForm(true);
                    setBattlePanelOpen(true);
                  }}
                  className="text-[11px] text-zinc-400 hover:text-zinc-200 hover:underline"
                >
                  切换目标
                </button>
              </>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowEditForm(true);
                    setBattlePanelOpen(true);
                  }}
                  className="flex items-center gap-1.5 rounded-lg border border-dashed border-emerald-500/50 bg-emerald-500/[0.08] px-2.5 py-1 text-xs font-medium text-emerald-300 transition hover:bg-emerald-500/15"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  设定目标公司与 JD（全站面经 / 面试 / 八股 / 刷题立刻活起来）
                </button>
                <div className="hidden items-center gap-1.5 xl:flex">
                  <span className="text-[11px] text-zinc-500">快试：</span>
                  {QUICK_TARGETS.slice(0, 3).map((qt) => (
                    <button
                      key={qt.company}
                      type="button"
                      onClick={() =>
                        generateTargetIntel({
                          company: qt.company,
                          role: qt.role,
                          openPanel: true,
                        })
                      }
                      className="rounded-md border border-zinc-800 bg-zinc-900/70 px-2 py-0.5 text-[10.5px] text-zinc-300 hover:border-zinc-600 hover:text-white"
                    >
                      {qt.company}·{qt.role.split(' ')[0]}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* 右侧：一键回到进行中的模拟面试 + 最近面试足迹 */}
          <div className="relative flex shrink-0 items-center gap-2">
            {ongoingSession && !isViewingThatSession && (
              <Link
                href={`/interview/${ongoingSession.id}`}
                className="flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-200 transition hover:bg-emerald-500/25"
              >
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
                <span className="max-w-[160px] truncate">
                  回到面试：{ongoingSession.title}
                </span>
                <ArrowUpRight className="h-3 w-3 shrink-0" />
              </Link>
            )}

            <button
              type="button"
              onClick={() => setShowHistoryMenu((v) => !v)}
              className="flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900/80 px-2.5 py-1 text-[11px] text-zinc-300 transition hover:border-zinc-700 hover:text-white"
            >
              <History className="h-3.5 w-3.5 text-zinc-400" />
              <span>最近面试 ({recentSessions.length})</span>
              <ChevronDown className="h-3 w-3 text-zinc-500" />
            </button>

            {showHistoryMenu && (
              <div className="minimal-card absolute top-9 right-0 z-50 w-80 rounded-2xl p-3 shadow-2xl">
                <div className="mb-2 flex items-center justify-between border-b border-zinc-800 pb-2">
                  <span className="text-xs font-semibold text-white">最近模拟面试足迹</span>
                  <button
                    type="button"
                    onClick={() => setShowHistoryMenu(false)}
                    className="text-zinc-400 hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>

                {recentSessions.length === 0 ? (
                  <p className="py-5 text-center text-[11px] text-zinc-500">
                    还没有模拟面试记录，在「简历工坊」或「备战面板」即可随时开面。
                  </p>
                ) : (
                  <div className="max-h-72 space-y-1.5 overflow-y-auto">
                    {recentSessions.map((s) => (
                      <Link
                        key={s.id}
                        href={`/interview/${s.id}`}
                        onClick={() => setShowHistoryMenu(false)}
                        className="flex items-center justify-between gap-2 rounded-xl border border-zinc-800/80 bg-zinc-950/70 px-3 py-2 transition hover:border-zinc-600"
                      >
                        <div className="min-w-0">
                          <div className="truncate text-xs font-medium text-zinc-100">{s.title}</div>
                          <div className="mt-0.5 flex items-center gap-1.5 text-[10.5px] text-zinc-500">
                            <span
                              className={
                                s.stage === 'completed' ? 'text-zinc-400' : 'font-medium text-emerald-400'
                              }
                            >
                              {s.stage === 'completed'
                                ? `已复盘${s.overallScore !== null ? ` · ${s.overallScore}分` : ''}`
                                : `进行中 · 第 ${s.roundCount}/${s.maxRounds} 轮`}
                            </span>
                            <span>· {s.updatedAt.slice(5, 10)}</span>
                          </div>
                        </div>
                        <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 全链路目标公司备战作战面板弹窗 */}
      {battlePanelOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm sm:p-5"
          onClick={() => setBattlePanelOpen(false)}
        >
          <div
            className="minimal-card max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-3xl p-5 shadow-2xl sm:p-6 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            {/* 头部 */}
            <div className="flex items-start justify-between gap-3 border-b border-zinc-800 pb-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-indigo-500/20 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-300">
                    全链路动态备战作战面板
                  </span>
                  {activeTarget?.intel && (
                    <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                      {activeTarget.intel.tierLabel} · {activeTarget.intel.interviewStyleLabel}
                    </span>
                  )}
                </div>
                <h2 className="mt-1.5 text-lg font-bold text-white">
                  {activeTarget?.intel
                    ? `${activeTarget.intel.canonicalCompany} · ${activeTarget.intel.role}`
                    : '输入你要准备的公司、岗位与 JD，让全站为你活起来'}
                </h2>
              </div>
              <div className="flex items-center gap-2">
                {activeTarget?.intel && (
                  <button
                    type="button"
                    onClick={() => setShowEditForm((v) => !v)}
                    className="minimal-btn-secondary rounded-lg px-2.5 py-1.5 text-xs"
                  >
                    {showEditForm ? '收起输入栏' : '更换公司 / JD'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setBattlePanelOpen(false)}
                  className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* 设定/切换目标表单 */}
            {showEditForm && (
              <form onSubmit={handleGenerate} className="space-y-3 rounded-2xl border border-zinc-800 bg-zinc-950/70 p-4">
                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span className="text-zinc-500">常见目标快填：</span>
                  {QUICK_TARGETS.map((qt) => (
                    <button
                      key={qt.company}
                      type="button"
                      onClick={() => {
                        setCompanyInput(qt.company);
                        setRoleInput(qt.role);
                      }}
                      className="rounded-md border border-zinc-800 bg-zinc-900 px-2 py-0.5 text-zinc-300 hover:border-zinc-600 hover:text-white"
                    >
                      {qt.company} · {qt.role}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[11px] text-zinc-400">
                      目标公司名称（支持 100+ 大中厂/AI/手机厂自动识别，小厂可留空或直接填）
                    </label>
                    <input
                      value={companyInput}
                      onChange={(e) => setCompanyInput(e.target.value)}
                      placeholder="如：字节跳动 / 小米 / 华为 / DeepSeek / 某杭州初创团队"
                      className="minimal-input w-full rounded-xl px-3 py-2 text-xs"
                    />
                    {companyInput.trim() && (
                      <div className="mt-1 text-[10.5px]">
                        {liveMatchPreview ? (
                          <span className="text-emerald-400">
                            ✓ 已命中 100+ 考情库：{liveMatchPreview.canonicalName}（{liveMatchPreview.tierLabel} · 将自动检索公开面经并匹配真实面风）
                          </span>
                        ) : (
                          <span className="text-zinc-400">
                            未在热门大中厂名单中 · 将诚实跳过无效搜面经，直接按中小厂务实模式紧扣 JD 定制
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-zinc-400">目标岗位（必填）</label>
                    <input
                      required
                      value={roleInput}
                      onChange={(e) => setRoleInput(e.target.value)}
                      placeholder="如：大模型 Agent 工程师 / Android 开发工程师 / Java 后端实习生"
                      className="minimal-input w-full rounded-xl px-3 py-2 text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] text-zinc-400">
                    岗位 JD（选填，贴得越完整，简历、八股、算法与模拟面越精准）
                  </label>
                  <textarea
                    rows={4}
                    value={jdInput}
                    onChange={(e) => setJdInput(e.target.value)}
                    placeholder="把 Boss 直聘 / 官网上的岗位职责与任职要求粘贴到这里..."
                    className="minimal-input w-full rounded-xl p-3 text-xs leading-relaxed"
                  />
                </div>

                {intelError && (
                  <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
                    {intelError}
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2">
                  {activeTarget && (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTarget(null);
                        setBattlePanelOpen(false);
                      }}
                      className="flex items-center gap-1 text-[11px] text-zinc-500 hover:text-rose-400"
                    >
                      <RotateCcw className="h-3 w-3" />
                      清空当前目标
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={intelLoading}
                    className="minimal-btn-primary ml-auto flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold disabled:opacity-50"
                  >
                    {intelLoading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5" />
                    )}
                    {intelLoading
                      ? '正在查考情、检索公开面经并生成全链路攻略...'
                      : '生成全链路备战报告并联动全站'}
                  </button>
                </div>
              </form>
            )}

            {/* 加载态 */}
            {intelLoading && !activeTarget?.intel && (
              <div className="flex flex-col items-center justify-center gap-2 py-12 text-xs text-zinc-400">
                <Loader2 className="h-6 w-6 animate-spin text-indigo-400" />
                <span>正在结合 100+ 考情库、公开面经与 JD 生成专属备战作战图...</span>
              </div>
            )}

            {/* 全链路备战作战报告正文 */}
            {activeTarget?.intel && (
              <div className="space-y-4 text-xs leading-relaxed">
                {/* 1. 企业真实面风 + 联网检索状态 */}
                <div className="rounded-2xl border border-indigo-500/25 bg-indigo-500/[0.06] p-4 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-indigo-200">
                      1. 企业真实面风与考情画像（{activeTarget.intel.typicalRounds}）
                    </span>
                    <span className="text-[11px] text-emerald-300">
                      {activeTarget.intel.liveSearchNote}
                    </span>
                  </div>
                  <p className="text-[13px] text-zinc-100">{activeTarget.intel.companyProfileSummary}</p>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {activeTarget.intel.interviewTraits.map((t, i) => (
                      <span
                        key={i}
                        className="rounded-lg border border-zinc-800 bg-zinc-950/70 px-2.5 py-1 text-[11px] text-zinc-300"
                      >
                        • {t}
                      </span>
                    ))}
                  </div>
                </div>

                {/* 2. 实时检索到的公开面经原文（仅知名大中厂有命中时显示） */}
                {activeTarget.intel.livePosts.length > 0 && (
                  <div className="rounded-2xl border border-zinc-800 bg-zinc-950/70 p-4 space-y-2.5">
                    <div className="font-semibold text-white">
                      2. 刚刚从公开技术社区检索到的参考面经（点击直达原文）
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {activeTarget.intel.livePosts.map((post, i) => (
                        <a
                          key={i}
                          href={post.url}
                          target="_blank"
                          rel="noreferrer"
                          className="group rounded-xl border border-zinc-800 bg-zinc-900/60 p-3 transition hover:border-indigo-500/50"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="font-semibold text-zinc-100 group-hover:text-indigo-300">
                              {post.title}
                            </span>
                            <ExternalLink className="h-3.5 w-3.5 shrink-0 text-zinc-500 group-hover:text-indigo-300" />
                          </div>
                          {post.brief && (
                            <p className="mt-1 line-clamp-2 text-[11px] text-zinc-400">{post.brief}</p>
                          )}
                          <div className="mt-1.5 text-[10px] text-zinc-500">
                            来源：{post.source} {post.views ? `· ${post.views} 阅读` : ''}
                          </div>
                        </a>
                      ))}
                    </div>
                  </div>
                )}

                {/* 3. 简历修改侧重 + 4. 高频预测真题 */}
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div className="rounded-2xl border border-zinc-800 bg-zinc-950/70 p-4 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-1.5 font-semibold text-emerald-300">
                        <FileText className="h-3.5 w-3.5" />
                        针对该司的简历修改侧重
                      </span>
                      <button
                        type="button"
                        onClick={handleJumpToStudioTailor}
                        className="text-[11px] text-emerald-300 hover:underline"
                      >
                        去简历工坊按此 JD 派生 →
                      </button>
                    </div>
                    <ul className="space-y-1.5 text-zinc-300">
                      {activeTarget.intel.resumeFocus.map((tip, i) => (
                        <li key={i} className="flex items-start gap-1.5">
                          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                          <span>{tip}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="rounded-2xl border border-zinc-800 bg-zinc-950/70 p-4 space-y-2.5">
                    <span className="font-semibold text-amber-300">
                      该司该岗大概率会问的一面真题预测
                    </span>
                    <ol className="list-decimal space-y-1.5 pl-4 text-zinc-300">
                      {activeTarget.intel.predictedQuestions.map((q, i) => (
                        <li key={i}>{q}</li>
                      ))}
                    </ol>
                  </div>
                </div>

                {/* 5. 针对性八股 + 外部优质八股/面经直达 */}
                <div className="rounded-2xl border border-zinc-800 bg-zinc-950/70 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 font-semibold text-white">
                      <BookOpen className="h-3.5 w-3.5 text-emerald-400" />
                      专属八股复习清单 & 高质量外部面经/八股站直达
                    </span>
                    <Link
                      href="/learn"
                      onClick={() => setBattlePanelOpen(false)}
                      className="text-[11px] text-emerald-300 hover:underline"
                    >
                      去站内扫盲与八股（已置顶必考） →
                    </Link>
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {activeTarget.intel.baguTopics.map((item, i) => (
                      <div key={i} className="rounded-xl border border-zinc-800/80 bg-zinc-900/50 p-2.5">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                              item.priority === '必考'
                                ? 'bg-rose-500/20 text-rose-300'
                                : item.priority === '高频'
                                ? 'bg-amber-500/20 text-amber-300'
                                : 'bg-sky-500/20 text-sky-300'
                            }`}
                          >
                            {item.priority}
                          </span>
                          <span className="font-semibold text-zinc-100">{item.topic}</span>
                        </div>
                        <p className="mt-1 text-[11px] text-zinc-400">{item.why}</p>
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-wrap gap-2 pt-1">
                    {activeTarget.intel.baguLinks.map((lk, i) => (
                      <a
                        key={i}
                        href={lk.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-[11px] font-medium text-zinc-200 transition hover:border-emerald-500/50 hover:text-emerald-300"
                        title={lk.reason}
                      >
                        <ExternalLink className="h-3 w-3" />
                        {lk.title}
                      </a>
                    ))}
                  </div>
                </div>

                {/* 6. 针对性算法刷题策略 + 力扣 Hot 100 / CodeTop / 牛客 ACM 直达 */}
                <div className="rounded-2xl border border-zinc-800 bg-zinc-950/70 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 font-semibold text-white">
                      <Code2 className="h-3.5 w-3.5 text-indigo-400" />
                      专属算法刷题规划 & 力扣 / CodeTop / 牛客外链直达
                    </span>
                    <Link
                      href="/sandbox"
                      onClick={() => setBattlePanelOpen(false)}
                      className="text-[11px] text-indigo-300 hover:underline"
                    >
                      去站内手撕 / ACM 考场 →
                    </Link>
                  </div>
                  <p className="text-zinc-300">{activeTarget.intel.algoStrategy}</p>
                  <div className="flex flex-wrap gap-2">
                    {activeTarget.intel.algoLinks.map((lk, i) => (
                      <a
                        key={i}
                        href={lk.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-500/35 bg-indigo-500/10 px-3 py-1.5 text-[11px] font-medium text-indigo-200 transition hover:bg-indigo-500/20"
                        title={lk.reason}
                      >
                        <ExternalLink className="h-3 w-3" />
                        {lk.title}
                      </a>
                    ))}
                  </div>
                </div>

                {/* 底部一键启动对应企业面风的模拟面试 */}
                <div className="flex flex-wrap items-center justify-end gap-2 border-t border-zinc-800 pt-4">
                  <button
                    type="button"
                    disabled={launchingStyle !== null}
                    onClick={() => handleLaunchInterviewFromTarget('pragmatic')}
                    className="minimal-btn-secondary flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium disabled:opacity-50"
                  >
                    {launchingStyle === 'pragmatic' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    先温和热身一面
                  </button>
                  <button
                    type="button"
                    disabled={launchingStyle !== null}
                    onClick={() => handleLaunchInterviewFromTarget('auto')}
                    className="flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-emerald-400 disabled:opacity-50"
                  >
                    {launchingStyle === 'auto' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Play className="h-3.5 w-3.5" />
                    )}
                    按「{activeTarget.intel.canonicalCompany}」真实面风开模拟面（{activeTarget.intel.interviewStyleLabel}）
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
