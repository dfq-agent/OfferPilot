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
    <div className="minimal-card rounded-2xl p-4">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-xs font-medium text-zinc-300">四维能力评估</h3>
        <span className="font-mono text-xs text-zinc-400">
          均分 {avg} · 第 {roundCount} 轮
        </span>
      </div>

      <div className="h-48 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <RadarChart cx="50%" cy="50%" outerRadius="70%" data={data}>
            <PolarGrid stroke="#27272a" />
            <PolarAngleAxis
              dataKey="metric"
              tick={{ fill: '#a1a1aa', fontSize: 11 }}
            />
            <PolarRadiusAxis
              angle={30}
              domain={[0, 100]}
              tick={{ fill: '#52525b', fontSize: 9 }}
              axisLine={false}
            />
            <Radar
              name="得分"
              dataKey="score"
              stroke="#e4e4e7"
              fill="#e4e4e7"
              fillOpacity={0.18}
              strokeWidth={1.8}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: '#111114',
                border: '1px solid #27272a',
                borderRadius: '8px',
                fontSize: '12px',
                color: '#fafafa',
              }}
            />
          </RadarChart>
        </ResponsiveContainer>
      </div>

      <div className="mt-2 grid grid-cols-4 gap-1.5 text-center">
        {data.map((d) => (
          <div key={d.metric} className="rounded-lg bg-zinc-950/70 py-2">
            <div className="text-[10px] text-zinc-500">{d.metric}</div>
            <div className="mt-0.5 font-mono text-sm font-semibold text-zinc-100">
              {d.score}
            </div>
          </div>
        ))}
      </div>

      {criticSummary && (
        <p className="mt-3 rounded-lg bg-zinc-950/70 px-3 py-2 text-[11px] leading-relaxed text-zinc-400">
          {criticSummary}
        </p>
      )}

      {weakPoints.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {weakPoints.slice(0, 2).map((wp, i) => (
            <span
              key={i}
              className="rounded-md border border-zinc-800 bg-zinc-900 px-2 py-0.5 text-[10px] text-amber-300/90"
            >
              薄弱：{wp}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
