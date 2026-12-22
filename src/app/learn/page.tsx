'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  Lightbulb,
  Search,
  Sparkles,
  Sprout,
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

export default function LearnPage() {
  const { userMode, setUserMode, learnProgress, markCardMastered } = useWorkspace();

  const [category, setCategory] = useState<KnowledgeCategory | 'all'>('all');
  const [onlyDue, setOnlyDue] = useState(false);
  const [search, setSearch] = useState('');
  const [activeId, setActiveId] = useState<string>(KNOWLEDGE_CARDS[0].id);

  // 单张卡片交互状态
  const [selectedQuiz, setSelectedQuiz] = useState<number | null>(null);
  const [feynmanDraft, setFeynmanDraft] = useState('');
  const [showPlainHint, setShowPlainHint] = useState(false);
  const [showAdvancedAnswer, setShowAdvancedAnswer] = useState(false);
  const [justCheckedIn, setJustCheckedIn] = useState(false);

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
    return KNOWLEDGE_CARDS.filter((c) => {
      if (category !== 'all' && c.category !== category) return false;
      if (onlyDue && !isDueForReview(c.id)) return false;
      if (q) {
        const hay = `${c.term} ${c.aliases.join(' ')} ${c.categoryLabel}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [category, onlyDue, search, learnProgress]);

  const activeCard: KnowledgeCard =
    filteredCards.find((c) => c.id === activeId) || filteredCards[0] || KNOWLEDGE_CARDS[0];

  const activeRecord = learnProgress[activeCard.id];

  const selectCard = (card: KnowledgeCard) => {
    setActiveId(card.id);
    setSelectedQuiz(null);
    setFeynmanDraft(learnProgress[card.id]?.feynmanNote || '');
    setShowPlainHint(false);
    setShowAdvancedAnswer(false);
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

  return (
    <div className="space-y-5">
      {/* 顶部概览与模式切换 */}
      <div className="minimal-card flex flex-wrap items-center justify-between gap-4 rounded-2xl p-5">
        <div>
          <div className="flex items-center gap-2">
            <BookOpen className="h-4.5 w-4.5 text-emerald-400" />
            <h1 className="text-lg font-bold text-white">
              {userMode === 'beginner'
                ? '小白大白话扫盲营（10 秒类比 + 30 秒小测 + 1/3/7 天抗遗忘）'
                : '408 与 Agent 高频深挖八股（大厂追问直击）'}
            </h1>
          </div>
          <p className="mt-1 text-xs text-zinc-400">
            {userMode === 'beginner'
              ? '拒绝硬背教科书！每张卡按「生活类比 → 3 步流程 → 30 秒小测 → 自己复述 1 句话」学完，才算真正进脑子。'
              : '直奔大厂技术一面高频深挖原题，先在脑中组织 30 秒再展开硬核得分要点，配合遗忘曲线间隔复刷。'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 px-3.5 py-2 text-xs">
            <span className="text-zinc-400">已掌握：</span>
            <strong className="font-mono text-emerald-300">
              {stats.mastered} / {stats.total}
            </strong>
          </div>
          <button
            type="button"
            onClick={() => setOnlyDue((v) => !v)}
            className={`flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition ${
              onlyDue
                ? 'border-amber-500/60 bg-amber-500/15 text-amber-200'
                : 'border-zinc-800 bg-zinc-950/70 text-zinc-300 hover:border-zinc-700'
            }`}
          >
            <Clock className="h-3.5 w-3.5 text-amber-400" />
            今日待复习 ({stats.due})
          </button>
          <button
            type="button"
            onClick={() => setUserMode(userMode === 'beginner' ? 'advanced' : 'beginner')}
            className="minimal-btn-secondary flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium"
          >
            {userMode === 'beginner' ? (
              <>
                <Zap className="h-3.5 w-3.5 text-indigo-400" />
                切到进阶八股拷打
              </>
            ) : (
              <>
                <Sprout className="h-3.5 w-3.5 text-emerald-400" />
                切回小白生活类比
              </>
            )}
          </button>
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
                setOnlyDue(false);
              }}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                category === cat.id && !onlyDue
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
            placeholder="搜名词（如 Cookie、RAG、Redis...）"
            className="minimal-input w-full rounded-xl py-1.5 pr-3 pl-8 text-xs"
          />
        </div>
      </div>

      {/* 主体：左卡列表 + 右沉浸式单卡学习台 */}
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
        {/* 左侧词条目录（4/12） */}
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
                    <div className="truncate text-xs font-semibold">{card.term}</div>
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
                        level >= 3
                          ? 'bg-emerald-400'
                          : level >= 1
                          ? 'bg-sky-400'
                          : 'bg-zinc-700'
                      }`}
                      title={level >= 3 ? '已精通（7天复习）' : level >= 1 ? `已学 ${level} 遍` : '未学习'}
                    />
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* 右侧单卡学习工作台（8/12） */}
        <div className="minimal-card rounded-2xl p-6 space-y-5 lg:col-span-8">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-zinc-800/80 pb-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-md bg-zinc-800 px-2 py-0.5 text-[11px] text-zinc-300">
                  {activeCard.categoryLabel}
                </span>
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

          {userMode === 'beginner' ? (
            /* 🌱 小白 4 步认知科学学习流 */
            <div className="space-y-4 text-xs leading-relaxed">
              {/* 第 1 步：具身生活类比 */}
              <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/[0.06] p-4">
                <div className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold text-emerald-300">
                  <Lightbulb className="h-4 w-4" />
                  第 1 步 · 10 秒听懂（生活大白话类比）
                </div>
                <p className="text-[13px] leading-relaxed text-zinc-100">
                  {activeCard.beginnerAnalogy}
                </p>
              </div>

              {/* 第 2 步：3 步因果简图 + 没它会怎样 */}
              <div className="rounded-2xl border border-zinc-800 bg-zinc-950/70 p-4 space-y-3">
                <div className="text-sm font-semibold text-white">第 2 步 · 3 步看懂它怎么运转</div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {activeCard.threeStepFlow.map((step, i) => (
                    <div
                      key={i}
                      className="rounded-xl border border-zinc-800/90 bg-zinc-900/60 p-3"
                    >
                      <div className="mb-1 font-mono text-[11px] font-bold text-emerald-400">
                        STEP 0{i + 1}
                      </div>
                      <p className="text-zinc-200">{step}</p>
                    </div>
                  ))}
                </div>
                <div className="rounded-xl border border-amber-500/25 bg-amber-500/[0.06] px-3.5 py-2.5 text-amber-200">
                  <strong>如果不用它，程序会出什么糗？</strong> {activeCard.withoutItPain}
                </div>
              </div>

              {/* 第 3 步：30 秒主动回忆小测 */}
              <div className="rounded-2xl border border-zinc-800 bg-zinc-950/70 p-4 space-y-3">
                <div className="text-sm font-semibold text-white">
                  第 3 步 · 30 秒主动回忆小测（点对才算真懂）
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

              {/* 第 4 步：费曼复述 + 1/3/7 天打卡 */}
              <div className="rounded-2xl border border-zinc-800 bg-zinc-950/70 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="text-sm font-semibold text-white">
                    第 4 步 · 费曼复述（用自己的话写 1 句，防一上场就忘）
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowPlainHint((v) => !v)}
                    className="flex items-center gap-1 text-[11px] text-zinc-400 hover:text-zinc-200"
                  >
                    {showPlainHint ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    {showPlainHint ? '收起参考话术' : '偷看面试 1 句大白话'}
                  </button>
                </div>
                <p className="text-zinc-400">{activeCard.feynmanPrompt}</p>
                <textarea
                  rows={2}
                  value={feynmanDraft}
                  onChange={(e) => setFeynmanDraft(e.target.value)}
                  placeholder="试着不看上面，用最白话的 1 句话写给完全不懂技术的朋友听..."
                  className="minimal-input w-full rounded-xl p-3 text-xs"
                />

                {showPlainHint && (
                  <div className="rounded-xl border border-indigo-500/25 bg-indigo-500/[0.06] p-3 text-indigo-100">
                    <div className="mb-1 flex items-center gap-1 font-semibold text-indigo-300">
                      <Sparkles className="h-3.5 w-3.5" />
                      面试现场可以直接脱口而出的 1 句大白话：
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
                    {justCheckedIn ? '已打卡！已加入 1/3/7 天遗忘曲线复习' : '我听懂了 · 打卡并加入 1/3/7 天复习'}
                  </button>
                  {justCheckedIn && (
                    <button
                      type="button"
                      onClick={goNextCard}
                      className="flex items-center gap-1 text-xs font-semibold text-emerald-300 hover:underline"
                    >
                      趁热打铁学下一张 →
                    </button>
                  )}
                </div>
              </div>
            </div>
          ) : (
            /* ⚡ 进阶冲刺版：大厂高频深挖追问 */
            <div className="space-y-4 text-xs leading-relaxed">
              <div className="rounded-2xl border border-indigo-500/35 bg-indigo-500/[0.08] p-5 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-indigo-300">
                  <Zap className="h-4 w-4" />
                  大厂技术一面真实深挖原题
                </div>
                <p className="text-base font-semibold leading-relaxed text-white">
                  {activeCard.advancedProbe.question}
                </p>
                <p className="text-[11px] text-zinc-400">
                  建议先开口在脑中组织 30 秒完整回答（背景 → 机制 → 权衡/边界），再点击下方核对得分要点。
                </p>
              </div>

              <button
                type="button"
                onClick={() => setShowAdvancedAnswer((v) => !v)}
                className="minimal-btn-secondary flex w-full items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-semibold"
              >
                {showAdvancedAnswer ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                {showAdvancedAnswer ? '收起得分要点' : '展开大厂面试官期待的硬核得分要点'}
              </button>

              {showAdvancedAnswer && (
                <div className="space-y-3">
                  <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/[0.05] p-4 space-y-2">
                    <div className="font-semibold text-emerald-300">硬核得分要点（答出这几层基本稳过）：</div>
                    <ul className="space-y-2 text-[13px] text-zinc-200">
                      {activeCard.advancedProbe.keyPoints.map((pt, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 font-mono text-[10px] text-emerald-300">
                            {i + 1}
                          </span>
                          <span>{pt}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-3.5 text-zinc-300">
                    <strong className="text-zinc-100">开场 1 句话精准破题：</strong>
                    {activeCard.plainOneLiner}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                <button
                  type="button"
                  onClick={handleCheckIn}
                  className="minimal-btn-primary flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {justCheckedIn ? '已记录稳过（加入间隔复习）' : '这题能答稳 · 标记并加入间隔复习'}
                </button>
                <Link
                  href="/defense"
                  className="text-xs text-zinc-400 hover:text-zinc-200 hover:underline"
                >
                  回到防穿帮账本练我的简历项目 →
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
