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
import { useWorkspace } from '@/components/WorkspaceProvider';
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
  const { theme } = useWorkspace();
  const isDark = theme === 'dark';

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
    <div className="minimal-card rounded-2xl p-5">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white">四维能力评估</h3>
        <span className="rounded-lg bg-blue-50 px-2.5 py-1 font-mono text-xs font-bold text-blue-700 dark:bg-blue-500/20 dark:text-blue-200">
          均分 {avg} · 第 {roundCount} 轮
        </span>
      </div>

      <div className="h-52 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <RadarChart cx="50%" cy="50%" outerRadius="70%" data={data}>
            <PolarGrid stroke={isDark ? '#334155' : '#cbd5e1'} />
            <PolarAngleAxis
              dataKey="metric"
              tick={{ fill: isDark ? '#cbd5e1' : '#334155', fontSize: 12, fontWeight: 600 }}
            />
            <PolarRadiusAxis
              angle={30}
              domain={[0, 100]}
              tick={{ fill: isDark ? '#64748b' : '#94a3b8', fontSize: 10 }}
              axisLine={false}
            />
            <Radar
              name="得分"
              dataKey="score"
              stroke={isDark ? '#60a5fa' : '#2563eb'}
              fill={isDark ? '#60a5fa' : '#2563eb'}
              fillOpacity={0.22}
              strokeWidth={2}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: isDark ? '#0f172a' : '#ffffff',
                border: isDark ? '1px solid #334155' : '1px solid #e2e8f0',
                borderRadius: '10px',
                fontSize: '12px',
                color: isDark ? '#f8fafc' : '#0f172a',
              }}
            />
          </RadarChart>
        </ResponsiveContainer>
      </div>

      <div className="mt-2 grid grid-cols-4 gap-2 text-center">
        {data.map((d) => (
          <div
            key={d.metric}
            className="rounded-xl border border-slate-200 bg-slate-50 py-2.5 dark:border-slate-800 dark:bg-slate-900/70"
          >
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{d.metric}</div>
            <div className="mt-0.5 font-mono text-base font-bold text-slate-900 dark:text-white">
              {d.score}
            </div>
          </div>
        ))}
      </div>

      {criticSummary && (
        <p className="mt-3.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs leading-relaxed text-slate-700 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-300">
          {criticSummary}
        </p>
      )}

      {weakPoints.length > 0 && (
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {weakPoints.slice(0, 3).map((wp, i) => (
            <span
              key={i}
              className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300"
            >
              薄弱：{wp}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
