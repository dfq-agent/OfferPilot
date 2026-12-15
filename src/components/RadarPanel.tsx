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
    { metric: '表达清晰度', score: radar.clarity, fullMark: 100 },
  ];

  const avg = Math.round(
    (radar.depth + radar.principle + radar.edgeCase + radar.clarity) / 4
  );

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
      <div className="mb-2 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-teal-600" />
          <h3 className="text-sm font-bold text-slate-900">
            后台评分官 Critic · 实时 4 维雷达图
          </h3>
        </div>
        <span className="rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-bold text-teal-700">
          综合 {avg} 分 · 第 {roundCount} 轮
        </span>
      </div>

      <div className="grid items-center gap-2 sm:grid-cols-5">
        <div className="h-48 sm:col-span-3">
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
                fillOpacity={0.35}
                strokeWidth={2}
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
                className="rounded-lg border border-slate-100 bg-slate-50 px-2.5 py-1.5"
              >
                <div className="text-[11px] text-slate-500">{d.metric}</div>
                <div className="text-sm font-bold text-slate-900">{d.score}</div>
              </div>
            ))}
          </div>

          {criticSummary ? (
            <div className="rounded-lg border border-teal-200/80 bg-teal-50/60 p-2.5 text-xs text-teal-900">
              <span className="font-semibold">Critic 评语：</span>
              {criticSummary}
            </div>
          ) : (
            <div className="rounded-lg bg-slate-50 p-2.5 text-xs text-slate-500">
              回答第 1 题后，后台 Critic Agent 将实时量化评估并刷新雷达图。
            </div>
          )}

          {weakPoints.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {weakPoints.slice(0, 2).map((wp, i) => (
                <span
                  key={i}
                  className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] text-amber-800"
                >
                  <AlertTriangle className="h-3 w-3 shrink-0" />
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
