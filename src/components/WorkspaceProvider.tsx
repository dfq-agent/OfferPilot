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
  loadAlgoProgress,
  loadByokSettings,
  loadLearnProgress,
  loadThemeMode,
  saveActiveTarget,
  saveAlgoProgress,
  saveByokSettings,
  saveLearnProgress,
  saveThemeMode,
  type ActiveTargetState,
  type AlgoProgressItem,
  type ByokSettings,
  type CardMasteryRecord,
  type TargetBattlePlan,
  type ThemeMode,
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
  theme: ThemeMode;
  toggleTheme: () => void;
  byok: ByokSettings;
  setByok: (next: ByokSettings) => void;
  learnProgress: Record<string, CardMasteryRecord>;
  markCardMastered: (cardId: string, feynmanNote?: string) => void;
  algoProgress: Record<string, AlgoProgressItem>;
  toggleAlgoSolved: (problemId: string) => void;
  saveAlgoNote: (problemId: string, note: string) => void;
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
  const [theme, setTheme] = useState<ThemeMode>('light');
  const [byok, setByokState] = useState<ByokSettings>(DEFAULT_BYOK);
  const [learnProgress, setLearnProgress] = useState<Record<string, CardMasteryRecord>>({});
  const [algoProgress, setAlgoProgress] = useState<Record<string, AlgoProgressItem>>({});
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
    const savedTheme = loadThemeMode();
    setTheme(savedTheme);
    document.documentElement.classList.toggle('dark', savedTheme === 'dark');

    setByokState(loadByokSettings());
    setLearnProgress(loadLearnProgress());
    setAlgoProgress(loadAlgoProgress());
    setActiveTargetState(loadActiveTarget());
    refreshRecentSessions();
  }, [refreshRecentSessions]);

  const toggleTheme = () => {
    setTheme((prev) => {
      const next: ThemeMode = prev === 'light' ? 'dark' : 'light';
      saveThemeMode(next);
      document.documentElement.classList.toggle('dark', next === 'dark');
      return next;
    });
  };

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

  const toggleAlgoSolved = (problemId: string) => {
    setAlgoProgress((prev) => {
      const cur = prev[problemId];
      const updated: Record<string, AlgoProgressItem> = {
        ...prev,
        [problemId]: {
          solved: !cur?.solved,
          note: cur?.note || '',
          updatedAt: new Date().toISOString(),
        },
      };
      saveAlgoProgress(updated);
      return updated;
    });
  };

  const saveAlgoNote = (problemId: string, note: string) => {
    setAlgoProgress((prev) => {
      const cur = prev[problemId];
      const updated: Record<string, AlgoProgressItem> = {
        ...prev,
        [problemId]: {
          solved: Boolean(cur?.solved),
          note,
          updatedAt: new Date().toISOString(),
        },
      };
      saveAlgoProgress(updated);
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
        theme,
        toggleTheme,
        byok,
        setByok,
        learnProgress,
        markCardMastered,
        algoProgress,
        toggleAlgoSolved,
        saveAlgoNote,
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

      {/* 全站点词 15 秒生活大白话秒懂弹窗（明亮清晰高可读大字版） */}
      {activeCard && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
          onClick={() => setActiveCard(null)}
        >
          <div
            className="minimal-card max-h-[88vh] w-full max-w-xl overflow-y-auto rounded-2xl p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <span className="inline-block rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 dark:bg-blue-950/70 dark:text-blue-300">
                  {activeCard.categoryLabel} · 15 秒大白话秒懂
                </span>
                <h3 className="mt-2 text-lg font-bold text-slate-900 dark:text-white">
                  {activeCard.term}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveCard(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4 text-sm leading-relaxed">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 p-4 text-slate-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-slate-100">
                <div className="mb-1.5 flex items-center gap-1.5 font-bold text-emerald-700 dark:text-emerald-300">
                  <Lightbulb className="h-4 w-4" />
                  ① 10 秒听懂（生活类比）
                </div>
                {activeCard.beginnerAnalogy}
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900/60">
                <div className="mb-2.5 font-bold text-slate-900 dark:text-white">
                  ② 3 步看懂怎么运转
                </div>
                <div className="space-y-2">
                  {activeCard.threeStepFlow.map((step, i) => (
                    <div key={i} className="flex items-start gap-2.5 text-slate-700 dark:text-slate-200">
                      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue-600 text-xs font-bold text-white">
                        {i + 1}
                      </span>
                      <span>{step}</span>
                    </div>
                  ))}
                </div>
                <p className="mt-3 border-t border-slate-200 pt-2.5 text-xs font-medium text-amber-800 dark:border-slate-800 dark:text-amber-300">
                  没有它会怎样：{activeCard.withoutItPain}
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/60">
                <div className="mb-2 font-bold text-slate-900 dark:text-white">
                  ③ 30 秒小测（答对才算真懂）
                </div>
                <p className="mb-3 whitespace-pre-wrap text-slate-700 dark:text-slate-200">
                  {activeCard.miniQuiz.question}
                </p>
                <div className="space-y-2">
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
                        className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-sm transition ${
                          selectedQuizIdx === null
                            ? 'border-slate-200 bg-slate-50 text-slate-800 hover:border-blue-400 hover:bg-blue-50/40 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-100'
                            : isRight
                            ? 'border-emerald-400 bg-emerald-50 font-medium text-emerald-900 dark:border-emerald-500/50 dark:bg-emerald-500/20 dark:text-emerald-200'
                            : picked
                            ? 'border-rose-400 bg-rose-50 text-rose-900 dark:border-rose-500/50 dark:bg-rose-500/20 dark:text-rose-200'
                            : 'border-slate-200 bg-slate-50/50 text-slate-400 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-500'
                        }`}
                      >
                        <span>{opt}</span>
                        {selectedQuizIdx !== null && isRight && (
                          <CheckCircle2 className="h-4.5 w-4.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                        )}
                        {selectedQuizIdx !== null && picked && !isRight && (
                          <XCircle className="h-4.5 w-4.5 shrink-0 text-rose-600 dark:text-rose-400" />
                        )}
                      </button>
                    );
                  })}
                </div>
                {selectedQuizIdx !== null && (
                  <p className="mt-3 rounded-lg bg-slate-100 p-3 text-xs leading-relaxed text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                    {activeCard.miniQuiz.explanation}
                  </p>
                )}
              </div>

              <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4 dark:border-blue-500/30 dark:bg-blue-500/10">
                <div className="mb-1 flex items-center gap-1.5 font-bold text-blue-800 dark:text-blue-200">
                  <Sparkles className="h-4 w-4" />
                  面试官问起，直接说这句大白话：
                </div>
                <p className="text-slate-800 dark:text-slate-100">{activeCard.plainOneLiner}</p>
              </div>
            </div>
          </div>
        </div>
      )}
    </WorkspaceContext.Provider>
  );
}
