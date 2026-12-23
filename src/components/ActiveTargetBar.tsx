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

  // 粘贴牛客/小红书最新一手面经解析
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
                      {activeTarget.intel.interviewStyleLabel}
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

                {/* 2. 经严格时效与真实度核验的近期面经 + 用户自贴牛客/小红书最新面经 */}
                <div className="rounded-2xl border border-zinc-800 bg-zinc-950/70 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-white">
                        2. 近期可信参考面经（严格近 {activeTarget.intel.maxAgeMonths || 12} 个月 · 宁缺毋滥）
                      </span>
                      {typeof activeTarget.intel.filteredOutCount === 'number' &&
                        activeTarget.intel.filteredOutCount > 0 && (
                          <span className="rounded-md bg-zinc-900 px-2 py-0.5 text-[10.5px] text-zinc-400">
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
                      className="flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-300 transition hover:bg-emerald-500/20"
                    >
                      <ClipboardPaste className="h-3.5 w-3.5" />
                      {showPasteBox ? '收起粘贴框' : '粘贴牛客/小红书最新面经（辨真伪 + 按此考我）'}
                    </button>
                  </div>

                  {/* 粘贴牛客/小红书最新面经一键去水解析盒 */}
                  {showPasteBox && (
                    <form
                      onSubmit={handleParseExternalPost}
                      className="space-y-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/[0.04] p-3.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <span className="text-emerald-200">
                          去牛客或小红书复制一篇刚发布的最新面经贴进来：1 秒帮你辨别是不是引流/旧帖、提炼真实考题，并自动喂给模拟面试官！
                        </span>
                        <select
                          value={pasteSource}
                          onChange={(e) => setPasteSource(e.target.value)}
                          className="minimal-input rounded-lg px-2 py-1 text-[11px]"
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
                        placeholder="直接把牛客/小红书上的面经正文粘贴到这里（不用手动排版，广告和吐槽我会自动过滤）..."
                        className="minimal-input w-full rounded-xl p-2.5 text-xs leading-relaxed"
                      />
                      {parsePostErr && <p className="text-[11px] text-rose-300">{parsePostErr}</p>}
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setShowPasteBox(false)}
                          className="minimal-btn-secondary rounded-lg px-3 py-1.5 text-[11px]"
                        >
                          取消
                        </button>
                        <button
                          type="submit"
                          disabled={parsingPost}
                          className="minimal-btn-primary flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold disabled:opacity-50"
                        >
                          {parsingPost ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <ShieldCheck className="h-3.5 w-3.5" />
                          )}
                          {parsingPost ? '正在辨真伪并提炼真实考题...' : '辨真伪 · 拆真题并注入模拟面'}
                        </button>
                      </div>
                    </form>
                  )}

                  {/* 用户自贴的最新一手面经解析卡片 */}
                  {(activeTarget.intel.userImportedPosts || []).length > 0 && (
                    <div className="space-y-2.5">
                      {(activeTarget.intel.userImportedPosts || []).map((imp) => (
                        <div
                          key={imp.id}
                          className="rounded-xl border border-emerald-500/30 bg-emerald-500/[0.06] p-3.5 space-y-2"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                                  imp.authenticityLevel === 'high'
                                    ? 'bg-emerald-500/20 text-emerald-200'
                                    : imp.authenticityLevel === 'medium'
                                    ? 'bg-amber-500/20 text-amber-200'
                                    : 'bg-rose-500/20 text-rose-200'
                                }`}
                              >
                                {imp.authenticityBadge}
                              </span>
                              <span className="rounded bg-zinc-900 px-2 py-0.5 text-[10px] text-zinc-300">
                                自贴导入 · {imp.sourceHint}
                              </span>
                              <span className="text-[10.5px] text-emerald-300">
                                ✓ 已自动注入下方模拟面试官考纲
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleRemoveImportedPost(imp.id)}
                              className="text-zinc-500 hover:text-rose-400"
                              title="移除这条导入面经"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          <p className="text-[11.5px] text-zinc-200">
                            <strong>真伪研判：</strong>
                            {imp.authenticityReason}
                          </p>
                          <p className="text-[11px] text-zinc-400">
                            <strong>时效评估：</strong>
                            {imp.freshnessAssessment}
                          </p>
                          <div className="space-y-1.5 pt-1">
                            <div className="text-[11px] font-semibold text-white">
                              去水提炼出的真实考题（可一键存入防穿帮账本）：
                            </div>
                            {imp.extractedQuestions.map((q, qi) => (
                              <div
                                key={qi}
                                className="flex items-center justify-between gap-2 rounded-lg border border-zinc-800 bg-zinc-950/70 px-2.5 py-1.5 text-[11.5px] text-zinc-200"
                              >
                                <span>
                                  {qi + 1}. {q}
                                </span>
                                <button
                                  type="button"
                                  disabled={Boolean(savedQMap[q])}
                                  onClick={() => handleSaveQuestionToDefense(q)}
                                  className="shrink-0 rounded bg-zinc-800 px-2 py-0.5 text-[10px] text-emerald-300 hover:bg-zinc-700 disabled:opacity-50"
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

                  {/* 自动检索到的近期公开面经（均带精确日期、时效徽章与类型标识） */}
                  {activeTarget.intel.livePosts.length > 0 ? (
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {activeTarget.intel.livePosts.map((post, i) => (
                        <a
                          key={i}
                          href={post.url}
                          target="_blank"
                          rel="noreferrer"
                          className="group rounded-xl border border-zinc-800 bg-zinc-900/60 p-3 transition hover:border-indigo-500/50"
                        >
                          <div className="mb-1.5 flex flex-wrap items-center gap-1.5 text-[10px]">
                            <span
                              className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-semibold ${
                                post.freshnessLevel === 'fresh_3m'
                                  ? 'bg-emerald-500/20 text-emerald-300'
                                  : post.freshnessLevel === 'recent_12m'
                                  ? 'bg-sky-500/20 text-sky-300'
                                  : 'bg-amber-500/20 text-amber-300'
                              }`}
                            >
                              <Calendar className="h-2.5 w-2.5" />
                              {post.publishedAt} · {post.freshnessLabel}
                            </span>
                            <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-zinc-300">
                              {post.postTypeLabel}
                            </span>
                            {post.matchLabel && (
                              <span className="rounded bg-indigo-500/15 px-1.5 py-0.5 text-indigo-300">
                                {post.matchLabel}
                              </span>
                            )}
                          </div>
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
                            {post.source}
                            {post.author ? ` · 作者：${post.author}` : ''}
                            {post.views ? ` · ${post.views} 阅读` : ''}
                          </div>
                        </a>
                      ))}
                    </div>
                  ) : (
                    <div className="rounded-xl border border-dashed border-zinc-800 bg-zinc-900/40 p-3.5 text-[11.5px] text-zinc-400">
                      {activeTarget.intel.isKnownCompany ? (
                        <span>
                          公开社区近 {activeTarget.intel.maxAgeMonths || 12} 个月内暂未检出更多高可信一手新帖（已严苛拦截过时旧帖、串台帖与引流帖，绝不拿 2019 老帖子凑数）。推荐直接点击下方
                          <strong className="text-zinc-200">「牛客网 / 小红书今年最新面经」</strong>
                          外链看近一周真帖，复制过来贴到右上角按钮即可 1 秒辨真伪并直接用来模拟面试！
                        </span>
                      ) : (
                        <span>
                          该公司为中小厂/初创团队，网上通常没有公开面经；已直接紧扣你提供的岗位 JD 定制备战策略。如果朋友或群里分享过面经，也可以点右上角粘贴进来解析！
                        </span>
                      )}
                    </div>
                  )}
                </div>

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
