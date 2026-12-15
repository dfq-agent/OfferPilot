'use client';

import React from 'react';
import {
  Activity,
  CheckCircle2,
  GitBranch,
  Lock,
  Unlock,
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
  onManualUnlockCoding: () => void;
}

const BRANCH_TEXT: Record<string, string> = {
  coding_gate_passed: '已达标 → 晋级现场编程环节',
  coding_follow_up: '结合沙箱判题追问优化',
  remedial_deep_dive: '未达 70 分 → 薄弱点继续深挖',
  escalate_deep_dive: '首轮达标 → 升难核验原理',
  gate_not_met_wrap_up: '满轮未达标 → 建议生成复盘',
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
  onManualUnlockCoding,
}: InterviewerInspectorDrawerProps) {
  if (!open) return null;

  const pct = Math.min(100, Math.round((avgScore / CODING_UNLOCK_SCORE) * 100));

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-xs">
      <div className="flex h-full w-full max-w-md flex-col border-l border-zinc-800 bg-[#0d0d10] shadow-2xl">
        {/* Drawer Header */}
        <div className="flex items-center justify-between border-b border-zinc-800 px-5 py-4">
          <div>
            <h3 className="text-sm font-semibold text-white">考官后台监测（答辩与复盘视角）</h3>
            <p className="mt-0.5 text-[11px] text-zinc-500">
              面试期间默认隐藏，不影响候选人专注作答
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Drawer Scroll Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {/* 1. Dynamic Score Gate Card */}
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-4">
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 font-medium text-zinc-200">
                {codingUnlocked ? (
                  <Unlock className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <Lock className="h-3.5 w-3.5 text-zinc-400" />
                )}
                在线编程环节准入门控
              </span>
              <span className="font-mono text-xs text-zinc-300">
                {avgScore} / {CODING_UNLOCK_SCORE} 分
              </span>
            </div>

            <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  codingUnlocked ? 'bg-emerald-400' : 'bg-zinc-200'
                }`}
                style={{ width: `${pct}%` }}
              />
            </div>

            <p className="mt-2 text-[11px] leading-relaxed text-zinc-400">
              {codingUnlocked
                ? '已满足准入条件，当前已进入现场手撕代码环节。'
                : `规则：至少完成 ${MIN_ROUNDS_FOR_CODING} 轮项目问答且综合均分 ≥ ${CODING_UNLOCK_SCORE} 分自动进入算法题（当前第 ${roundCount}/${maxRounds} 轮）。`}
            </p>

            {!codingUnlocked && (
              <button
                type="button"
                onClick={() => {
                  onManualUnlockCoding();
                  onClose();
                }}
                className="minimal-btn-secondary mt-3 w-full rounded-lg py-2 text-xs font-medium"
              >
                答辩 / 练习模式：直接进入手撕代码环节
              </button>
            )}
          </div>

          {/* 2. Multi-Agent Collaboration Bus */}
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-4">
            <div className="mb-3 flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-200">
                <GitBranch className="h-3.5 w-3.5 text-zinc-400" />
                LangGraph 多智能体实时协作链路
              </span>
              {routeBranch && BRANCH_TEXT[routeBranch] && (
                <span className="rounded bg-zinc-800 px-2 py-0.5 text-[10px] text-zinc-300">
                  {BRANCH_TEXT[routeBranch]}
                </span>
              )}
            </div>

            <div className="space-y-2 text-xs">
              <div className="rounded-lg bg-zinc-950/80 p-3">
                <div className="text-[10px] text-zinc-500">评分官 → 路由 → 主面试官 交接结论</div>
                <div className="mt-1 text-zinc-200">
                  {handoffMessage || '等待候选人回答第 1 题后生成协同决策'}
                </div>
              </div>
              {nextDirective && (
                <div className="rounded-lg bg-zinc-950/80 p-3">
                  <div className="text-[10px] text-zinc-500">下发给主面试官的追问指令</div>
                  <div className="mt-1 text-zinc-300">{nextDirective}</div>
                </div>
              )}
              {evidenceToCite && (
                <div className="flex items-center gap-1.5 text-[11px] text-zinc-400">
                  <CheckCircle2 className="h-3.5 w-3.5 text-zinc-500" />
                  本轮对齐证据源：{evidenceToCite}
                </div>
              )}
            </div>
          </div>

          {/* 3. Live Critic 4-Dim Radar */}
          <RadarPanel
            radar={radar}
            criticSummary={criticSummary}
            weakPoints={weakPoints}
            roundCount={roundCount}
          />

          {/* 4. Raw Execution Traces */}
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-4">
            <div className="mb-2.5 flex items-center gap-1.5 text-xs font-medium text-zinc-300">
              <Activity className="h-3.5 w-3.5 text-zinc-500" />
              节点执行日志（{traces.length} 条）
            </div>
            <div className="space-y-1.5">
              {traces.slice(-8).reverse().map((t, i) => (
                <div
                  key={i}
                  className="rounded-lg bg-zinc-950/70 px-3 py-2 text-[11px]"
                >
                  <div className="flex items-center justify-between text-zinc-300">
                    <span className="font-medium">{t.roleLabel}</span>
                    <span className="font-mono text-[10px] text-zinc-500">{t.durationMs}ms</span>
                  </div>
                  <p className="mt-0.5 text-zinc-500">{t.detail}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
