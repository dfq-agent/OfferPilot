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
        <h3 className="text-sm font-bold text-[#14261E] dark:text-white">四维能力评估</h3>
        <span className="rounded-lg bg-[#EBF4F0] px-2.5 py-1 font-mono text-xs font-bold text-[#0F3D2E] dark:bg-[#1F7A5C]/25 dark:text-[#9DE0C3]">
          均分 {avg} · 第 {roundCount} 轮
        </span>
      </div>

      <div className="h-52 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <RadarChart cx="50%" cy="50%" outerRadius="70%" data={data}>
            <PolarGrid stroke={isDark ? '#20362F' : '#dcd9ce'} />
            <PolarAngleAxis
              dataKey="metric"
              tick={{ fill: isDark ? '#c5d4cd' : '#3d5248', fontSize: 12, fontWeight: 600 }}
            />
            <PolarRadiusAxis
              angle={30}
              domain={[0, 100]}
              tick={{ fill: isDark ? '#65786e' : '#96a69e', fontSize: 10 }}
              axisLine={false}
            />
            <Radar
              name="得分"
              dataKey="score"
              stroke={isDark ? '#42b88d' : '#0f3d2e'}
              fill={isDark ? '#42b88d' : '#0f3d2e'}
              fillOpacity={0.22}
              strokeWidth={2}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: isDark ? '#121e1a' : '#ffffff',
                border: isDark ? '1px solid #20362f' : '1px solid #e5e3da',
                borderRadius: '10px',
                fontSize: '12px',
                color: isDark ? '#f1f5f3' : '#14261e',
              }}
            />
          </RadarChart>
        </ResponsiveContainer>
      </div>

      <div className="mt-2 grid grid-cols-4 gap-2 text-center">
        {data.map((d) => (
          <div
            key={d.metric}
            className="rounded-xl border border-[#E5E3DA] bg-[#F7F6F1] py-2.5 dark:border-[#20362F] dark:bg-[#182823]"
          >
            <div className="text-[11px] font-medium text-[#65786E] dark:text-[#889E94]">{d.metric}</div>
            <div className="mt-0.5 font-mono text-base font-bold text-[#14261E] dark:text-white">
              {d.score}
            </div>
          </div>
        ))}
      </div>

      {criticSummary && (
        <p className="mt-3.5 rounded-xl border border-[#E5E3DA] bg-[#F7F6F1] px-3.5 py-2.5 text-xs leading-relaxed text-[#3D5248] dark:border-[#20362F] dark:bg-[#182823] dark:text-[#C5D4CD]">
          {criticSummary}
        </p>
      )}

      {weakPoints.length > 0 && (
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {weakPoints.slice(0, 3).map((wp, i) => (
            <span
              key={i}
              className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300"
            >
              薄弱：{wp}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
