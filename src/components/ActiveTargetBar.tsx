'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  ArrowUpRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ClipboardPaste,
  Code2,
  Compass,
  ExternalLink,
  FileText,
  History,
  Loader2,
  Play,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Target,
  Trash2,
  X,
} from 'lucide-react';
import { useWorkspace } from '@/components/WorkspaceProvider';
import { matchChinaCompany } from '@/data/china-companies';
import {
  getByokHeaders,
  saveStudioUiState,
  type ParsedExternalPost,
} from '@/lib/client-settings';

export function ActiveTargetBar() {
  const pathname = usePathname();
  const router = useRouter();
  const {
    byok,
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

  const [showPasteBox, setShowPasteBox] = useState(false);
  const [pasteSource, setPasteSource] = useState('牛客网');
  const [pastePostText, setPastePostText] = useState('');
  const [parsingPost, setParsingPost] = useState(false);
  const [parsePostErr, setParsePostErr] = useState('');
  const [savedQMap, setSavedQMap] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (battlePanelOpen) {
      setCompanyInput(activeTarget?.company || '');
      setRoleInput(activeTarget?.role || '');
      setJdInput(activeTarget?.jd || '');
      setShowEditForm(!activeTarget?.intel);
    }
  }, [battlePanelOpen, activeTarget]);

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

  const handleParseExternalPost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTarget?.intel || pastePostText.trim().length < 20) {
      setParsePostErr('请粘贴至少 20 字的完整面经正文（含问题或流程）');
      return;
    }
    setParsingPost(true);
    setParsePostErr('');
    try {
      const res = await fetch('/api/target/parse-post', {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...getByokHeaders(byok) },
        body: JSON.stringify({
          company: activeTarget.intel.canonicalCompany,
          role: activeTarget.role,
          sourceHint: pasteSource,
          rawText: pastePostText.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '面经解析失败');
      const nextImported: ParsedExternalPost[] = [
        data.post,
        ...(activeTarget.intel.userImportedPosts || []),
      ].slice(0, 6);
      setActiveTarget({
        ...activeTarget,
        intel: {
          ...activeTarget.intel,
          userImportedPosts: nextImported,
        },
        updatedAt: new Date().toISOString(),
      });
      setPastePostText('');
      setShowPasteBox(false);
    } catch (err) {
      setParsePostErr(err instanceof Error ? err.message : '面经解析失败，请重试');
    } finally {
      setParsingPost(false);
    }
  };

  const handleSaveQuestionToDefense = async (q: string) => {
    if (!activeTarget?.intel) return;
    setSavedQMap((prev) => ({ ...prev, [q]: true }));
    await fetch('/api/defense/claims', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        action: 'create_manual',
        section: `${activeTarget.intel.canonicalCompany} · 最新面经真题`.slice(0, 40),
        claimText: q,
      }),
    }).catch(() => {});
  };

  const handleRemoveImportedPost = (postId: string) => {
    if (!activeTarget?.intel) return;
    setActiveTarget({
      ...activeTarget,
      intel: {
        ...activeTarget.intel,
        userImportedPosts: (activeTarget.intel.userImportedPosts || []).filter(
          (p) => p.id !== postId
        ),
      },
    });
  };

  const handleLaunchInterviewFromTarget = async (style: 'auto' | 'pragmatic') => {
    if (!activeTarget) return;
    setLaunchingStyle(style);
    try {
      const intel = activeTarget.intel;
      const importedQs = (intel?.userImportedPosts || [])
        .filter((p) => p.authenticityLevel !== 'low')
        .flatMap((p) => p.extractedQuestions)
        .slice(0, 6);
      const brief = intel
        ? [
            intel.companyProfileSummary,
            importedQs.length > 0
              ? `【候选人刚导入的该司最新一手面经真题（必须优先抽问这些题并追问细节！）】：\n- ${importedQs.join('\n- ')}`
              : '',
            intel.livePosts.length > 0
              ? `近期公开面经高频参考：${intel.livePosts.map((p) => `[${p.publishedAt}] ${p.title}`).join('；')}`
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
      {/* 全局常驻「当前备战目标与操作足迹条」（清晰浅色高对比） */}
      <div className="border-b border-slate-200 bg-slate-50/90 dark:border-slate-800 dark:bg-slate-900/80">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2.5 px-4 py-2.5 text-sm sm:px-6">
          <div className="flex min-w-0 flex-wrap items-center gap-2.5">
            {activeTarget ? (
              <>
                <button
                  type="button"
                  onClick={() => setBattlePanelOpen(true)}
                  className="flex min-w-0 items-center gap-2 rounded-xl border border-blue-200 bg-white px-3 py-1.5 text-left shadow-xs transition hover:border-blue-400 dark:border-blue-500/35 dark:bg-slate-950"
                >
                  <Target className="h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />
                  <span className="truncate font-bold text-slate-900 dark:text-white">
                    {activeTarget.company || '目标团队'} · {activeTarget.role}
                  </span>
                  {activeTarget.intel && (
                    <span className="hidden rounded-md bg-blue-50 px-2 py-0.5 text-xs font-semibold text-blue-700 md:inline dark:bg-blue-950/80 dark:text-blue-300">
                      {activeTarget.intel.interviewStyleLabel}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setBattlePanelOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-blue-700"
                >
                  {intelLoading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Compass className="h-3.5 w-3.5" />
                  )}
                  查看备战报告
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setShowEditForm(true);
                    setBattlePanelOpen(true);
                  }}
                  className="text-xs font-medium text-slate-500 hover:text-slate-900 hover:underline dark:text-slate-400 dark:hover:text-white"
                >
                  切换目标
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setShowEditForm(true);
                  setBattlePanelOpen(true);
                }}
                className="flex items-center gap-2 rounded-xl border border-dashed border-blue-400 bg-blue-50/70 px-3.5 py-1.5 text-sm font-semibold text-blue-700 transition hover:bg-blue-100/80 dark:border-blue-500/50 dark:bg-blue-500/10 dark:text-blue-300"
              >
                <Sparkles className="h-4 w-4" />
                设定你要准备的公司、岗位与 JD（全站面经 / 面试 / 八股 / 刷题自动联动）
              </button>
            )}
          </div>

          {/* 右侧：一键回到进行中的模拟面试 + 最近面试足迹 */}
          <div className="relative flex shrink-0 items-center gap-2">
            {ongoingSession && !isViewingThatSession && (
              <Link
                href={`/interview/${ongoingSession.id}`}
                className="flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-100 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-200"
              >
                <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
                <span className="max-w-[180px] truncate">
                  回到面试：{ongoingSession.title}
                </span>
                <ArrowUpRight className="h-3.5 w-3.5 shrink-0" />
              </Link>
            )}

            <button
              type="button"
              onClick={() => setShowHistoryMenu((v) => !v)}
              className="minimal-btn-secondary flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold"
            >
              <History className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
              <span>最近面试 ({recentSessions.length})</span>
              <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
            </button>

            {showHistoryMenu && (
              <div className="minimal-card absolute top-11 right-0 z-50 w-80 rounded-2xl p-3.5 shadow-xl">
                <div className="mb-2.5 flex items-center justify-between border-b border-slate-200 pb-2 dark:border-slate-800">
                  <span className="text-sm font-bold text-slate-900 dark:text-white">最近模拟面试足迹</span>
                  <button
                    type="button"
                    onClick={() => setShowHistoryMenu(false)}
                    className="text-slate-400 hover:text-slate-700 dark:hover:text-white"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {recentSessions.length === 0 ? (
                  <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                    还没有模拟面试记录，在「简历工坊」或「备战报告」里随时可以开面。
                  </p>
                ) : (
                  <div className="max-h-72 space-y-2 overflow-y-auto">
                    {recentSessions.map((s) => (
                      <Link
                        key={s.id}
                        href={`/interview/${s.id}`}
                        onClick={() => setShowHistoryMenu(false)}
                        className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5 transition hover:border-blue-400 hover:bg-blue-50/40 dark:border-slate-800 dark:bg-slate-900/70"
                      >
                        <div className="min-w-0">
                          <div className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                            {s.title}
                          </div>
                          <div className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                            <span
                              className={
                                s.stage === 'completed'
                                  ? 'text-slate-500 dark:text-slate-400'
                                  : 'font-semibold text-emerald-700 dark:text-emerald-400'
                              }
                            >
                              {s.stage === 'completed'
                                ? `已复盘${s.overallScore !== null ? ` · ${s.overallScore}分` : ''}`
                                : `进行中 · 第 ${s.roundCount}/${s.maxRounds} 轮`}
                            </span>
                            <span>· {s.updatedAt.slice(5, 10)}</span>
                          </div>
                        </div>
                        <ArrowUpRight className="h-4 w-4 shrink-0 text-slate-400" />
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-3 backdrop-blur-sm sm:p-5"
          onClick={() => setBattlePanelOpen(false)}
        >
          <div
            className="minimal-card max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-3xl p-6 shadow-2xl sm:p-7 space-y-6"
            onClick={(e) => e.stopPropagation()}
          >
            {/* 头部 */}
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-blue-700 dark:bg-blue-950/70 dark:text-blue-300">
                    全链路动态备战报告
                  </span>
                  {activeTarget?.intel && (
                    <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                      {activeTarget.intel.interviewStyleLabel}
                    </span>
                  )}
                </div>
                <h2 className="mt-2 text-xl font-bold text-slate-900 dark:text-white">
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
                    className="minimal-btn-secondary rounded-xl px-3 py-1.5 text-xs font-semibold"
                  >
                    {showEditForm ? '收起输入栏' : '更换公司 / JD'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setBattlePanelOpen(false)}
                  className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-white"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {/* 设定/切换目标表单 */}
            {showEditForm && (
              <form
                onSubmit={handleGenerate}
                className="space-y-4 rounded-2xl border border-slate-200 bg-slate-50/80 p-5 dark:border-slate-800 dark:bg-slate-900/60"
              >
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      目标公司名称（支持 109 家热门大中厂/AI/手机厂自动识别，小厂可留空或直接填）
                    </label>
                    <input
                      value={companyInput}
                      onChange={(e) => setCompanyInput(e.target.value)}
                      placeholder="如：字节跳动 / 小米 / 华为 / DeepSeek / 某杭州初创团队"
                      className="minimal-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                    />
                    {companyInput.trim() && (
                      <div className="mt-1.5 text-xs">
                        {liveMatchPreview ? (
                          <span className="font-medium text-emerald-700 dark:text-emerald-400">
                            ✓ 已命中热门企业考情库：{liveMatchPreview.canonicalName}（{liveMatchPreview.tierLabel} · 自动检索近期公开面经）
                          </span>
                        ) : (
                          <span className="text-slate-500 dark:text-slate-400">
                            未收录在热门大中厂库中 · 将诚实跳过无效搜面经，按中小厂务实模式紧扣 JD 定制
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      目标岗位（必填）
                    </label>
                    <input
                      required
                      value={roleInput}
                      onChange={(e) => setRoleInput(e.target.value)}
                      placeholder="如：大模型 Agent 实习生 / Android 开发工程师 / Java 后端"
                      className="minimal-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    岗位 JD（选填，贴得越完整，简历、八股、刷题清单与模拟面越精准）
                  </label>
                  <textarea
                    rows={4}
                    value={jdInput}
                    onChange={(e) => setJdInput(e.target.value)}
                    placeholder="把 Boss 直聘 / 官网上的岗位职责与任职要求粘贴到这里..."
                    className="minimal-input w-full rounded-xl p-3.5 text-sm leading-relaxed"
                  />
                </div>

                {intelError && (
                  <p className="rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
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
                      className="flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-rose-600"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      清空当前目标
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={intelLoading}
                    className="minimal-btn-primary ml-auto flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold disabled:opacity-50"
                  >
                    {intelLoading ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Sparkles className="h-4 w-4" />
                    )}
                    {intelLoading
                      ? '正在查考情、过滤近期面经并生成全链路攻略...'
                      : '生成全链路备战报告并联动全站'}
                  </button>
                </div>
              </form>
            )}

            {intelLoading && !activeTarget?.intel && (
              <div className="flex flex-col items-center justify-center gap-3 py-14 text-sm text-slate-500">
                <Loader2 className="h-7 w-7 animate-spin text-blue-600" />
                <span>正在结合 109 家考情库、近期公开面经与 JD 生成专属攻略...</span>
              </div>
            )}

            {/* 全链路备战报告正文 */}
            {activeTarget?.intel && (
              <div className="space-y-5 text-sm leading-relaxed">
                {/* 1. 企业真实面风 */}
                <div className="rounded-2xl border border-blue-200 bg-blue-50/60 p-5 space-y-2.5 dark:border-blue-500/30 dark:bg-blue-500/10">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-base font-bold text-blue-900 dark:text-blue-200">
                      1. 企业真实面风与考情画像（{activeTarget.intel.typicalRounds}）
                    </span>
                    <span className="text-xs font-medium text-emerald-700 dark:text-emerald-300">
                      {activeTarget.intel.liveSearchNote}
                    </span>
                  </div>
                  <p className="text-[15px] text-slate-800 dark:text-slate-100">
                    {activeTarget.intel.companyProfileSummary}
                  </p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    {activeTarget.intel.interviewTraits.map((t, i) => (
                      <span
                        key={i}
                        className="rounded-xl border border-blue-200/80 bg-white px-3 py-1.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                      >
                        • {t}
                      </span>
                    ))}
                  </div>
                </div>

                {/* 2. 近期可信参考面经 + 自贴牛客/小红书面经 */}
                <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-5 space-y-3.5 dark:border-slate-800 dark:bg-slate-900/60">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-base font-bold text-slate-900 dark:text-white">
                        2. 近期可信参考面经（严格近 {activeTarget.intel.maxAgeMonths || 12} 个月 · 宁缺毋滥）
                      </span>
                      {typeof activeTarget.intel.filteredOutCount === 'number' &&
                        activeTarget.intel.filteredOutCount > 0 && (
                          <span className="rounded-lg bg-slate-200/80 px-2.5 py-0.5 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                            已自动屏蔽 {activeTarget.intel.filteredOutCount} 篇过时旧帖 / 广告 / 串台帖
                          </span>
                        )}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setShowPasteBox((v) => !v);
                        setParsePostErr('');
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800 transition hover:bg-emerald-100 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-300"
                    >
                      <ClipboardPaste className="h-3.5 w-3.5" />
                      {showPasteBox ? '收起粘贴框' : '粘贴牛客/小红书最新面经（辨真伪 + 按此考我）'}
                    </button>
                  </div>

                  {showPasteBox && (
                    <form
                      onSubmit={handleParseExternalPost}
                      className="space-y-3 rounded-xl border border-emerald-300 bg-white p-4 dark:border-emerald-500/30 dark:bg-slate-950"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-medium text-emerald-800 dark:text-emerald-300">
                          把你在牛客或小红书刚刷到的最新面经正文贴进来：1 秒辨真伪、提炼真题，并自动喂给模拟面试官！
                        </span>
                        <select
                          value={pasteSource}
                          onChange={(e) => setPasteSource(e.target.value)}
                          className="minimal-input rounded-lg px-2.5 py-1 text-xs"
                        >
                          <option value="牛客网">来自牛客网</option>
                          <option value="小红书">来自小红书</option>
                          <option value="社群/同学分享">来自社群/同学分享</option>
                        </select>
                      </div>
                      <textarea
                        rows={4}
                        value={pastePostText}
                        onChange={(e) => setPastePostText(e.target.value)}
                        placeholder="直接粘贴面经原文（无需排版，广告和情绪吐槽会自动过滤）..."
                        className="minimal-input w-full rounded-xl p-3 text-sm leading-relaxed"
                      />
                      {parsePostErr && <p className="text-xs text-rose-600 dark:text-rose-300">{parsePostErr}</p>}
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setShowPasteBox(false)}
                          className="minimal-btn-secondary rounded-xl px-3.5 py-1.5 text-xs font-semibold"
                        >
                          取消
                        </button>
                        <button
                          type="submit"
                          disabled={parsingPost}
                          className="minimal-btn-primary flex items-center gap-1.5 rounded-xl px-4 py-1.5 text-xs font-semibold disabled:opacity-50"
                        >
                          {parsingPost ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ShieldCheck className="h-3.5 w-3.5" />}
                          {parsingPost ? '正在辨真伪并拆题...' : '辨真伪 · 拆真题并注入模拟面'}
                        </button>
                      </div>
                    </form>
                  )}

                  {(activeTarget.intel.userImportedPosts || []).length > 0 && (
                    <div className="space-y-3">
                      {(activeTarget.intel.userImportedPosts || []).map((imp) => (
                        <div
                          key={imp.id}
                          className="rounded-xl border border-emerald-300 bg-emerald-50/70 p-4 space-y-2.5 dark:border-emerald-500/35 dark:bg-emerald-500/10"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                                  imp.authenticityLevel === 'high'
                                    ? 'bg-emerald-600 text-white'
                                    : imp.authenticityLevel === 'medium'
                                    ? 'bg-amber-500 text-white'
                                    : 'bg-rose-600 text-white'
                                }`}
                              >
                                {imp.authenticityBadge}
                              </span>
                              <span className="rounded-md bg-white px-2 py-0.5 text-xs font-medium text-slate-600 dark:bg-slate-900 dark:text-slate-300">
                                自贴导入 · {imp.sourceHint}
                              </span>
                              <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                                ✓ 已注入下方模拟面试官考纲
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleRemoveImportedPost(imp.id)}
                              className="text-slate-400 hover:text-rose-600"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                          <p className="text-sm text-slate-800 dark:text-slate-100">
                            <strong>真伪研判：</strong>
                            {imp.authenticityReason}
                          </p>
                          <p className="text-xs text-slate-600 dark:text-slate-300">
                            <strong>时效评估：</strong>
                            {imp.freshnessAssessment}
                          </p>
                          <div className="space-y-1.5 pt-1">
                            {imp.extractedQuestions.map((q, qi) => (
                              <div
                                key={qi}
                                className="flex items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-white px-3 py-2 text-sm text-slate-800 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
                              >
                                <span>
                                  {qi + 1}. {q}
                                </span>
                                <button
                                  type="button"
                                  disabled={Boolean(savedQMap[q])}
                                  onClick={() => handleSaveQuestionToDefense(q)}
                                  className="shrink-0 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-300"
                                >
                                  {savedQMap[q] ? '已入账本' : '+ 存进账本'}
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {activeTarget.intel.livePosts.length > 0 ? (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {activeTarget.intel.livePosts.map((post, i) => (
                        <a
                          key={i}
                          href={post.url}
                          target="_blank"
                          rel="noreferrer"
                          className="group rounded-xl border border-slate-200 bg-white p-4 shadow-xs transition hover:border-blue-400 hover:shadow-sm dark:border-slate-800 dark:bg-slate-950"
                        >
                          <div className="mb-2 flex flex-wrap items-center gap-1.5 text-xs">
                            <span
                              className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-semibold ${
                                post.freshnessLevel === 'fresh_3m'
                                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                                  : post.freshnessLevel === 'recent_12m'
                                  ? 'bg-blue-50 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300'
                                  : 'bg-amber-50 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
                              }`}
                            >
                              <Calendar className="h-3 w-3" />
                              {post.publishedAt} · {post.freshnessLabel}
                            </span>
                            <span className="rounded-md bg-slate-100 px-2 py-0.5 font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                              {post.postTypeLabel}
                            </span>
                          </div>
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-sm font-bold text-slate-900 group-hover:text-blue-700 dark:text-white dark:group-hover:text-blue-300">
                              {post.title}
                            </span>
                            <ExternalLink className="h-4 w-4 shrink-0 text-slate-400 group-hover:text-blue-600" />
                          </div>
                          {post.brief && (
                            <p className="mt-1.5 line-clamp-2 text-xs text-slate-600 dark:text-slate-400">
                              {post.brief}
                            </p>
                          )}
                          <div className="mt-2 text-xs text-slate-500">
                            {post.source}
                            {post.author ? ` · ${post.author}` : ''}
                            {post.views ? ` · ${post.views} 阅读` : ''}
                          </div>
                        </a>
                      ))}
                    </div>
                  ) : (
                    <div className="rounded-xl border border-dashed border-slate-300 bg-white p-4 text-sm text-slate-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300">
                      {activeTarget.intel.isKnownCompany
                        ? `公开社区近 ${activeTarget.intel.maxAgeMonths || 12} 个月内暂未检出更多高可信一手新帖（已严苛拦截过时旧帖、串台帖与引流帖，宁缺毋滥）。请直接点击下方「牛客网 / 小红书今年最新面经」外链看近一周真帖，复制过来贴到右上角按钮即可 1 秒辨真伪并用来模拟面试！`
                        : '该公司为中小厂/初创团队，网上通常没有公开面经；已直接紧扣你提供的岗位 JD 定制备战策略。'}
                    </div>
                  )}
                </div>

                {/* 3. 简历修改侧重 + 真题预测 */}
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3 dark:border-slate-800 dark:bg-slate-900/60">
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-1.5 text-base font-bold text-emerald-700 dark:text-emerald-300">
                        <FileText className="h-4 w-4" />
                        针对该司的简历修改侧重
                      </span>
                      <button
                        type="button"
                        onClick={handleJumpToStudioTailor}
                        className="text-xs font-semibold text-blue-600 hover:underline dark:text-blue-400"
                      >
                        去按此 JD 派生 →
                      </button>
                    </div>
                    <ul className="space-y-2 text-slate-700 dark:text-slate-200">
                      {activeTarget.intel.resumeFocus.map((tip, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <CheckCircle2 className="mt-1 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                          <span>{tip}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3 dark:border-slate-800 dark:bg-slate-900/60">
                    <span className="text-base font-bold text-amber-700 dark:text-amber-300">
                      该司该岗大概率会问的一面真题预测
                    </span>
                    <ol className="list-decimal space-y-2 pl-5 text-slate-700 dark:text-slate-200">
                      {activeTarget.intel.predictedQuestions.map((q, i) => (
                        <li key={i}>{q}</li>
                      ))}
                    </ol>
                  </div>
                </div>

                {/* 4. 八股与刷题外链 */}
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3 dark:border-slate-800 dark:bg-slate-900/60">
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-1.5 text-base font-bold text-slate-900 dark:text-white">
                        <BookOpen className="h-4 w-4 text-emerald-600" />
                        必考八股与面经外链
                      </span>
                      <Link
                        href="/learn"
                        onClick={() => setBattlePanelOpen(false)}
                        className="text-xs font-semibold text-blue-600 hover:underline dark:text-blue-400"
                      >
                        去备考清单 →
                      </Link>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {activeTarget.intel.baguLinks.map((lk, i) => (
                        <a
                          key={i}
                          href={lk.url}
                          target="_blank"
                          rel="noreferrer"
                          title={lk.reason}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-blue-400 hover:bg-blue-50 hover:text-blue-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          {lk.title}
                        </a>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3 dark:border-slate-800 dark:bg-slate-900/60">
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-1.5 text-base font-bold text-slate-900 dark:text-white">
                        <Code2 className="h-4 w-4 text-blue-600" />
                        力扣 / CodeTop / 牛客刷题直达
                      </span>
                      <Link
                        href="/learn?tab=algo"
                        onClick={() => setBattlePanelOpen(false)}
                        className="text-xs font-semibold text-blue-600 hover:underline dark:text-blue-400"
                      >
                        去可勾选刷题清单 →
                      </Link>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      {activeTarget.intel.algoStrategy}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {activeTarget.intel.algoLinks.map((lk, i) => (
                        <a
                          key={i}
                          href={lk.url}
                          target="_blank"
                          rel="noreferrer"
                          title={lk.reason}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 transition hover:bg-blue-100 dark:border-blue-500/35 dark:bg-blue-500/15 dark:text-blue-300"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          {lk.title}
                        </a>
                      ))}
                    </div>
                  </div>
                </div>

                {/* 底部一键启动对应企业面风模拟面 */}
                <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
                  <button
                    type="button"
                    disabled={launchingStyle !== null}
                    onClick={() => handleLaunchInterviewFromTarget('pragmatic')}
                    className="minimal-btn-secondary flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-semibold disabled:opacity-50"
                  >
                    {launchingStyle === 'pragmatic' && <Loader2 className="h-4 w-4 animate-spin" />}
                    先温和热身一面
                  </button>
                  <button
                    type="button"
                    disabled={launchingStyle !== null}
                    onClick={() => handleLaunchInterviewFromTarget('auto')}
                    className="minimal-btn-primary flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold disabled:opacity-50"
                  >
                    {launchingStyle === 'auto' ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Play className="h-4 w-4" />
                    )}
                    按「{activeTarget.intel.canonicalCompany}」真实面风开模拟面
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
