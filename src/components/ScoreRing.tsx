'use client';

import React from 'react';

interface ScoreRingProps {
  score: number;
  projectedScore?: number;
  size?: number;
  label?: string;
}

export function ScoreRing({
  score,
  projectedScore,
  size = 104,
  label = '初筛评估',
}: ScoreRingProps) {
  const strokeWidth = 7;
  const radius = (size - strokeWidth * 2) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, score));
  const projected = projectedScore ? Math.max(clamped, Math.min(100, projectedScore)) : clamped;
  const offset = circumference - (clamped / 100) * circumference;
  const projectedOffset = circumference - (projected / 100) * circumference;
  const hasGain = projected > clamped;

  const strokeColor =
    clamped >= 80 ? '#34d399' : clamped >= 68 ? '#38bdf8' : '#fbbf24';

  return (
    <div
      className="relative inline-flex shrink-0 items-center justify-center"
      style={{ width: size, height: size }}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90"
      >
        <defs>
          <filter id="scoreGlow" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="2.8" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
        {/* Background track */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="rgba(255,255,255,0.08)"
          strokeWidth={strokeWidth}
        />
        {/* Projected gain halo arc */}
        {hasGain && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="#34d399"
            strokeOpacity={0.35}
            strokeWidth={strokeWidth}
            strokeDasharray={circumference}
            strokeDashoffset={projectedOffset}
            strokeLinecap="round"
            className="transition-all duration-700 ease-out"
          />
        )}
        {/* Primary score arc */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={strokeColor}
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          filter="url(#scoreGlow)"
          className="transition-all duration-700 ease-out"
        />
      </svg>

      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <div className="flex items-baseline gap-0.5 tabular-nums">
          <span className="text-2xl font-bold tracking-tight text-white">
            {hasGain ? projected : clamped}
          </span>
          <span className="text-[10px] font-medium text-slate-500">/100</span>
        </div>
        {hasGain ? (
          <span className="mt-0.5 rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300 tabular-nums">
            +{projected - clamped} 预估
          </span>
        ) : (
          <span className="mt-0.5 text-[10px] font-medium tracking-wider text-slate-400">
            {label}
          </span>
        )}
      </div>
    </div>
  );
}
