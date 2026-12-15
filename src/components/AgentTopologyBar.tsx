'use client';

import React from 'react';
import {
  Activity,
  Bot,
  CheckCircle2,
  FileSearch,
  GitBranch,
  Lock,
  ShieldCheck,
  Unlock,
} from 'lucide-react';
import { CODING_UNLOCK_SCORE, MIN_ROUNDS_FOR_CODING } from '@/lib/agents/gate-config';

interface AgentTopologyBarProps {
  activePhase: 'idle' | 'critic' | 'evidence' | 'router' | 'speaking' | 'completed';
  avgScore: number;
  roundCount: number;
  maxRounds: number;
  codingUnlocked: boolean;
  routeBranch?: string;
  handoffMessage?: string;
  evidenceToCite?: string;
}

const BRANCH_LABELS: Record<string, string> = {
  coding_gate_passed: '门控通过 → 晋级代码手撕',
  coding_follow_up: '沙箱判题 → 追问复杂度',
  remedial_deep_dive: '未达 70 分 → 薄弱点引导补考',
  escalate_deep_dive: '首轮高分 → 升难深挖核验',
  gate_not_met_wrap_up: '满轮未达标 → 建议生成复盘',
};

export function AgentTopologyBar({
  activePhase,
  avgScore,
  roundCount,
  maxRounds,
  codingUnlocked,
  routeBranch,
  handoffMessage,
  evidenceToCite,
}: AgentTopologyBarProps) {
  const nodes = [
    {
      id: 'outline',
      label: '出题官 · MCP',
      sub: evidenceToCite ? `引用 ${evidenceToCite.slice(0, 12)}` : '考纲与源码就绪',
      icon: FileSearch,
      active: activePhase === 'evidence',
      done: true,
    },
    {
      id: 'critic',
      label: '评分官 Critic',
      sub: roundCount > 0 ? `实时均分 ${avgScore}` : '等待第 1 轮作答',
      icon: Activity,
      active: activePhase === 'critic',
      done: roundCount > 0,
    },
    {
      id: 'evidence',
      label: '证据协同节点',
      sub: '对齐薄弱维度',
      icon: ShieldCheck,
      active: activePhase === 'evidence',
      done: roundCount > 0,
    },
    {
      id: 'router',
      label: `评分门控 ≥${CODING_UNLOCK_SCORE}`,
      sub: codingUnlocked ? '已达标解锁' : `${avgScore}/${CODING_UNLOCK_SCORE} · ${roundCount}/${MIN_ROUNDS_FOR_CODING}轮`,
      icon: codingUnlocked ? Unlock : Lock,
      active: activePhase === 'router',
      done: codingUnlocked,
    },
    {
      id: 'interviewer',
      label: '数字人面试官',
      sub: activePhase === 'speaking' ? 'SSE 流式追问中' : '执行协同指令',
      icon: Bot,
      active: activePhase === 'speaking',
      done: activePhase === 'completed',
    },
  ];

  const gatePct = Math.min(100, Math.round((avgScore / CODING_UNLOCK_SCORE) * 100));

  return (
    <div className="studio-card rounded-2xl p-3.5 sm:p-4">
      {/* Top Line: Title + Score-Gate Meter */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <GitBranch className="h-4 w-4 text-sky-400" />
          <span className="text-xs font-semibold tracking-wide text-slate-200">
            LangGraph 多智能体实时协作总线
          </span>
          {routeBranch && BRANCH_LABELS[routeBranch] && (
            <span className="rounded-full border border-sky-400/25 bg-sky-500/10 px-2.5 py-0.5 text-[10px] font-medium text-sky-300">
              {BRANCH_LABELS[routeBranch]}
            </span>
          )}
        </div>

        {/* Dynamic Score-Gate Progress Pill */}
        <div className="flex items-center gap-2.5">
          <div className="flex items-center gap-1.5 text-[11px]">
            {codingUnlocked ? (
              <span className="inline-flex items-center gap-1 font-semibold text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5" />
                算法考场已解锁（{avgScore} ≥ {CODING_UNLOCK_SCORE}）
              </span>
            ) : (
              <span className="text-slate-400">
                算法关门控：
                <strong className="font-mono text-white">{avgScore}</strong>
                /{CODING_UNLOCK_SCORE} 分 · 第 {roundCount}/{maxRounds} 轮
              </span>
            )}
          </div>
          <div className="h-1.5 w-24 overflow-hidden rounded-full bg-white/10">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                codingUnlocked
                  ? 'bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.8)]'
                  : 'bg-sky-400'
              }`}
              style={{ width: `${gatePct}%` }}
            />
          </div>
        </div>
      </div>

      {/* 5-Node Horizontal Pipeline */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        {nodes.map((node, idx) => {
          const Icon = node.icon;
          return (
            <div
              key={node.id}
              className={`relative flex items-center gap-2.5 rounded-xl border px-3 py-2 transition-all duration-300 ${
                node.active
                  ? 'border-sky-400/60 bg-sky-500/15 shadow-[0_0_20px_-6px_rgba(56,189,248,0.65)]'
                  : node.done
                  ? 'border-white/10 bg-white/[0.04]'
                  : 'border-white/[0.06] bg-white/[0.02] opacity-75'
              }`}
            >
              <div
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                  node.active
                    ? 'bg-sky-400/20 text-sky-300'
                    : node.id === 'router' && codingUnlocked
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'bg-white/[0.06] text-slate-300'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
              </div>
              <div className="min-w-0">
                <div className="truncate text-[11px] font-semibold text-slate-100">
                  {node.label}
                </div>
                <div className="truncate text-[10px] text-slate-400">{node.sub}</div>
              </div>
              {idx < nodes.length - 1 && (
                <span className="pointer-events-none absolute -right-1.5 top-1/2 hidden h-1.5 w-1.5 -translate-y-1/2 rounded-full bg-sky-400/60 sm:block" />
              )}
            </div>
          );
        })}
      </div>

      {/* Latest Handoff Message Strip */}
      {handoffMessage && (
        <div className="mt-2.5 flex items-center justify-between gap-2 rounded-lg border border-white/[0.07] bg-black/30 px-3 py-1.5 text-[11px] text-slate-300">
          <span className="truncate">
            <span className="mr-2 font-mono text-[10px] font-bold text-sky-400">
              HANDOFF
            </span>
            {handoffMessage}
          </span>
        </div>
      )}
    </div>
  );
}
