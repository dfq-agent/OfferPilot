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
    <div className="studio-card rounded-2xl p-4">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-teal-50 text-teal-600 ring-1 ring-teal-200/70">
            <Activity className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold tracking-tight text-slate-950">
              后台评分官 Critic · 实时 4 维能力雷达
            </h3>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="tabular-nums rounded-full border border-teal-200 bg-teal-50 px-2.5 py-0.5 text-xs font-bold text-teal-800">
            均分 {avg} · 第 {roundCount} 轮
          </span>
        </div>
      </div>

      {/* Live Coding Gate Progress Bar */}
      {codingGate && (
        <div
          className={`mb-3 rounded-xl border px-3 py-2 text-[11px] ${
            codingGate.unlocked
              ? 'border-emerald-200/90 bg-emerald-50/70 text-emerald-900'
              : 'border-amber-200/90 bg-amber-50/70 text-amber-900'
          }`}
        >
          <div className="flex items-center justify-between gap-2 font-semibold">
            <span className="inline-flex items-center gap-1.5">
              {codingGate.unlocked ? (
                <Unlock className="h-3.5 w-3.5 text-emerald-600" />
              ) : (
                <Lock className="h-3.5 w-3.5 text-amber-600" />
              )}
              算法手撕准入门槛（≥{codingGate.minRound} 轮 & 均分 ≥{codingGate.minScore}）
            </span>
            <span className="tabular-nums font-bold">
              {codingGate.unlocked ? '已解锁 ✓' : `${codingGate.avgScore}/${codingGate.minScore} 分`}
            </span>
          </div>
          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/80">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                codingGate.unlocked ? 'bg-emerald-500' : 'bg-amber-500'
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
              <PolarGrid stroke="#e2e8f0" />
              <PolarAngleAxis
                dataKey="metric"
                tick={{ fill: '#334155', fontSize: 11, fontWeight: 600 }}
              />
              <PolarRadiusAxis
                angle={30}
                domain={[0, 100]}
                tick={{ fill: '#94a3b8', fontSize: 10 }}
              />
              <Radar
                name="当前得分"
                dataKey="score"
                stroke="#0d9488"
                fill="#14b8a6"
                fillOpacity={0.32}
                strokeWidth={2.2}
              />
              <Tooltip />
            </RadarChart>
          </ResponsiveContainer>
        </div>

        <div className="space-y-2 sm:col-span-2">
          <div className="grid grid-cols-2 gap-1.5 text-xs">
            {data.map((d) => (
              <div
                key={d.metric}
                className="rounded-xl border border-slate-200/70 bg-slate-50/80 px-2.5 py-1.5"
              >
                <div className="text-[10.5px] font-medium text-slate-500">{d.metric}</div>
                <div className="tabular-nums text-base font-extrabold text-slate-950">{d.score}</div>
              </div>
            ))}
          </div>

          {criticSummary ? (
            <div className="rounded-xl border border-teal-200/80 bg-teal-50/60 p-2.5 text-[11px] leading-relaxed text-teal-950">
              <span className="inline-flex items-center gap-1 font-bold text-teal-800">
                <CheckCircle2 className="h-3 w-3" />
                Critic 评语：
              </span>
              {criticSummary}
            </div>
          ) : (
            <div className="rounded-xl border border-slate-200/70 bg-slate-50/70 p-2.5 text-[11px] text-slate-500">
              提交第 1 轮技术回答后，Critic 将实时刷新雷达图并联动数字人表情与评分门控。
            </div>
          )}

          {weakPoints.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {weakPoints.slice(0, 2).map((wp, i) => (
                <span
                  key={i}
                  className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10.5px] font-medium text-amber-900"
                >
                  <AlertTriangle className="h-3 w-3 shrink-0 text-amber-600" />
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
