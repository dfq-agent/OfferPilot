'use client';

import React from 'react';
import {
  Activity,
  ArrowRight,
  Bot,
  CheckCircle2,
  GitBranch,
  GraduationCap,
  Lock,
  Radio,
  Unlock,
} from 'lucide-react';
import type {
  AgentHandoffMessage,
  CodingGateStatus,
  RouteBranch,
} from '@/lib/agents/interview-shared';

interface AgentCollaborationBusProps {
  stage: 'project_deep_dive' | 'coding' | 'completed';
  streaming: boolean;
  routeBranch: RouteBranch;
  codingGate: CodingGateStatus;
  handoffs: AgentHandoffMessage[];
}

const BRANCH_LABELS: Record<
  RouteBranch,
  { name: string; color: string; desc: string }
> = {
  deep_dive_probe: {
    name: 'deep_dive_probe · 原理深挖',
    color: 'border-indigo-400/35 bg-indigo-500/15 text-indigo-200',
    desc: '按 Critic 指令沿源码/架构深挖',
  },
  remedial_probe: {
    name: 'remedial_probe · 补考引导',
    color: 'border-amber-400/40 bg-amber-500/15 text-amber-200',
    desc: '均分未达 70，暂缓切代码并引导补强',
  },
  coding_gate_pass: {
    name: 'coding_gate_pass · 达标解锁',
    color: 'border-emerald-400/45 bg-emerald-500/20 text-emerald-200',
    desc: '项目关 ≥70 分且满 2 轮，放行代码考场',
  },
  coding_review: {
    name: 'coding_review · 沙箱联审',
    color: 'border-cyan-400/40 bg-cyan-500/15 text-cyan-200',
    desc: '沙箱真跑隐藏用例回传追问复杂度',
  },
  soft_wrap_up: {
    name: 'soft_wrap_up · 收尾保护',
    color: 'border-rose-400/40 bg-rose-500/15 text-rose-200',
    desc: '满 5 轮防死循环，转复盘教练总结',
  },
};

const INTENT_STYLE: Record<AgentHandoffMessage['intent'], string> = {
  score: 'border-teal-400/25 bg-teal-500/10 text-teal-200',
  gate_pass: 'border-emerald-400/35 bg-emerald-500/15 text-emerald-200',
  gate_hold: 'border-amber-400/35 bg-amber-500/15 text-amber-200',
  directive: 'border-indigo-400/30 bg-indigo-500/15 text-indigo-200',
  avatar_emotion: 'border-blue-400/30 bg-blue-500/15 text-blue-200',
  evidence: 'border-cyan-400/30 bg-cyan-500/15 text-cyan-200',
};

export function AgentCollaborationBus({
  stage,
  streaming,
  routeBranch,
  codingGate,
  handoffs,
}: AgentCollaborationBusProps) {
  const branchInfo = BRANCH_LABELS[routeBranch] || BRANCH_LABELS.deep_dive_probe;

  const nodes = [
    {
      id: 'critic',
      label: '评分官 Critic',
      sub: `实时均分 ${codingGate.avgScore}`,
      icon: Activity,
      active: streaming || codingGate.currentRound > 0,
      accent: 'text-teal-300 border-teal-400/35 bg-teal-500/15',
    },
    {
      id: 'router',
      label: '条件门控 Router',
      sub: codingGate.unlocked ? '门控已放行' : `门槛 ≥${codingGate.minScore}分`,
      icon: codingGate.unlocked ? Unlock : Lock,
      active: true,
      accent: codingGate.unlocked
        ? 'text-emerald-300 border-emerald-400/40 bg-emerald-500/15'
        : 'text-amber-300 border-amber-400/40 bg-amber-500/15',
    },
    {
      id: 'interviewer',
      label: '数字人主面官',
      sub: streaming ? '流式执行指令' : stage === 'coding' ? '审查沙箱代码' : '深度追问中',
      icon: Bot,
      active: stage !== 'completed',
      accent: 'text-blue-300 border-blue-400/40 bg-blue-500/15',
    },
    {
      id: 'coach',
      label: '复盘教练 Coach',
      sub: stage === 'completed' ? '已回补简历' : '面后接管',
      icon: GraduationCap,
      active: stage === 'completed',
      accent:
        stage === 'completed'
          ? 'text-violet-300 border-violet-400/45 bg-violet-500/20'
          : 'text-slate-400 border-white/10 bg-white/[0.03]',
    },
  ];

  const recentHandoffs = handoffs.slice(-4);

  return (
    <div className="obsidian-grid rounded-2xl border border-slate-800/90 p-4 text-white shadow-md">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-indigo-500/20 ring-1 ring-indigo-400/35">
            <GitBranch className="h-3.5 w-3.5 text-indigo-300" />
          </div>
          <div>
            <h3 className="text-xs font-bold tracking-tight text-white">
              LangGraph 多智能体协作总线 · 实时分支路由
            </h3>
          </div>
        </div>

        <span
          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold ${branchInfo.color}`}
        >
          <Radio className={`h-3 w-3 ${streaming ? 'animate-pulse' : ''}`} />
          {branchInfo.name}
        </span>
      </div>

      {/* 4-Node Live Collaboration Pipeline */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {nodes.map((node, idx) => {
          const Icon = node.icon;
          return (
            <div key={node.id} className="relative flex items-center">
              <div
                className={`flex w-full items-center gap-2 rounded-xl border px-2.5 py-2 transition ${
                  node.active ? node.accent : 'border-white/10 bg-white/[0.03] text-slate-400'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <div className="min-w-0">
                  <div className="truncate text-[11px] font-bold text-white">{node.label}</div>
                  <div className="truncate text-[10px] opacity-85">{node.sub}</div>
                </div>
              </div>
              {idx < nodes.length - 1 && (
                <ArrowRight
                  className={`mx-0.5 hidden h-3.5 w-3.5 shrink-0 sm:block ${
                    streaming ? 'animate-pulse text-blue-400' : 'text-slate-600'
                  }`}
                />
              )}
            </div>
          );
        })}
      </div>

      {/* Live Agent-to-Agent Handoff Telegram Feed */}
      <div className="mt-3 space-y-1.5">
        <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-slate-400">
          <span>智能体内部协作电报（Agent-to-Agent Handoff）</span>
          <span className="font-normal normal-case text-slate-500">{branchInfo.desc}</span>
        </div>

        {recentHandoffs.length === 0 ? (
          <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-[11px] text-slate-400">
            <CheckCircle2 className="h-3.5 w-3.5 text-blue-400" />
            出题官 Agent 已把考纲与 GitHub 源码上下文移交给数字人主面试官；提交第 1 轮回答后将实时展示多智能体协同决策电报。
          </div>
        ) : (
          <div className="space-y-1.5">
            {recentHandoffs.map((h, i) => (
              <div
                key={`${h.timestamp}-${i}`}
                className={`animate-fade-up flex flex-wrap items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[11px] leading-relaxed ${
                  INTENT_STYLE[h.intent] || INTENT_STYLE.directive
                }`}
              >
                <span className="rounded bg-black/30 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                  {h.from} → {h.to}
                </span>
                <span className="text-slate-100/95">{h.message}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
