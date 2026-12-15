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
import { Activity, AlertTriangle } from 'lucide-react';
import type { RadarScore } from '@/lib/agents/interview-graph';

interface RadarPanelProps {
  radar: RadarScore;
  criticSummary?: string;
  weakPoints?: string[];
  roundCount: number;
}

export function RadarPanel({
  radar,
  criticSummary,
  weakPoints = [],
  roundCount,
}: RadarPanelProps) {
  const data = [
    { metric: '技术深度', score: radar.depth, fullMark: 100 },
    { metric: '原理理解', score: radar.principle, fullMark: 100 },
    { metric: '边界意识', score: radar.edgeCase, fullMark: 100 },
    { metric: '表达清晰', score: radar.clarity, fullMark: 100 },
  ];

  const avg = Math.round(
    (radar.depth + radar.principle + radar.edgeCase + radar.clarity) / 4
  );

  return (
    <div className="studio-card rounded-2xl p-4">
      <div className="mb-2 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-sky-400" />
          <h3 className="text-xs font-semibold tracking-wide text-slate-200">
            后台评分官 Critic · 实时 4 维雷达
          </h3>
        </div>
        <span className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-sky-300">
          AVG {avg} · R{roundCount}
        </span>
      </div>

      <div className="grid items-center gap-3 sm:grid-cols-12">
        <div className="h-44 sm:col-span-6">
          <ResponsiveContainer width="100%" height="100%">
            <RadarChart cx="50%" cy="50%" outerRadius="70%" data={data}>
              <PolarGrid stroke="rgba(148,163,184,0.16)" />
              <PolarAngleAxis
                dataKey="metric"
                tick={{ fill: '#94a3b8', fontSize: 11, fontWeight: 500 }}
              />
              <PolarRadiusAxis
                angle={30}
                domain={[0, 100]}
                tick={{ fill: '#475569', fontSize: 9 }}
                axisLine={false}
              />
              <Radar
                name="当前得分"
                dataKey="score"
                stroke="#38bdf8"
                fill="#38bdf8"
                fillOpacity={0.22}
                strokeWidth={2}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0b1120',
                  border: '1px solid rgba(255,255,255,0.12)',
                  borderRadius: '10px',
                  fontSize: '12px',
                  color: '#f8fafc',
                }}
              />
            </RadarChart>
          </ResponsiveContainer>
        </div>

        <div className="space-y-2 sm:col-span-6">
          <div className="grid grid-cols-2 gap-1.5">
            {data.map((d) => (
              <div
                key={d.metric}
                className="rounded-xl border border-white/[0.07] bg-white/[0.03] px-3 py-2"
              >
                <div className="text-[10px] text-slate-400">{d.metric}</div>
                <div className="mt-0.5 font-mono text-base font-bold text-white tabular-nums">
                  {d.score}
                </div>
              </div>
            ))}
          </div>

          {criticSummary ? (
            <div className="rounded-xl border border-white/[0.08] bg-black/30 px-3 py-2 text-[11px] leading-relaxed text-slate-300">
              <span className="font-semibold text-sky-300">评语：</span>
              {criticSummary}
            </div>
          ) : (
            <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2 text-[11px] text-slate-500">
              作答第 1 题后，Critic 将实时量化评估并同步驱动数字人表情。
            </div>
          )}

          {weakPoints.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {weakPoints.slice(0, 2).map((wp, i) => (
                <span
                  key={i}
                  className="inline-flex items-center gap-1 rounded-md border border-amber-400/20 bg-amber-500/10 px-2 py-0.5 text-[10px] text-amber-200"
                >
                  <AlertTriangle className="h-2.5 w-2.5 shrink-0 text-amber-400" />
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
