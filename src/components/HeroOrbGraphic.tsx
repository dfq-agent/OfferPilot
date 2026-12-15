'use client';

import React from 'react';

interface HeroOrbGraphicProps {
  compact?: boolean;
}

export function HeroOrbGraphic({ compact = false }: HeroOrbGraphicProps) {
  const dim = compact ? 220 : 280;
  return (
    <div
      className="relative mx-auto flex select-none items-center justify-center"
      style={{ width: dim, height: dim }}
      aria-hidden="true"
    >
      {/* Soft core ambient glow */}
      <div className="pointer-events-none absolute inset-6 rounded-full bg-sky-500/15 blur-2xl" />

      <svg
        viewBox="0 0 280 280"
        width={dim}
        height={dim}
        className="relative z-10 overflow-visible"
      >
        <defs>
          <radialGradient id="coreOrb" cx="50%" cy="45%" r="55%">
            <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.4" />
            <stop offset="55%" stopColor="#2563eb" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#0f172a" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="ringGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.8" />
            <stop offset="50%" stopColor="#818cf8" stopOpacity="0.25" />
            <stop offset="100%" stopColor="#34d399" stopOpacity="0.7" />
          </linearGradient>
        </defs>

        {/* Outer dashed precision orbit */}
        <g className="animate-orbit-slow">
          <circle
            cx="140"
            cy="140"
            r="116"
            fill="none"
            stroke="rgba(148,163,184,0.16)"
            strokeWidth="1"
            strokeDasharray="3 7"
          />
          <circle cx="140" cy="24" r="3.5" fill="#38bdf8" />
          <circle cx="256" cy="140" r="2.5" fill="#818cf8" />
        </g>

        {/* Middle active conduit ring */}
        <g className="animate-orbit-reverse">
          <circle
            cx="140"
            cy="140"
            r="84"
            fill="none"
            stroke="url(#ringGrad)"
            strokeWidth="1.25"
            strokeDasharray="48 16 14 20"
          />
          <circle cx="140" cy="56" r="3" fill="#34d399" />
          <circle cx="67" cy="182" r="3" fill="#38bdf8" />
        </g>

        {/* Inner radar ring */}
        <circle
          cx="140"
          cy="140"
          r="52"
          fill="url(#coreOrb)"
          stroke="rgba(56,189,248,0.28)"
          strokeWidth="1"
        />

        {/* Animated signal spokes to 4 Multi-Agent nodes */}
        <line x1="140" y1="140" x2="140" y2="34" stroke="rgba(56,189,248,0.3)" strokeWidth="1" className="animate-signal-flow" />
        <line x1="140" y1="140" x2="246" y2="140" stroke="rgba(129,140,248,0.3)" strokeWidth="1" className="animate-signal-flow" />
        <line x1="140" y1="140" x2="140" y2="246" stroke="rgba(52,211,153,0.3)" strokeWidth="1" className="animate-signal-flow" />
        <line x1="140" y1="140" x2="34" y2="140" stroke="rgba(56,189,248,0.3)" strokeWidth="1" className="animate-signal-flow" />

        {/* Center core node */}
        <circle cx="140" cy="140" r="22" fill="#0b1222" stroke="#38bdf8" strokeWidth="1.5" />
        <text
          x="140"
          y="137"
          textAnchor="middle"
          fill="#f8fafc"
          fontSize="9"
          fontWeight="700"
          letterSpacing="1"
        >
          GRAPH
        </text>
        <text
          x="140"
          y="149"
          textAnchor="middle"
          fill="#38bdf8"
          fontSize="7.5"
          fontWeight="600"
        >
          CORE
        </text>

        {/* 4 Satellite Agent Nodes */}
        {[
          { x: 140, y: 34, label: 'MCP', sub: '源码', color: '#38bdf8' },
          { x: 246, y: 140, label: 'CRITIC', sub: '评分', color: '#818cf8' },
          { x: 140, y: 246, label: 'GATE', sub: '≥70', color: '#34d399' },
          { x: 34, y: 140, label: 'AVATAR', sub: '数字人', color: '#38bdf8' },
        ].map((n) => (
          <g key={n.label}>
            <rect
              x={n.x - 28}
              y={n.y - 16}
              width="56"
              height="32"
              rx="10"
              fill="#0b1120"
              stroke={n.color}
              strokeOpacity="0.45"
              strokeWidth="1"
            />
            <text
              x={n.x}
              y={n.y - 1}
              textAnchor="middle"
              fill="#f8fafc"
              fontSize="8.5"
              fontWeight="700"
              letterSpacing="0.5"
            >
              {n.label}
            </text>
            <text
              x={n.x}
              y={n.y + 10}
              textAnchor="middle"
              fill="#94a3b8"
              fontSize="7.5"
            >
              {n.sub}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}
