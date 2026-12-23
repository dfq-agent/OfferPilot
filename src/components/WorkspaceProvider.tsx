'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Lightbulb,
  Sparkles,
  X,
  XCircle,
} from 'lucide-react';
import type { KnowledgeCard } from '@/data/knowledge-cards';
import {
  computeNextReviewIso,
  DEFAULT_BYOK,
  getByokHeaders,
  loadActiveTarget,
  loadByokSettings,
  loadLearnProgress,
  saveActiveTarget,
  saveByokSettings,
  saveLearnProgress,
  type ActiveTargetState,
  type ByokSettings,
  type CardMasteryRecord,
  type TargetBattlePlan,
} from '@/lib/client-settings';

export interface RecentInterviewItem {
  id: string;
  title: string;
  targetRole: string;
  stage: 'project_deep_dive' | 'coding' | 'completed';
  roundCount: number;
  maxRounds: number;
  companyName: string;
  companyTierLabel: string;
  interviewStyle: string;
  interviewStyleLabel: string;
  isSingleClaimDrill: boolean;
  overallScore: number | null;
  updatedAt: string;
}

interface WorkspaceContextValue {
  byok: ByokSettings;
  setByok: (next: ByokSettings) => void;
  learnProgress: Record<string, CardMasteryRecord>;
  markCardMastered: (cardId: string, feynmanNote?: string) => void;
  openTermCard: (card: KnowledgeCard) => void;
  activeTarget: ActiveTargetState | null;
  setActiveTarget: (next: ActiveTargetState | null) => void;
  intelLoading: boolean;
  intelError: string;
  generateTargetIntel: (params: {
    company: string;
    role: string;
    jd?: string;
    openPanel?: boolean;
  }) => Promise<TargetBattlePlan | null>;
  battlePanelOpen: boolean;
  setBattlePanelOpen: (open: boolean) => void;
  recentSessions: RecentInterviewItem[];
  refreshRecentSessions: () => Promise<void>;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error('useWorkspace must be used within WorkspaceProvider');
  }
  return ctx;
}

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const [byok, setByokState] = useState<ByokSettings>(DEFAULT_BYOK);
  const [learnProgress, setLearnProgress] = useState<Record<string, CardMasteryRecord>>({});
  const [activeTarget, setActiveTargetState] = useState<ActiveTargetState | null>(null);
  const [intelLoading, setIntelLoading] = useState(false);
  const [intelError, setIntelError] = useState('');
  const [battlePanelOpen, setBattlePanelOpen] = useState(false);
  const [recentSessions, setRecentSessions] = useState<RecentInterviewItem[]>([]);

  // 全局 15 秒术语秒懂弹窗
  const [activeCard, setActiveCard] = useState<KnowledgeCard | null>(null);
  const [selectedQuizIdx, setSelectedQuizIdx] = useState<number | null>(null);

  const refreshRecentSessions = useCallback(async () => {
    try {
      const res = await fetch('/api/interview');
      if (res.ok) {
        const data = await res.json();
        setRecentSessions(Array.isArray(data.sessions) ? data.sessions : []);
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    setByokState(loadByokSettings());
    setLearnProgress(loadLearnProgress());
    setActiveTargetState(loadActiveTarget());
    refreshRecentSessions();
  }, [refreshRecentSessions]);

  const setByok = (next: ByokSettings) => {
    setByokState(next);
    saveByokSettings(next);
  };

  const setActiveTarget = useCallback((next: ActiveTargetState | null) => {
    setActiveTargetState(next);
    saveActiveTarget(next);
  }, []);

  const generateTargetIntel = useCallback(
    async (params: {
      company: string;
      role: string;
      jd?: string;
      openPanel?: boolean;
    }): Promise<TargetBattlePlan | null> => {
      const company = params.company.trim();
      const role = params.role.trim() || '软件开发工程师';
      const jd = (params.jd || '').trim();

      setIntelLoading(true);
      setIntelError('');
      if (params.openPanel) setBattlePanelOpen(true);

      // 先立刻保存文字目标，保证切页绝不丢失
      const optimistic: ActiveTargetState = {
        company,
        role,
        jd,
        intel: activeTarget?.company === company && activeTarget?.role === role ? activeTarget.intel : null,
        updatedAt: new Date().toISOString(),
      };
      setActiveTargetState(optimistic);
      saveActiveTarget(optimistic);

      try {
        const res = await fetch('/api/target/intel', {
          method: 'POST',
          headers: { 'content-type': 'application/json', ...getByokHeaders() },
          body: JSON.stringify({ company, role, jd }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || '生成目标公司备战情报失败');

        const full: ActiveTargetState = {
          company: company || data.plan.canonicalCompany,
          role,
          jd,
          intel: data.plan,
          updatedAt: new Date().toISOString(),
        };
        setActiveTargetState(full);
        saveActiveTarget(full);
        return data.plan as TargetBattlePlan;
      } catch (err) {
        setIntelError(err instanceof Error ? err.message : '情报生成失败，请稍后重试');
        return null;
      } finally {
        setIntelLoading(false);
      }
    },
    [activeTarget]
  );

  const markCardMastered = (cardId: string, feynmanNote = '') => {
    setLearnProgress((prev) => {
      const existing = prev[cardId];
      const nextLevel = Math.min(3, (existing?.level || 0) + 1);
      const updated: Record<string, CardMasteryRecord> = {
        ...prev,
        [cardId]: {
          cardId,
          level: nextLevel,
          lastStudiedAt: new Date().toISOString(),
          nextReviewAt: computeNextReviewIso(nextLevel),
          feynmanNote: feynmanNote || existing?.feynmanNote || '',
        },
      };
      saveLearnProgress(updated);
      return updated;
    });
  };

  const openTermCard = (card: KnowledgeCard) => {
    setActiveCard(card);
    setSelectedQuizIdx(null);
  };

  return (
    <WorkspaceContext.Provider
      value={{
        byok,
        setByok,
        learnProgress,
        markCardMastered,
        openTermCard,
        activeTarget,
        setActiveTarget,
        intelLoading,
        intelError,
        generateTargetIntel,
        battlePanelOpen,
        setBattlePanelOpen,
        recentSessions,
        refreshRecentSessions,
      }}
    >
      {children}

      {/* 全站点词 15 秒生活大白话秒懂弹窗 */}
      {activeCard && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setActiveCard(null)}
        >
          <div
            className="minimal-card max-h-[88vh] w-full max-w-lg overflow-y-auto rounded-2xl p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <span className="rounded bg-zinc-800 px-2 py-0.5 text-[10px] text-zinc-300">
                  {activeCard.categoryLabel} · 15 秒生活大白话秒懂
                </span>
                <h3 className="mt-1.5 text-base font-semibold text-white">{activeCard.term}</h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveCard(null)}
                className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 text-xs leading-relaxed">
              <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/[0.06] p-3.5 text-zinc-200">
                <div className="mb-1 flex items-center gap-1.5 font-semibold text-emerald-300">
                  <Lightbulb className="h-3.5 w-3.5" />
                  ① 10 秒听懂（生活类比）
                </div>
                {activeCard.beginnerAnalogy}
              </div>

              <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-3.5">
                <div className="mb-2 font-semibold text-zinc-200">② 3 步看懂怎么运转</div>
                <div className="space-y-1.5">
                  {activeCard.threeStepFlow.map((step, i) => (
                    <div key={i} className="flex items-start gap-2 text-zinc-300">
                      <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-zinc-800 font-mono text-[10px] text-zinc-200">
                        {i + 1}
                      </span>
                      <span>{step}</span>
                    </div>
                  ))}
                </div>
                <p className="mt-2.5 border-t border-zinc-800/80 pt-2 text-[11px] text-amber-300/90">
                  没有它会怎样：{activeCard.withoutItPain}
                </p>
              </div>

              <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-3.5">
                <div className="mb-2 font-semibold text-zinc-200">③ 30 秒小测（真懂了才算数）</div>
                <p className="mb-2.5 whitespace-pre-wrap text-zinc-300">{activeCard.miniQuiz.question}</p>
                <div className="space-y-1.5">
                  {activeCard.miniQuiz.options.map((opt, idx) => {
                    const picked = selectedQuizIdx === idx;
                    const isRight = idx === activeCard.miniQuiz.answerIndex;
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          setSelectedQuizIdx(idx);
                          if (isRight) markCardMastered(activeCard.id);
                        }}
                        className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left transition ${
                          selectedQuizIdx === null
                            ? 'border-zinc-800 bg-zinc-900/70 text-zinc-200 hover:border-zinc-600'
                            : isRight
                            ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-200'
                            : picked
                            ? 'border-rose-500/50 bg-rose-500/15 text-rose-200'
                            : 'border-zinc-800/60 bg-zinc-900/30 text-zinc-500'
                        }`}
                      >
                        <span>{opt}</span>
                        {selectedQuizIdx !== null && isRight && (
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                        )}
                        {selectedQuizIdx !== null && picked && !isRight && (
                          <XCircle className="h-4 w-4 shrink-0 text-rose-400" />
                        )}
                      </button>
                    );
                  })}
                </div>
                {selectedQuizIdx !== null && (
                  <p className="mt-2.5 rounded-lg bg-zinc-900 p-2.5 text-[11px] text-zinc-300">
                    {activeCard.miniQuiz.explanation}
                  </p>
                )}
              </div>

              <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-3.5">
                <div className="mb-1 flex items-center gap-1.5 font-semibold text-white">
                  <Sparkles className="h-3.5 w-3.5 text-zinc-300" />
                  面试官问起，直接说这句大白话：
                </div>
                <p className="text-zinc-200">{activeCard.plainOneLiner}</p>
              </div>
            </div>
          </div>
        </div>
      )}
    </WorkspaceContext.Provider>
  );
}
