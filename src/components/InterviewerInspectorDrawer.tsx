'use client';

import React from 'react';
import Link from 'next/link';
import {
  Activity,
  CheckCircle2,
  Compass,
  ExternalLink,
  Sparkles,
  X,
} from 'lucide-react';
import { RadarPanel } from '@/components/RadarPanel';
import { CODING_UNLOCK_SCORE, MIN_ROUNDS_FOR_CODING } from '@/lib/agents/gate-config';
import type { AgentTraceStep, RadarScore } from '@/lib/agents/interview-graph';

interface InterviewerInspectorDrawerProps {
  open: boolean;
  onClose: () => void;
  radar: RadarScore;
  avgScore: number;
  roundCount: number;
  maxRounds: number;
  codingUnlocked: boolean;
  criticSummary: string;
  weakPoints: string[];
  routeBranch: string;
  handoffMessage: string;
  nextDirective: string;
  evidenceToCite: string;
  traces: AgentTraceStep[];
}

const BRANCH_TEXT: Record<string, string> = {
  coding_gate_passed: '已达标 → 进入进阶场景与手写思路深挖',
  coding_follow_up: '结合思路追问复杂度与边界',
  remedial_deep_dive: '薄弱点补强追问中',
  escalate_deep_dive: '首轮达标 → 升级底层原理核验',
  gate_not_met_wrap_up: '满轮完成 → 建议生成复盘报告',
};

export function InterviewerInspectorDrawer({
  open,
  onClose,
  radar,
  avgScore,
  roundCount,
  maxRounds,
  codingUnlocked,
  criticSummary,
  weakPoints,
  routeBranch,
  handoffMessage,
  nextDirective,
  evidenceToCite,
  traces,
}: InterviewerInspectorDrawerProps) {
  if (!open) return null;

  const pct = Math.min(100, Math.round((avgScore / CODING_UNLOCK_SCORE) * 100));

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/45 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="flex h-full w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-[#0F172A]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drawer Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">面试评分与阶段进度</h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              实时查看当前四维表现、薄弱项提醒与面试官追问方向
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Drawer Scroll Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {/* 1. 进阶压测进度 */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900/60">
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 font-bold text-slate-800 dark:text-slate-100">
                <Sparkles className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                深度原理与场景进阶进度
              </span>
              <span className="font-mono text-xs font-bold text-blue-700 dark:text-blue-300">
                {avgScore} / {CODING_UNLOCK_SCORE} 分
              </span>
            </div>

            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  codingUnlocked ? 'bg-emerald-500' : 'bg-blue-600'
                }`}
                style={{ width: `${pct}%` }}
              />
            </div>

            <p className="mt-2.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              {codingUnlocked
                ? '已达标进入进阶场景与手写思路深挖环节；算法手撕真题建议直接前往力扣/牛客刷题清单练习。'
                : `完成 ${MIN_ROUNDS_FOR_CODING} 轮项目问答且均分 ≥ ${CODING_UNLOCK_SCORE} 分后自动升级到高阶场景与思路拷打（当前第 ${roundCount}/${maxRounds} 轮）。`}
            </p>

            <Link
              href="/learn?tab=algo"
              onClick={onClose}
              className="minimal-btn-secondary mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold"
            >
              前往力扣 / 牛客刷题打卡清单
              <ExternalLink className="h-3.5 w-3.5" />
            </Link>
          </div>

          {/* 2. 面试官实时出题思路 */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900/60">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-100">
                <Compass className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                面试官实时评估与追问方向
              </span>
              {routeBranch && BRANCH_TEXT[routeBranch] && (
                <span className="rounded-lg bg-blue-100 px-2 py-0.5 text-[11px] font-semibold text-blue-800 dark:bg-blue-500/20 dark:text-blue-200">
                  {BRANCH_TEXT[routeBranch]}
                </span>
              )}
            </div>

            <div className="space-y-2.5 text-xs">
              <div className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
                <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">本轮综合判断</div>
                <div className="mt-1 leading-relaxed text-slate-800 dark:text-slate-200">
                  {handoffMessage || '等待你回答第 1 题后生成实时评估结论'}
                </div>
              </div>
              {nextDirective && (
                <div className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
                  <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">下一题重点考察</div>
                  <div className="mt-1 leading-relaxed text-slate-700 dark:text-slate-300">{nextDirective}</div>
                </div>
              )}
              {evidenceToCite && (
                <div className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <span>本轮核验焦点：{evidenceToCite}</span>
                </div>
              )}
            </div>
          </div>

          {/* 3. 四维能力雷达 */}
          <RadarPanel
            radar={radar}
            criticSummary={criticSummary}
            weakPoints={weakPoints}
            roundCount={roundCount}
          />

          {/* 4. 各轮评估记录 */}
          {traces.length > 0 && (
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900/60">
              <div className="mb-2.5 flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200">
                <Activity className="h-4 w-4 text-slate-500" />
                本场评分记录（{traces.length} 条）
              </div>
              <div className="space-y-2">
                {traces.slice(-6).reverse().map((t, i) => (
                  <div
                    key={i}
                    className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-900"
                  >
                    <div className="flex items-center justify-between text-slate-800 dark:text-slate-200">
                      <span className="font-semibold">{t.roleLabel}</span>
                      <span className="font-mono text-[11px] text-slate-400">{t.durationMs}ms</span>
                    </div>
                    <p className="mt-1 leading-relaxed text-slate-600 dark:text-slate-400">{t.detail}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
