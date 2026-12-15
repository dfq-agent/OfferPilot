'use client';

import React from 'react';
import {
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';
import { Activity, AlertTriangle, CheckCircle2, Lock, Unlock } from 'lucide-react';
import type { CodingGateStatus, RadarScore } from '@/lib/agents/interview-shared';

interface RadarPanelProps {
  radar: RadarScore;
  criticSummary?: string;
  weakPoints?: string[];
  roundCount: number;
  codingGate?: CodingGateStatus;
}

export function RadarPanel({
  radar,
  criticSummary,
  weakPoints = [],
  roundCount,
  codingGate,
}: RadarPanelProps) {
  const data = [
    { metric: '技术深度', score: radar.depth, fullMark: 100 },
    { metric: '原理理解', score: radar.principle, fullMark: 100 },
    { metric: '边界意识', score: radar.edgeCase, fullMark: 100 },
    { metric: '表达清晰度', score: radar.clarity, fullMark: 100 },
  ];

  const avg = Math.round(
    (radar.depth + radar.principle + radar.edgeCase + radar.clarity) / 4
  );

  const scorePct = codingGate
    ? Math.min(100, Math.round((codingGate.avgScore / codingGate.minScore) * 100))
    : Math.min(100, avg);

  return (
    <div className="studio-card rounded-2xl p-4 text-white">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg border border-teal-400/30 bg-teal-500/15 text-teal-300">
            <Activity className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-xs font-bold tracking-tight text-white">
              后台评分官 Critic · 实时 4 维能力雷达
            </h3>
          </div>
        </div>
        <span className="tabular-nums rounded-full border border-teal-400/35 bg-teal-500/15 px-2.5 py-0.5 font-mono text-[11px] font-bold text-teal-200">
          AVG {avg} · R{roundCount}
        </span>
      </div>

      {/* Live Coding Gate Progress Bar */}
      {codingGate && (
        <div
          className={`mb-3 rounded-xl border px-3 py-2 text-[11px] ${
            codingGate.unlocked
              ? 'border-emerald-400/35 bg-emerald-500/10 text-emerald-100'
              : 'border-amber-400/35 bg-amber-500/10 text-amber-100'
          }`}
        >
          <div className="flex items-center justify-between gap-2 font-semibold">
            <span className="inline-flex items-center gap-1.5">
              {codingGate.unlocked ? (
                <Unlock className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <Lock className="h-3.5 w-3.5 text-amber-400" />
              )}
              算法手撕准入门槛（≥{codingGate.minRound} 轮 & 均分 ≥{codingGate.minScore}）
            </span>
            <span className="tabular-nums font-mono font-bold">
              {codingGate.unlocked ? 'UNLOCKED ✓' : `${codingGate.avgScore}/${codingGate.minScore}`}
            </span>
          </div>
          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                codingGate.unlocked
                  ? 'bg-emerald-400 shadow-[0_0_10px_#34d399]'
                  : 'bg-amber-400 shadow-[0_0_10px_#fbbf24]'
              }`}
              style={{ width: `${scorePct}%` }}
            />
          </div>
          <p className="mt-1 text-[10.5px] opacity-85">{codingGate.reason}</p>
        </div>
      )}

      <div className="grid items-center gap-3 sm:grid-cols-5">
        <div className="h-44 sm:col-span-3">
          <ResponsiveContainer width="100%" height="100%">
            <RadarChart cx="50%" cy="50%" outerRadius="72%" data={data}>
              <PolarGrid stroke="rgba(148,163,184,0.22)" />
              <PolarAngleAxis
                dataKey="metric"
                tick={{ fill: '#cbd5e1', fontSize: 11, fontWeight: 600 }}
              />
              <PolarRadiusAxis
                angle={30}
                domain={[0, 100]}
                tick={{ fill: '#64748b', fontSize: 10 }}
              />
              <Radar
                name="当前得分"
                dataKey="score"
                stroke="#2dd4bf"
                fill="#14b8a6"
                fillOpacity={0.34}
                strokeWidth={2.2}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#090d16',
                  border: '1px solid rgba(255,255,255,0.12)',
                  borderRadius: '10px',
                  fontSize: '12px',
                  color: '#f1f5f9',
                }}
              />
            </RadarChart>
          </ResponsiveContainer>
        </div>

        <div className="space-y-2 sm:col-span-2">
          <div className="grid grid-cols-2 gap-1.5 text-xs">
            {data.map((d) => (
              <div
                key={d.metric}
                className="rounded-xl border border-white/[0.08] bg-white/[0.04] px-2.5 py-1.5"
              >
                <div className="text-[10px] font-medium text-slate-400">{d.metric}</div>
                <div className="tabular-nums font-mono text-base font-extrabold text-cyan-200">
                  {d.score}
                </div>
              </div>
            ))}
          </div>

          {criticSummary ? (
            <div className="rounded-xl border border-teal-400/25 bg-teal-500/10 p-2.5 text-[11px] leading-relaxed text-teal-100">
              <span className="inline-flex items-center gap-1 font-bold text-teal-300">
                <CheckCircle2 className="h-3 w-3" />
                Critic 评语：
              </span>
              {criticSummary}
            </div>
          ) : (
            <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-2.5 text-[11px] text-slate-400">
              提交第 1 轮技术回答后，Critic 将实时刷新雷达图并联动 3D 数字人表情与评分门控。
            </div>
          )}

          {weakPoints.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {weakPoints.slice(0, 2).map((wp, i) => (
                <span
                  key={i}
                  className="inline-flex items-center gap-1 rounded-lg border border-amber-400/30 bg-amber-500/15 px-2 py-0.5 text-[10.5px] font-medium text-amber-200"
                >
                  <AlertTriangle className="h-3 w-3 shrink-0 text-amber-400" />
                  {wp}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
