'use client';

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  Eye,
  EyeOff,
  Flame,
  Lightbulb,
  ListChecks,
  Loader2,
  Search,
  Sparkles,
  Target,
  XCircle,
  Zap,
} from 'lucide-react';
import {
  KNOWLEDGE_CARDS,
  KNOWLEDGE_CATEGORIES,
  type KnowledgeCard,
  type KnowledgeCategory,
} from '@/data/knowledge-cards';
import {
  buildExternalAlgoLinks,
  detectRoleTrack,
  resolveCompanyOrSmallStartup,
} from '@/data/china-companies';
import { buildDynamicAlgoChecklist } from '@/data/algo-checklists';
import { useWorkspace } from '@/components/WorkspaceProvider';
import { loadLearnUiState, saveLearnUiState } from '@/lib/client-settings';

function LearnChecklistContent() {
  const searchParams = useSearchParams();
  const {
    learnProgress,
    markCardMastered,
    algoProgress,
    toggleAlgoSolved,
    saveAlgoNote,
    activeTarget,
    setBattlePanelOpen,
  } = useWorkspace();

  const [mainTab, setMainTab] = useState<'bagu' | 'algo'>('bagu');

  // === Tab 1: 八股与大白话扫盲 ===
  const [category, setCategory] = useState<KnowledgeCategory | 'all'>('all');
  const [onlyDue, setOnlyDue] = useState(false);
  const [onlyTargetMatch, setOnlyTargetMatch] = useState(false);
  const [search, setSearch] = useState('');
  const [activeId, setActiveId] = useState<string>(KNOWLEDGE_CARDS[0].id);

  const [selectedQuiz, setSelectedQuiz] = useState<number | null>(null);
  const [feynmanDraft, setFeynmanDraft] = useState('');
  const [showPlainHint, setShowPlainHint] = useState(false);
  const [showAdvancedBlock, setShowAdvancedBlock] = useState(false);
  const [justCheckedIn, setJustCheckedIn] = useState(false);

  // === Tab 2: 力扣 / 牛客刷题打卡 ===
  const [algoFilterStatus, setAlgoFilterStatus] = useState<'all' | 'todo' | 'done'>('all');
  const [algoFilterDiff, setAlgoFilterDiff] = useState<'all' | '简单' | '中等' | '困难'>('all');
  const [algoSearch, setAlgoSearch] = useState('');

  // 从 URL (?tab=algo) 或本地状态恢复上次位置
  useEffect(() => {
    const queryTab = searchParams.get('tab');
    const saved = loadLearnUiState();
    if (queryTab === 'algo' || queryTab === 'bagu') {
      setMainTab(queryTab);
      saveLearnUiState({ tab: queryTab });
    } else if (saved.tab === 'algo' || saved.tab === 'bagu') {
      setMainTab(saved.tab);
    }

    if (saved.category) setCategory(saved.category as KnowledgeCategory | 'all');
    if (saved.activeCardId && KNOWLEDGE_CARDS.some((c) => c.id === saved.activeCardId)) {
      setActiveId(saved.activeCardId);
      setFeynmanDraft(learnProgress[saved.activeCardId]?.feynmanNote || '');
    }
  }, [searchParams]);

  const switchMainTab = (tab: 'bagu' | 'algo') => {
    setMainTab(tab);
    saveLearnUiState({ tab });
  };

  const targetMatchedIds = useMemo(
    () => new Set(activeTarget?.intel?.matchedCardIds || []),
    [activeTarget]
  );

  const nowMs = Date.now();

  const isDueForReview = (cardId: string) => {
    const rec = learnProgress[cardId];
    if (!rec || rec.level === 0) return false;
    return new Date(rec.nextReviewAt).getTime() <= nowMs;
  };

  const baguStats = useMemo(() => {
    let mastered = 0;
    let due = 0;
    for (const c of KNOWLEDGE_CARDS) {
      const rec = learnProgress[c.id];
      if (rec && rec.level > 0) mastered += 1;
      if (rec && rec.level > 0 && new Date(rec.nextReviewAt).getTime() <= nowMs) due += 1;
    }
    return { mastered, due, total: KNOWLEDGE_CARDS.length };
  }, [learnProgress, nowMs]);

  const filteredCards = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = KNOWLEDGE_CARDS.filter((c) => {
      if (category !== 'all' && c.category !== category) return false;
      if (onlyDue && !isDueForReview(c.id)) return false;
      if (onlyTargetMatch && targetMatchedIds.size > 0 && !targetMatchedIds.has(c.id)) return false;
      if (q) {
        const hay = `${c.term} ${c.aliases.join(' ')} ${c.categoryLabel}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (targetMatchedIds.size > 0) {
      return [...list].sort((a, b) => {
        const ha = targetMatchedIds.has(a.id) ? 0 : 1;
        const hb = targetMatchedIds.has(b.id) ? 0 : 1;
        return ha - hb;
      });
    }
    return list;
  }, [category, onlyDue, onlyTargetMatch, search, learnProgress, targetMatchedIds]);

  const activeCard: KnowledgeCard =
    filteredCards.find((c) => c.id === activeId) || filteredCards[0] || KNOWLEDGE_CARDS[0];

  const activeRecord = learnProgress[activeCard.id];
  const isActiveTargetHit = targetMatchedIds.has(activeCard.id);

  const selectCard = (card: KnowledgeCard) => {
    setActiveId(card.id);
    saveLearnUiState({ activeCardId: card.id });
    setSelectedQuiz(null);
    setFeynmanDraft(learnProgress[card.id]?.feynmanNote || '');
    setShowPlainHint(false);
    setShowAdvancedBlock(false);
    setJustCheckedIn(false);
  };

  const handleCheckIn = () => {
    markCardMastered(activeCard.id, feynmanDraft.trim());
    setJustCheckedIn(true);
  };

  const goNextCard = () => {
    const idx = filteredCards.findIndex((c) => c.id === activeCard.id);
    const next = filteredCards[(idx + 1) % filteredCards.length];
    if (next) selectCard(next);
  };

  // === 动态刷题清单计算 ===
  const resolvedProfile = useMemo(() => {
    if (!activeTarget?.company && !activeTarget?.role) return null;
    return resolveCompanyOrSmallStartup(activeTarget.company || '', activeTarget.role || '');
  }, [activeTarget]);

  const resolvedTrack = useMemo(() => {
    if (!activeTarget?.role && !activeTarget?.jd) return null;
    return detectRoleTrack(activeTarget.role || '', activeTarget.jd || '');
  }, [activeTarget]);

  const algoPlan = useMemo(
    () => buildDynamicAlgoChecklist(resolvedProfile, resolvedTrack),
    [resolvedProfile, resolvedTrack]
  );

  const algoExternalLinks = useMemo(() => {
    if (activeTarget?.intel?.algoLinks?.length) return activeTarget.intel.algoLinks;
    const fallbackProfile = resolvedProfile || resolveCompanyOrSmallStartup('', '');
    const fallbackTrack = resolvedTrack || detectRoleTrack('', '');
    return buildExternalAlgoLinks(fallbackProfile, fallbackTrack);
  }, [activeTarget, resolvedProfile, resolvedTrack]);

  const algoSolvedCount = useMemo(
    () => algoPlan.problems.filter((p) => algoProgress[p.id]?.solved).length,
    [algoPlan.problems, algoProgress]
  );

  const filteredAlgoProblems = useMemo(() => {
    const q = algoSearch.trim().toLowerCase();
    return algoPlan.problems.filter((p) => {
      const solved = Boolean(algoProgress[p.id]?.solved);
      if (algoFilterStatus === 'todo' && solved) return false;
      if (algoFilterStatus === 'done' && !solved) return false;
      if (algoFilterDiff !== 'all' && p.difficulty !== algoFilterDiff) return false;
      if (q) {
        const hay = `${p.code} ${p.title} ${p.category} ${p.whyAsk} ${p.keyPattern}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [algoPlan.problems, algoProgress, algoFilterStatus, algoFilterDiff, algoSearch]);

  const intel = activeTarget?.intel || null;

  return (
    <div className="space-y-5">
      {/* 顶部双 Tab 主切换：八股扫盲 + 力扣/牛客刷题打卡 */}
      <div className="minimal-card flex flex-wrap items-center justify-between gap-4 rounded-2xl p-5">
        <div>
          <div className="flex items-center gap-2">
            <BookOpen className="h-5 w-5 text-blue-600 dark:text-blue-400" />
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
              备考清单（八股扫盲 + 力扣/牛客刷题打卡）
            </h1>
          </div>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            没有站内玩具编辑器，也不让你死背全书——先听懂核心概念，再按目标公司直接去力扣/牛客刷最稳命中的原题并打勾。
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-900">
          <button
            type="button"
            onClick={() => switchMainTab('bagu')}
            className={`flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-semibold transition ${
              mainTab === 'bagu'
                ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            <BookOpen className="h-4 w-4" />
            核心八股与大白话 ({baguStats.mastered}/{baguStats.total})
          </button>
          <button
            type="button"
            onClick={() => switchMainTab('algo')}
            className={`flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-semibold transition ${
              mainTab === 'algo'
                ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            <ListChecks className="h-4 w-4" />
            力扣 / 牛客刷题打卡 ({algoSolvedCount}/{algoPlan.problems.length})
          </button>
        </div>
      </div>

      {/* ============================ TAB 1：核心八股与大白话扫盲 ============================ */}
      {mainTab === 'bagu' && (
        <div className="space-y-5">
          {/* 动态目标专属八股与高质量外部面经/八股站直达卡 */}
          {intel ? (
            <div className="minimal-card space-y-4 rounded-2xl border-blue-200 bg-blue-50/40 p-5 dark:border-blue-500/30 dark:bg-blue-500/10">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full bg-blue-100 px-3 py-1 text-xs font-bold text-blue-800 dark:bg-blue-500/25 dark:text-blue-200">
                      <Target className="h-3.5 w-3.5" />
                      已按「{intel.canonicalCompany} · {intel.role}」动态定制八股路线
                    </span>
                    <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                      下方 {targetMatchedIds.size} 张核心词卡已自动置顶标红「🔥 本岗高频」
                    </span>
                  </div>
                  <p className="mt-2 text-sm text-slate-700 dark:text-slate-300">
                    先过下面针对该司整理的高频主题，深度系统复习直接点外链去小林 coding / JavaGuide / 牛客今年最新面经。
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setBattlePanelOpen(true)}
                  className="minimal-btn-secondary shrink-0 rounded-xl px-3.5 py-2 text-xs font-semibold"
                >
                  查看完整备战报告
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                {intel.baguTopics.slice(0, 6).map((item, i) => (
                  <div
                    key={i}
                    className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-md px-2 py-0.5 text-xs font-bold ${
                          item.priority === '必考'
                            ? 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-300'
                            : item.priority === '高频'
                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
                            : 'bg-sky-100 text-sky-800 dark:bg-sky-500/20 dark:text-sky-300'
                        }`}
                      >
                        {item.priority}
                      </span>
                      <span className="text-sm font-bold text-slate-900 dark:text-white">{item.topic}</span>
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                      {item.why}
                    </p>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                  外部精准面经与八股直达：
                </span>
                {intel.baguLinks.map((lk, i) => (
                  <a
                    key={i}
                    href={lk.url}
                    target="_blank"
                    rel="noreferrer"
                    title={lk.reason}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 shadow-xs transition hover:border-blue-400 hover:text-blue-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-blue-400 dark:hover:text-blue-300"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    {lk.title}
                  </a>
                ))}
              </div>
            </div>
          ) : (
            <div className="minimal-card flex flex-wrap items-center justify-between gap-3 rounded-2xl border-dashed border-slate-300 p-4 text-sm dark:border-slate-700">
              <div className="text-slate-700 dark:text-slate-300">
                <strong className="text-slate-900 dark:text-white">
                  想按具体公司（如字节 / 小米 / 华为 / 初创团队）智能筛出必考八股与今年最新面经链接？
                </strong>
                <span className="ml-1 text-slate-500 dark:text-slate-400">
                  设定目标公司与 JD 后，本页会自动置顶本岗必考词卡。
                </span>
              </div>
              <button
                type="button"
                onClick={() => setBattlePanelOpen(true)}
                className="minimal-btn-primary shrink-0 rounded-xl px-4 py-2 text-xs font-semibold"
              >
                设定目标公司与 JD
              </button>
            </div>
          )}

          {/* 进度条 + 分类筛选与搜索 */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {KNOWLEDGE_CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    setCategory(cat.id);
                    saveLearnUiState({ category: cat.id });
                    setOnlyDue(false);
                    setOnlyTargetMatch(false);
                  }}
                  className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                    category === cat.id && !onlyDue && !onlyTargetMatch
                      ? 'bg-slate-900 text-white shadow-sm dark:bg-white dark:text-slate-900'
                      : 'border border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  {cat.label}
                </button>
              ))}

              <button
                type="button"
                onClick={() => {
                  setOnlyDue((v) => !v);
                  setOnlyTargetMatch(false);
                }}
                className={`flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                  onlyDue
                    ? 'border-amber-400 bg-amber-50 text-amber-800 dark:border-amber-500/60 dark:bg-amber-500/15 dark:text-amber-200'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
                }`}
              >
                <Clock className="h-3.5 w-3.5 text-amber-500" />
                今日待复习 ({baguStats.due})
              </button>

              {targetMatchedIds.size > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setOnlyTargetMatch((v) => !v);
                    setOnlyDue(false);
                  }}
                  className={`flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                    onlyTargetMatch
                      ? 'border-rose-400 bg-rose-50 text-rose-800 dark:border-rose-500/60 dark:bg-rose-500/15 dark:text-rose-200'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
                  }`}
                >
                  <Flame className="h-3.5 w-3.5 text-rose-500" />
                  只看本岗高频 ({targetMatchedIds.size})
                </button>
              )}
            </div>

            <div className="relative w-full sm:w-72">
              <Search className="pointer-events-none absolute top-2.5 left-3.5 h-4 w-4 text-slate-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="搜名词（Handler / Compose / RAG）"
                className="minimal-input w-full rounded-xl py-2 pr-3 pl-9 text-sm"
              />
            </div>
          </div>

          {/* 主体：左卡列表 + 右融合单卡学习台 */}
          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
            <div className="minimal-card max-h-[75vh] space-y-1.5 overflow-y-auto rounded-2xl p-3 lg:col-span-4">
              {filteredCards.length === 0 ? (
                <div className="py-12 text-center text-sm text-slate-500">
                  {onlyDue ? '今天没有到期的复习卡片，继续学一张新词吧！' : '没有匹配的知识点，换个关键词试试'}
                </div>
              ) : (
                filteredCards.map((card) => {
                  const rec = learnProgress[card.id];
                  const level = rec?.level || 0;
                  const due = isDueForReview(card.id);
                  const isHit = targetMatchedIds.has(card.id);
                  const isSelected = card.id === activeCard.id;
                  return (
                    <button
                      key={card.id}
                      type="button"
                      onClick={() => selectCard(card)}
                      className={`flex w-full items-center justify-between gap-2 rounded-xl border px-3.5 py-3 text-left transition ${
                        isSelected
                          ? 'border-blue-500 bg-blue-50 text-blue-950 shadow-xs dark:border-blue-400 dark:bg-blue-500/20 dark:text-white'
                          : 'border-transparent bg-slate-50/70 text-slate-800 hover:border-slate-200 hover:bg-slate-100 dark:bg-slate-900/50 dark:text-slate-200 dark:hover:border-slate-700'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          {isHit && (
                            <span className="shrink-0 rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-700 dark:bg-rose-500/20 dark:text-rose-300">
                              本岗高频
                            </span>
                          )}
                          <span className="truncate text-sm font-semibold">{card.term}</span>
                        </div>
                        <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                          {card.categoryLabel}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        {due && (
                          <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                            待复习
                          </span>
                        )}
                        <span
                          className={`h-2.5 w-2.5 rounded-full ${
                            level >= 3
                              ? 'bg-emerald-500'
                              : level >= 1
                              ? 'bg-blue-500'
                              : 'bg-slate-300 dark:bg-slate-700'
                          }`}
                          title={level >= 3 ? '已精通（7天复习）' : level >= 1 ? `已学 ${level} 遍` : '未学习'}
                        />
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            {/* 右侧融合学习工作台 */}
            <div className="minimal-card space-y-5 rounded-2xl p-6 lg:col-span-8">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      {activeCard.categoryLabel}
                    </span>
                    {isActiveTargetHit && (
                      <span className="rounded-lg bg-rose-100 px-2.5 py-1 text-xs font-bold text-rose-700 dark:bg-rose-500/20 dark:text-rose-300">
                        🔥 当前目标岗位高频考点
                      </span>
                    )}
                    {activeRecord && activeRecord.level > 0 && (
                      <span className="rounded-lg bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300">
                        熟练度 Lv.{activeRecord.level} · 下次复习 {activeRecord.nextReviewAt.slice(5, 10)}
                      </span>
                    )}
                  </div>
                  <h2 className="mt-2.5 text-xl font-bold text-slate-900 dark:text-white">
                    {activeCard.term}
                  </h2>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {activeCard.aliases.map((al) => (
                      <span
                        key={al}
                        className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400"
                      >
                        {al}
                      </span>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={goNextCard}
                  className="minimal-btn-secondary flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold"
                >
                  下一张卡
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-4 text-sm leading-relaxed">
                {/* ① 10 秒生活类比 */}
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50/80 p-4 dark:border-emerald-500/30 dark:bg-emerald-500/10">
                  <div className="mb-1.5 flex items-center gap-1.5 text-sm font-bold text-emerald-800 dark:text-emerald-300">
                    <Lightbulb className="h-4.5 w-4.5" />
                    ① 10 秒大白话听懂（生活类比）
                  </div>
                  <p className="text-[15px] leading-relaxed text-slate-800 dark:text-slate-100">
                    {activeCard.beginnerAnalogy}
                  </p>
                </div>

                {/* ② 3 步因果流转 + 没它会怎样 */}
                <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-slate-900/60">
                  <div className="text-sm font-bold text-slate-900 dark:text-white">
                    ② 3 步看懂底层怎么运转
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    {activeCard.threeStepFlow.map((step, i) => (
                      <div
                        key={i}
                        className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900"
                      >
                        <div className="mb-1 font-mono text-xs font-bold text-blue-600 dark:text-blue-400">
                          STEP 0{i + 1}
                        </div>
                        <p className="text-sm text-slate-700 dark:text-slate-200">{step}</p>
                      </div>
                    ))}
                  </div>
                  <div className="rounded-xl border border-amber-200 bg-amber-50/90 px-4 py-3 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
                    <strong>没有它 / 用错了会怎样？</strong> {activeCard.withoutItPain}
                  </div>
                </div>

                {/* ③ 30 秒主动回忆小测 */}
                <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/60">
                  <div className="text-sm font-bold text-slate-900 dark:text-white">
                    ③ 30 秒主动回忆小测（检验真懂）
                  </div>
                  <p className="text-[15px] font-medium text-slate-800 dark:text-slate-100">
                    {activeCard.miniQuiz.question}
                  </p>
                  <div className="space-y-2">
                    {activeCard.miniQuiz.options.map((opt, idx) => {
                      const picked = selectedQuiz === idx;
                      const isRight = idx === activeCard.miniQuiz.answerIndex;
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setSelectedQuiz(idx)}
                          className={`flex w-full items-center justify-between rounded-xl border px-4 py-3 text-left text-sm transition ${
                            selectedQuiz === null
                              ? 'border-slate-200 bg-slate-50 text-slate-800 hover:border-blue-400 hover:bg-blue-50/40 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-100'
                              : isRight
                              ? 'border-emerald-400 bg-emerald-50 font-semibold text-emerald-900 dark:border-emerald-500/50 dark:bg-emerald-500/20 dark:text-emerald-200'
                              : picked
                              ? 'border-rose-400 bg-rose-50 text-rose-900 dark:border-rose-500/50 dark:bg-rose-500/20 dark:text-rose-200'
                              : 'border-slate-200 bg-slate-50/40 text-slate-400 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-500'
                          }`}
                        >
                          <span>{opt}</span>
                          {selectedQuiz !== null && isRight && (
                            <CheckCircle2 className="h-4.5 w-4.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                          )}
                          {selectedQuiz !== null && picked && !isRight && (
                            <XCircle className="h-4.5 w-4.5 shrink-0 text-rose-600 dark:text-rose-400" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                  {selectedQuiz !== null && (
                    <div className="rounded-xl bg-slate-100 p-3.5 text-sm text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                      <strong className="text-slate-900 dark:text-white">解析：</strong>
                      {activeCard.miniQuiz.explanation}
                    </div>
                  )}
                </div>

                {/* ④ 同屏可展开的大厂深挖原题 */}
                <div className="rounded-2xl border border-indigo-200 bg-indigo-50/60 dark:border-indigo-500/30 dark:bg-indigo-500/10">
                  <button
                    type="button"
                    onClick={() => setShowAdvancedBlock((v) => !v)}
                    className="flex w-full items-center justify-between p-4 text-left"
                  >
                    <div className="flex items-start gap-2.5">
                      <Zap className="mt-0.5 h-4.5 w-4.5 shrink-0 text-indigo-600 dark:text-indigo-300" />
                      <div>
                        <div className="text-sm font-bold text-indigo-900 dark:text-indigo-200">
                          ④ 大厂深挖追问原题与硬核得分要点（想冲中大厂必看）
                        </div>
                        <div className="mt-1 text-sm text-slate-700 dark:text-slate-300">
                          原题：{activeCard.advancedProbe.question}
                        </div>
                      </div>
                    </div>
                    {showAdvancedBlock ? (
                      <ChevronUp className="h-5 w-5 shrink-0 text-indigo-600 dark:text-indigo-300" />
                    ) : (
                      <ChevronDown className="h-5 w-5 shrink-0 text-indigo-600 dark:text-indigo-300" />
                    )}
                  </button>

                  {showAdvancedBlock && (
                    <div className="space-y-2.5 border-t border-indigo-200 px-4 pt-3.5 pb-4 dark:border-indigo-500/20">
                      <div className="text-sm font-bold text-emerald-800 dark:text-emerald-300">
                        面试官期待的硬核得分要点：
                      </div>
                      <ul className="space-y-2 text-sm text-slate-800 dark:text-slate-200">
                        {activeCard.advancedProbe.keyPoints.map((pt, i) => (
                          <li key={i} className="flex items-start gap-2.5">
                            <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-indigo-600 font-mono text-xs font-bold text-white">
                              {i + 1}
                            </span>
                            <span>{pt}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                {/* ⑤ 费曼复述 + 1/3/7 天打卡 */}
                <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-slate-900/60">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-sm font-bold text-slate-900 dark:text-white">
                      ⑤ 费曼复述打卡（用自己的话写 1 句，防上场大脑空白）
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowPlainHint((v) => !v)}
                      className="flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline dark:text-blue-400"
                    >
                      {showPlainHint ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      {showPlainHint ? '收起参考话术' : '看面试 1 句大白话'}
                    </button>
                  </div>
                  <p className="text-sm text-slate-600 dark:text-slate-400">{activeCard.feynmanPrompt}</p>
                  <textarea
                    rows={2}
                    value={feynmanDraft}
                    onChange={(e) => setFeynmanDraft(e.target.value)}
                    placeholder="试着用最自然的话写出你的理解（会自动保存在本地）..."
                    className="minimal-input w-full rounded-xl p-3 text-sm"
                  />

                  {showPlainHint && (
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 p-3.5 text-sm text-slate-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-slate-100">
                      <div className="mb-1 flex items-center gap-1.5 font-bold text-emerald-800 dark:text-emerald-300">
                        <Sparkles className="h-4 w-4" />
                        面试现场可直接脱口而出的 1 句大白话：
                      </div>
                      {activeCard.plainOneLiner}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <button
                      type="button"
                      onClick={handleCheckIn}
                      className="minimal-btn-primary flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-sm font-semibold"
                    >
                      <CheckCircle2 className="h-4.5 w-4.5" />
                      {justCheckedIn ? '已打卡！已加入 1/3/7 天遗忘曲线复习' : '掌握了 · 打卡并加入 1/3/7 天复习'}
                    </button>
                    <div className="flex items-center gap-4">
                      {justCheckedIn && (
                        <button
                          type="button"
                          onClick={goNextCard}
                          className="text-sm font-bold text-emerald-700 hover:underline dark:text-emerald-300"
                        >
                          趁热学下一张 →
                        </button>
                      )}
                      <Link
                        href="/defense"
                        className="text-xs font-semibold text-slate-500 hover:text-slate-900 hover:underline dark:text-slate-400 dark:hover:text-white"
                      >
                        去防穿帮账本 →
                      </Link>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ============================ TAB 2：力扣 / 牛客可勾选刷题打卡 ============================ */}
      {mainTab === 'algo' && (
        <div className="space-y-5">
          {/* 顶部刷题策略 + 外部权威题单直达 */}
          <div className="minimal-card space-y-4 rounded-2xl p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-full bg-blue-100 px-3 py-1 text-xs font-bold text-blue-800 dark:bg-blue-500/20 dark:text-blue-200">
                    <Target className="h-3.5 w-3.5" />
                    {algoPlan.headline}
                  </span>
                  {resolvedProfile && (
                    <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-800 dark:bg-amber-500/20 dark:text-amber-200">
                      {resolvedProfile.codingFormat === 'acm'
                        ? '笔试侧重：牛客 ACM 标准输入输出'
                        : '手撕侧重：力扣核心代码模式'}
                    </span>
                  )}
                </div>
                <p className="mt-2 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                  {intel?.algoStrategy || algoPlan.subtitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBattlePanelOpen(true)}
                className="minimal-btn-secondary shrink-0 rounded-xl px-3.5 py-2 text-xs font-semibold"
              >
                {activeTarget ? '更换目标公司' : '设定目标公司按司重排'}
              </button>
            </div>

            {/* 刷题进度条 */}
            <div className="flex flex-wrap items-center gap-4 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-900/60">
              <span className="text-sm font-bold text-slate-900 dark:text-white">
                当前清单刷通进度：
                <span className="ml-1 font-mono text-emerald-700 dark:text-emerald-400">
                  {algoSolvedCount} / {algoPlan.problems.length}
                </span>
              </span>
              <div className="h-2.5 min-w-[160px] flex-1 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                <div
                  className="h-full rounded-full bg-emerald-500 transition-all"
                  style={{
                    width: `${
                      algoPlan.problems.length > 0
                        ? Math.round((algoSolvedCount / algoPlan.problems.length) * 100)
                        : 0
                    }%`,
                  }}
                />
              </div>
              <span className="font-mono text-xs font-bold text-slate-600 dark:text-slate-400">
                {algoPlan.problems.length > 0
                  ? Math.round((algoSolvedCount / algoPlan.problems.length) * 100)
                  : 0}
                %
              </span>
            </div>

            {/* 权威外部刷题单直达 */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                外部高命中率题单直达：
              </span>
              {algoExternalLinks.map((lk, i) => (
                <a
                  key={i}
                  href={lk.url}
                  target="_blank"
                  rel="noreferrer"
                  title={lk.reason}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 shadow-xs transition hover:border-blue-400 hover:text-blue-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-blue-400 dark:hover:text-blue-300"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  {lk.title}
                </a>
              ))}
            </div>
          </div>

          {/* 刷题筛选栏 */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all', label: `全部 (${algoPlan.problems.length})` },
                  { id: 'todo', label: `未刷 (${algoPlan.problems.length - algoSolvedCount})` },
                  { id: 'done', label: `已刷通 (${algoSolvedCount})` },
                ] as const
              ).map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setAlgoFilterStatus(st.id)}
                  className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                    algoFilterStatus === st.id
                      ? 'bg-slate-900 text-white shadow-sm dark:bg-white dark:text-slate-900'
                      : 'border border-slate-200 bg-white text-slate-600 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
                  }`}
                >
                  {st.label}
                </button>
              ))}

              <div className="mx-1 hidden h-5 w-px bg-slate-200 sm:block dark:bg-slate-800" />

              {(['all', '简单', '中等', '困难'] as const).map((diff) => (
                <button
                  key={diff}
                  type="button"
                  onClick={() => setAlgoFilterDiff(diff)}
                  className={`rounded-xl px-3 py-2 text-xs font-semibold transition ${
                    algoFilterDiff === diff
                      ? 'bg-[#0F3D2E] text-[#E8F7B4] dark:bg-[#1F7A5C] dark:text-white'
                      : 'border border-[#E5E3DA] bg-white text-[#3D5248] hover:border-[#0F3D2E]/40 dark:border-[#20362F] dark:bg-[#121E1A] dark:text-[#C5D4CD]'
                  }`}
                >
                  {diff === 'all' ? '全部难度' : diff}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-72">
              <Search className="pointer-events-none absolute top-2.5 left-3.5 h-4 w-4 text-slate-400" />
              <input
                value={algoSearch}
                onChange={(e) => setAlgoSearch(e.target.value)}
                placeholder="搜题名 / 题型（如 LRU、链表）"
                className="minimal-input w-full rounded-xl py-2 pr-3 pl-9 text-sm"
              />
            </div>
          </div>

          {/* 题目打卡卡片列表 */}
          {filteredAlgoProblems.length === 0 ? (
            <div className="minimal-card rounded-2xl p-10 text-center text-sm text-slate-500">
              当前筛选条件下没有题目，换个筛选试试或取消搜索词。
            </div>
          ) : (
            <div className="space-y-3">
              {filteredAlgoProblems.map((p, idx) => {
                const prog = algoProgress[p.id];
                const solved = Boolean(prog?.solved);
                return (
                  <div
                    key={p.id}
                    className={`minimal-card rounded-2xl p-4 transition sm:p-5 ${
                      solved
                        ? 'border-emerald-200 bg-emerald-50/40 dark:border-emerald-500/30 dark:bg-emerald-500/5'
                        : ''
                    }`}
                  >
                    <div className="flex items-start gap-3.5">
                      {/* 勾选打卡框 */}
                      <button
                        type="button"
                        onClick={() => toggleAlgoSolved(p.id)}
                        aria-label={solved ? '取消已完成' : '标记已刷通'}
                        className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border-2 transition ${
                          solved
                            ? 'border-emerald-600 bg-emerald-600 text-white'
                            : 'border-slate-300 bg-white hover:border-blue-500 dark:border-slate-600 dark:bg-slate-900'
                        }`}
                      >
                        {solved && <Check className="h-4 w-4 stroke-[3]" />}
                      </button>

                      <div className="min-w-0 flex-1 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-bold text-slate-400">
                              #{String(idx + 1).padStart(2, '0')}
                            </span>
                            <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs font-bold text-slate-800 dark:bg-slate-800 dark:text-slate-200">
                              {p.code}
                            </span>
                            <a
                              href={p.url}
                              target="_blank"
                              rel="noreferrer"
                              className={`text-base font-bold hover:text-blue-600 hover:underline dark:hover:text-blue-400 ${
                                solved
                                  ? 'text-slate-500 line-through dark:text-slate-400'
                                  : 'text-slate-900 dark:text-white'
                              }`}
                            >
                              {p.title}
                            </a>
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                                p.difficulty === '简单'
                                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300'
                                  : p.difficulty === '中等'
                                  ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
                                  : 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-300'
                              }`}
                            >
                              {p.difficulty}
                            </span>
                            <span className="rounded-md border border-slate-200 px-2 py-0.5 text-xs text-slate-600 dark:border-slate-700 dark:text-slate-400">
                              {p.category}
                            </span>
                          </div>

                          <a
                            href={p.url}
                            target="_blank"
                            rel="noreferrer"
                            className="minimal-btn-primary inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold"
                          >
                            去{p.platform}做题
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        </div>

                        <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                          <strong className="text-slate-900 dark:text-white">为什么该司爱考：</strong>
                          {p.whyAsk}
                        </p>

                        <div className="rounded-xl bg-slate-50 px-3.5 py-2 text-xs text-slate-700 dark:bg-slate-900/70 dark:text-slate-300">
                          <strong className="text-blue-700 dark:text-blue-300">核心套路：</strong>
                          {p.keyPattern}
                        </div>

                        <input
                          value={prog?.note || ''}
                          onChange={(e) => saveAlgoNote(p.id, e.target.value)}
                          placeholder="刷完顺手记 1 句自己的易错边界或心得（自动保存在本地）..."
                          className="minimal-input w-full rounded-xl px-3 py-2 text-xs"
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function LearnPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[55vh] flex-col items-center justify-center gap-3 text-slate-500">
          <Loader2 className="h-7 w-7 animate-spin text-blue-600" />
          <p className="text-sm">正在加载备考清单...</p>
        </div>
      }
    >
      <LearnChecklistContent />
    </Suspense>
  );
}
