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
  size = 92,
  label = '初筛分',
}: ScoreRingProps) {
  const strokeWidth = 5;
  const radius = (size - strokeWidth * 2) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, score));
  const projected = projectedScore ? Math.max(clamped, Math.min(100, projectedScore)) : clamped;
  const offset = circumference - (clamped / 100) * circumference;
  const projectedOffset = circumference - (projected / 100) * circumference;
  const hasGain = projected > clamped;

  const strokeColor = clamped >= 80 ? '#34d399' : '#fafafa';

  return (
    <div
      className="relative inline-flex shrink-0 items-center justify-center"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#27272a"
          strokeWidth={strokeWidth}
        />
        {hasGain && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="#34d399"
            strokeOpacity={0.4}
            strokeWidth={strokeWidth}
            strokeDasharray={circumference}
            strokeDashoffset={projectedOffset}
            strokeLinecap="round"
            className="transition-all duration-500"
          />
        )}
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
          className="transition-all duration-500"
        />
      </svg>

      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="font-mono text-2xl font-bold tracking-tight text-white tabular-nums">
          {hasGain ? projected : clamped}
        </span>
        {hasGain ? (
          <span className="text-[10px] font-medium text-emerald-400 tabular-nums">
            +{projected - clamped}
          </span>
        ) : (
          <span className="text-[10px] text-zinc-500">{label}</span>
        )}
      </div>
    </div>
  );
}
