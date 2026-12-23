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
import type { InterviewReviewReport } from '@/lib/review-types';
import {
  computeNextReviewIso,
  DEFAULT_BYOK,
  getByokHeaders,
  loadActiveTarget,
  loadAlgoProgress,
  loadByokSettings,
  loadLatestReview,
  loadLearnProgress,
  loadReviewHistory,
  loadThemeMode,
  pushReviewHistory,
  saveActiveTarget,
  saveAlgoProgress,
  saveByokSettings,
  saveLatestReview,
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
  latestReview: InterviewReviewReport | null;
  reviewHistory: InterviewReviewReport[];
  saveReviewReport: (report: InterviewReviewReport) => void;
  updateLatestReview: (report: InterviewReviewReport | null) => void;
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
  const [latestReview, setLatestReviewState] = useState<InterviewReviewReport | null>(null);
  const [reviewHistory, setReviewHistory] = useState<InterviewReviewReport[]>([]);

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
    setLatestReviewState(loadLatestReview<InterviewReviewReport>());
    setReviewHistory(loadReviewHistory<InterviewReviewReport>());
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

  const saveReviewReport = useCallback((report: InterviewReviewReport) => {
    setLatestReviewState(report);
    saveLatestReview(report);
    const nextHist = pushReviewHistory(report);
    setReviewHistory(nextHist);
  }, []);

  const updateLatestReview = useCallback((report: InterviewReviewReport | null) => {
    setLatestReviewState(report);
    saveLatestReview(report);
    if (report) {
      setReviewHistory((prev) => {
        const next = prev.map((r) => (r.id === report.id ? report : r));
        if (typeof window !== 'undefined') {
          window.localStorage.setItem('offerpilot_review_history_v4', JSON.stringify(next));
        }
        return next;
      });
    }
  }, []);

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
        latestReview,
        reviewHistory,
        saveReviewReport,
        updateLatestReview,
      }}
    >
      {children}

      {/* 全站点词 15 秒生活大白话秒懂弹窗（暖米白 + 墨绿高可读版） */}
      {activeCard && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F231B]/45 p-4 backdrop-blur-sm"
          onClick={() => setActiveCard(null)}
        >
          <div
            className="minimal-card max-h-[88vh] w-full max-w-xl overflow-y-auto rounded-2xl p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <span className="inline-block rounded-full bg-[#EBF4F0] px-3 py-1 text-xs font-semibold text-[#0F3D2E] dark:bg-[#1F7A5C]/25 dark:text-[#9DE0C3]">
                  {activeCard.categoryLabel} · 15 秒大白话秒懂
                </span>
                <h3 className="mt-2 text-lg font-bold text-[#14261E] dark:text-white">
                  {activeCard.term}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveCard(null)}
                className="rounded-lg p-1.5 text-[#65786E] hover:bg-[#F1EFE8] hover:text-[#14261E] dark:hover:bg-[#1D302A] dark:hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4 text-sm leading-relaxed">
              <div className="rounded-xl border border-[#CBE0D5] bg-[#EBF4F0]/80 p-4 text-[#14261E] dark:border-[#1F7A5C]/40 dark:bg-[#1F7A5C]/15 dark:text-[#E9F1ED]">
                <div className="mb-1.5 flex items-center gap-1.5 font-bold text-[#0F3D2E] dark:text-[#9DE0C3]">
                  <Lightbulb className="h-4 w-4" />
                  ① 10 秒听懂（生活类比）
                </div>
                {activeCard.beginnerAnalogy}
              </div>

              <div className="rounded-xl border border-[#E5E3DA] bg-[#F7F6F1] p-4 dark:border-[#20362F] dark:bg-[#182823]">
                <div className="mb-2.5 font-bold text-[#14261E] dark:text-white">
                  ② 3 步看懂怎么运转
                </div>
                <div className="space-y-2">
                  {activeCard.threeStepFlow.map((step, i) => (
                    <div key={i} className="flex items-start gap-2.5 text-[#3D5248] dark:text-[#C5D4CD]">
                      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#0F3D2E] text-xs font-bold text-[#E8F7B4] dark:bg-[#1F7A5C] dark:text-white">
                        {i + 1}
                      </span>
                      <span>{step}</span>
                    </div>
                  ))}
                </div>
                <p className="mt-3 border-t border-[#E5E3DA] pt-2.5 text-xs font-medium text-amber-800 dark:border-[#20362F] dark:text-amber-300">
                  没有它会怎样：{activeCard.withoutItPain}
                </p>
              </div>

              <div className="rounded-xl border border-[#E5E3DA] bg-white p-4 dark:border-[#20362F] dark:bg-[#121E1A]">
                <div className="mb-2 font-bold text-[#14261E] dark:text-white">
                  ③ 30 秒小测（答对才算真懂）
                </div>
                <p className="mb-3 whitespace-pre-wrap text-[#3D5248] dark:text-[#C5D4CD]">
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
                            ? 'border-[#E5E3DA] bg-[#F7F6F1] text-[#14261E] hover:border-[#0F3D2E] dark:border-[#20362F] dark:bg-[#182823] dark:text-white'
                            : isRight
                            ? 'border-emerald-500 bg-emerald-50 font-medium text-emerald-950 dark:bg-emerald-500/20 dark:text-emerald-200'
                            : picked
                            ? 'border-rose-400 bg-rose-50 text-rose-900 dark:bg-rose-500/20 dark:text-rose-200'
                            : 'border-[#E5E3DA] bg-[#F7F6F1]/50 text-[#889990] dark:border-[#20362F] dark:text-[#5B7268]'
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
                  <p className="mt-3 rounded-lg bg-[#F1EFE8] p-3 text-xs leading-relaxed text-[#3D5248] dark:bg-[#182823] dark:text-[#C5D4CD]">
                    {activeCard.miniQuiz.explanation}
                  </p>
                )}
              </div>

              <div className="rounded-xl border border-[#0F3D2E]/20 bg-[#0F3D2E] p-4 text-white dark:bg-[#164A39]">
                <div className="mb-1 flex items-center gap-1.5 font-bold text-[#E8F7B4]">
                  <Sparkles className="h-4 w-4" />
                  面试官问起，直接说这句大白话：
                </div>
                <p className="text-white/95">{activeCard.plainOneLiner}</p>
              </div>
            </div>
          </div>
        </div>
      )}
    </WorkspaceContext.Provider>
  );
}
