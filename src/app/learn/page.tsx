'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  Eye,
  EyeOff,
  Flame,
  Lightbulb,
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
import { useWorkspace } from '@/components/WorkspaceProvider';
import { loadLearnUiState, saveLearnUiState } from '@/lib/client-settings';

export default function LearnPage() {
  const { learnProgress, markCardMastered, activeTarget, setBattlePanelOpen } = useWorkspace();

  const [category, setCategory] = useState<KnowledgeCategory | 'all'>('all');
  const [onlyDue, setOnlyDue] = useState(false);
  const [onlyTargetMatch, setOnlyTargetMatch] = useState(false);
  const [search, setSearch] = useState('');
  const [activeId, setActiveId] = useState<string>(KNOWLEDGE_CARDS[0].id);

  // 单张卡片交互状态（合并小白大白话 + 进阶深挖于同一张卡，各取所需）
  const [selectedQuiz, setSelectedQuiz] = useState<number | null>(null);
  const [feynmanDraft, setFeynmanDraft] = useState('');
  const [showPlainHint, setShowPlainHint] = useState(false);
  const [showAdvancedBlock, setShowAdvancedBlock] = useState(false);
  const [justCheckedIn, setJustCheckedIn] = useState(false);

  // 恢复上次学习位置（切走再回来绝不丢进度）
  useEffect(() => {
    const saved = loadLearnUiState();
    if (saved.category) setCategory(saved.category as KnowledgeCategory | 'all');
    if (saved.activeCardId && KNOWLEDGE_CARDS.some((c) => c.id === saved.activeCardId)) {
      setActiveId(saved.activeCardId);
      setFeynmanDraft(learnProgress[saved.activeCardId]?.feynmanNote || '');
    }
  }, []);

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

  const stats = useMemo(() => {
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

    // 若设定了备战目标，自动把本岗必考卡片置顶！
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

  const intel = activeTarget?.intel || null;

  return (
    <div className="space-y-5">
      {/* 动态目标专属八股与高质量外部面经/八股站直达卡 */}
      {intel ? (
        <div className="minimal-card rounded-2xl border-indigo-500/30 bg-indigo-500/[0.05] p-5 space-y-3.5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-indigo-500/20 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-200">
                  <Target className="h-3 w-3" />
                  已按「{intel.canonicalCompany} · {intel.role}」动态定制八股路线
                </span>
                <span className="text-[11px] text-emerald-300">
                  下方站内 {targetMatchedIds.size} 张核心词卡已自动置顶标红「🔥 本岗高频」
                </span>
              </div>
              <p className="mt-1.5 text-xs text-zinc-300">
                不用自己大海捞针背全套八股——先过下面针对该司整理的高频主题，深度系统复习直接点外链去小林 coding / JavaGuide / 牛客最新面经！
              </p>
            </div>
            <button
              type="button"
              onClick={() => setBattlePanelOpen(true)}
              className="minimal-btn-secondary shrink-0 rounded-xl px-3 py-1.5 text-xs"
            >
              查看完整备战报告
            </button>
          </div>

          {/* 动态生成的公司岗位必考八股主题 */}
          <div className="grid grid-cols-1 gap-2 md:grid-cols-3">
            {intel.baguTopics.slice(0, 6).map((item, i) => (
              <div key={i} className="rounded-xl border border-zinc-800/90 bg-zinc-950/75 p-3 text-xs">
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
                <p className="mt-1 text-[11px] leading-relaxed text-zinc-400">{item.why}</p>
              </div>
            ))}
          </div>

          {/* 精准外部八股与面经站直达链接 */}
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <span className="text-[11px] font-medium text-zinc-400">外部精准面经与八股直达：</span>
            {intel.baguLinks.map((lk, i) => (
              <a
                key={i}
                href={lk.url}
                target="_blank"
                rel="noreferrer"
                title={lk.reason}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900/90 px-3 py-1.5 text-[11.5px] font-medium text-zinc-200 transition hover:border-emerald-500/50 hover:text-emerald-300"
              >
                <ExternalLink className="h-3 w-3" />
                {lk.title}
              </a>
            ))}
          </div>
        </div>
      ) : (
        <div className="minimal-card flex flex-wrap items-center justify-between gap-3 rounded-2xl border-dashed border-zinc-700 p-4 text-xs">
          <div className="text-zinc-300">
            <strong className="text-white">想按具体公司（如字节 / 小米 / 华为 / 初创团队）智能筛出必考八股与牛客面经链接？</strong>
            <span className="ml-1 text-zinc-400">设定目标公司与 JD 后，本页会自动置顶本岗必考词卡并生成精准外链。</span>
          </div>
          <button
            type="button"
            onClick={() => setBattlePanelOpen(true)}
            className="minimal-btn-primary shrink-0 rounded-xl px-3.5 py-1.5 text-xs font-semibold"
          >
            设定目标公司与 JD
          </button>
        </div>
      )}

      {/* 顶部概览 */}
      <div className="minimal-card flex flex-wrap items-center justify-between gap-4 rounded-2xl p-5">
        <div>
          <div className="flex items-center gap-2">
            <BookOpen className="h-4.5 w-4.5 text-emerald-400" />
            <h1 className="text-lg font-bold text-white">核心扫盲与 408 / Agent / 客户端八股</h1>
          </div>
          <p className="mt-1 text-xs text-zinc-400">
            零基础先看 10 秒生活类比 + 30 秒小测彻底听懂，有基础同学直接点开卡片底部「🔥 大厂深挖原题」自检，全站自动按 1/3/7 天遗忘曲线提醒复习。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 px-3.5 py-2 text-xs">
            <span className="text-zinc-400">站内精编词卡已掌握：</span>
            <strong className="font-mono text-emerald-300">
              {stats.mastered} / {stats.total}
            </strong>
          </div>
          <button
            type="button"
            onClick={() => {
              setOnlyDue((v) => !v);
              setOnlyTargetMatch(false);
            }}
            className={`flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition ${
              onlyDue
                ? 'border-amber-500/60 bg-amber-500/15 text-amber-200'
                : 'border-zinc-800 bg-zinc-950/70 text-zinc-300 hover:border-zinc-700'
            }`}
          >
            <Clock className="h-3.5 w-3.5 text-amber-400" />
            今日待复习 ({stats.due})
          </button>
          {targetMatchedIds.size > 0 && (
            <button
              type="button"
              onClick={() => {
                setOnlyTargetMatch((v) => !v);
                setOnlyDue(false);
              }}
              className={`flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition ${
                onlyTargetMatch
                  ? 'border-rose-500/60 bg-rose-500/15 text-rose-200'
                  : 'border-zinc-800 bg-zinc-950/70 text-zinc-300 hover:border-zinc-700'
              }`}
            >
              <Flame className="h-3.5 w-3.5 text-rose-400" />
              只看本岗高频 ({targetMatchedIds.size})
            </button>
          )}
        </div>
      </div>

      {/* 分类筛选与搜索 */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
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
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                category === cat.id && !onlyDue && !onlyTargetMatch
                  ? 'bg-zinc-100 text-zinc-950'
                  : 'border border-zinc-800 bg-zinc-900/60 text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5 text-zinc-500" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="搜名词（如 Handler、RAG、Redis...）"
            className="minimal-input w-full rounded-xl py-1.5 pr-3 pl-8 text-xs"
          />
        </div>
      </div>

      {/* 主体：左卡列表 + 右融合单卡学习台 */}
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
        <div className="minimal-card max-h-[72vh] space-y-1.5 overflow-y-auto rounded-2xl p-3 lg:col-span-4">
          {filteredCards.length === 0 ? (
            <div className="py-10 text-center text-xs text-zinc-500">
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
                  className={`flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left transition ${
                    isSelected
                      ? 'border-emerald-500/50 bg-emerald-500/10 text-white'
                      : 'border-transparent bg-zinc-900/40 text-zinc-300 hover:border-zinc-800 hover:bg-zinc-900/80'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      {isHit && (
                        <span className="shrink-0 rounded bg-rose-500/20 px-1 py-0.5 text-[9.5px] font-semibold text-rose-300">
                          本岗高频
                        </span>
                      )}
                      <span className="truncate text-xs font-semibold">{card.term}</span>
                    </div>
                    <div className="mt-0.5 text-[10.5px] text-zinc-500">{card.categoryLabel}</div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {due && (
                      <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] text-amber-300">
                        待复习
                      </span>
                    )}
                    <span
                      className={`h-2.5 w-2.5 rounded-full ${
                        level >= 3 ? 'bg-emerald-400' : level >= 1 ? 'bg-sky-400' : 'bg-zinc-700'
                      }`}
                      title={level >= 3 ? '已精通（7天复习）' : level >= 1 ? `已学 ${level} 遍` : '未学习'}
                    />
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* 右侧融合学习工作台（同时提供小白大白话扫盲 + 一键展开大厂深挖原题） */}
        <div className="minimal-card rounded-2xl p-6 space-y-5 lg:col-span-8">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-zinc-800/80 pb-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-md bg-zinc-800 px-2 py-0.5 text-[11px] text-zinc-300">
                  {activeCard.categoryLabel}
                </span>
                {isActiveTargetHit && (
                  <span className="rounded-md bg-rose-500/20 px-2 py-0.5 text-[11px] font-semibold text-rose-300">
                    🔥 当前目标岗位高频考点
                  </span>
                )}
                {activeRecord && activeRecord.level > 0 && (
                  <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 text-[11px] text-emerald-300">
                    熟练度 Lv.{activeRecord.level} · 下次复习 {activeRecord.nextReviewAt.slice(5, 10)}
                  </span>
                )}
              </div>
              <h2 className="mt-2 text-xl font-bold text-white">{activeCard.term}</h2>
              <div className="mt-1 flex flex-wrap gap-1.5">
                {activeCard.aliases.map((al) => (
                  <span
                    key={al}
                    className="rounded border border-zinc-800 bg-zinc-950 px-1.5 py-0.5 text-[10.5px] text-zinc-400"
                  >
                    {al}
                  </span>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={goNextCard}
              className="minimal-btn-secondary flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs"
            >
              下一张卡
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="space-y-4 text-xs leading-relaxed">
            {/* ① 10 秒生活类比 */}
            <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/[0.06] p-4">
              <div className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold text-emerald-300">
                <Lightbulb className="h-4 w-4" />
                ① 10 秒大白话听懂（生活类比）
              </div>
              <p className="text-[13px] leading-relaxed text-zinc-100">
                {activeCard.beginnerAnalogy}
              </p>
            </div>

            {/* ② 3 步因果流转 + 没它会怎样 */}
            <div className="rounded-2xl border border-zinc-800 bg-zinc-950/70 p-4 space-y-3">
              <div className="text-sm font-semibold text-white">② 3 步看懂底层怎么运转</div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {activeCard.threeStepFlow.map((step, i) => (
                  <div key={i} className="rounded-xl border border-zinc-800/90 bg-zinc-900/60 p-3">
                    <div className="mb-1 font-mono text-[11px] font-bold text-emerald-400">
                      STEP 0{i + 1}
                    </div>
                    <p className="text-zinc-200">{step}</p>
                  </div>
                ))}
              </div>
              <div className="rounded-xl border border-amber-500/25 bg-amber-500/[0.06] px-3.5 py-2.5 text-amber-200">
                <strong>没有它 / 用错了会怎样？</strong> {activeCard.withoutItPain}
              </div>
            </div>

            {/* ③ 30 秒主动回忆小测 */}
            <div className="rounded-2xl border border-zinc-800 bg-zinc-950/70 p-4 space-y-3">
              <div className="text-sm font-semibold text-white">
                ③ 30 秒主动回忆小测（检验真懂）
              </div>
              <p className="text-[13px] text-zinc-200">{activeCard.miniQuiz.question}</p>
              <div className="space-y-2">
                {activeCard.miniQuiz.options.map((opt, idx) => {
                  const picked = selectedQuiz === idx;
                  const isRight = idx === activeCard.miniQuiz.answerIndex;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setSelectedQuiz(idx)}
                      className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition ${
                        selectedQuiz === null
                          ? 'border-zinc-800 bg-zinc-900/70 text-zinc-200 hover:border-zinc-600'
                          : isRight
                          ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-200'
                          : picked
                          ? 'border-rose-500/50 bg-rose-500/15 text-rose-200'
                          : 'border-zinc-800/50 bg-zinc-900/30 text-zinc-500'
                      }`}
                    >
                      <span>{opt}</span>
                      {selectedQuiz !== null && isRight && (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                      )}
                      {selectedQuiz !== null && picked && !isRight && (
                        <XCircle className="h-4 w-4 shrink-0 text-rose-400" />
                      )}
                    </button>
                  );
                })}
              </div>
              {selectedQuiz !== null && (
                <div className="rounded-xl bg-zinc-900 p-3 text-zinc-300">
                  <strong className="text-white">解析：</strong>
                  {activeCard.miniQuiz.explanation}
                </div>
              )}
            </div>

            {/* ④ 同屏可展开的大厂深挖原题（给想冲大厂 / 有实习经验的同学直接拔高） */}
            <div className="rounded-2xl border border-indigo-500/30 bg-indigo-500/[0.06]">
              <button
                type="button"
                onClick={() => setShowAdvancedBlock((v) => !v)}
                className="flex w-full items-center justify-between p-4 text-left"
              >
                <div className="flex items-center gap-2">
                  <Zap className="h-4 w-4 text-indigo-300" />
                  <div>
                    <div className="text-sm font-semibold text-indigo-200">
                      ④ 大厂深挖追问原题与硬核得分要点（想冲中大厂必看）
                    </div>
                    <div className="mt-0.5 text-xs text-zinc-300">
                      原题：{activeCard.advancedProbe.question}
                    </div>
                  </div>
                </div>
                {showAdvancedBlock ? (
                  <ChevronUp className="h-4 w-4 shrink-0 text-indigo-300" />
                ) : (
                  <ChevronDown className="h-4 w-4 shrink-0 text-indigo-300" />
                )}
              </button>

              {showAdvancedBlock && (
                <div className="border-t border-indigo-500/20 px-4 pt-3 pb-4 space-y-2">
                  <div className="font-semibold text-emerald-300">面试官期待的硬核得分要点：</div>
                  <ul className="space-y-1.5 text-[12.5px] text-zinc-200">
                    {activeCard.advancedProbe.keyPoints.map((pt, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-indigo-500/25 font-mono text-[10px] text-indigo-200">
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
            <div className="rounded-2xl border border-zinc-800 bg-zinc-950/70 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="text-sm font-semibold text-white">
                  ⑤ 费曼复述打卡（用自己的话写 1 句，防上场大脑空白）
                </div>
                <button
                  type="button"
                  onClick={() => setShowPlainHint((v) => !v)}
                  className="flex items-center gap-1 text-[11px] text-zinc-400 hover:text-zinc-200"
                >
                  {showPlainHint ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  {showPlainHint ? '收起参考话术' : '看面试 1 句大白话'}
                </button>
              </div>
              <p className="text-zinc-400">{activeCard.feynmanPrompt}</p>
              <textarea
                rows={2}
                value={feynmanDraft}
                onChange={(e) => setFeynmanDraft(e.target.value)}
                placeholder="试着用最自然的话写出你的理解（会自动保存在本地）..."
                className="minimal-input w-full rounded-xl p-3 text-xs"
              />

              {showPlainHint && (
                <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/[0.06] p-3 text-emerald-100">
                  <div className="mb-1 flex items-center gap-1 font-semibold text-emerald-300">
                    <Sparkles className="h-3.5 w-3.5" />
                    面试现场可直接脱口而出的 1 句大白话：
                  </div>
                  {activeCard.plainOneLiner}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleCheckIn}
                  className="minimal-btn-primary flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {justCheckedIn ? '已打卡！已加入 1/3/7 天遗忘曲线复习' : '掌握了 · 打卡并加入 1/3/7 天复习'}
                </button>
                <div className="flex items-center gap-3">
                  {justCheckedIn && (
                    <button
                      type="button"
                      onClick={goNextCard}
                      className="text-xs font-semibold text-emerald-300 hover:underline"
                    >
                      趁热学下一张 →
                    </button>
                  )}
                  <Link href="/defense" className="text-xs text-zinc-400 hover:text-zinc-200 hover:underline">
                    去防穿帮账本 →
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
