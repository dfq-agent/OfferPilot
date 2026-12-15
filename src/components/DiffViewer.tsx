'use client';

import React, { useMemo, useState } from 'react';
import { diffChars } from 'diff';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Columns2,
  Eye,
  Rows2,
  Sparkles,
} from 'lucide-react';

export interface SuggestionItem {
  id: string;
  section: string;
  issue: string;
  severity: string;
  improvementTag?: string;
  expectedScoreGain?: string;
  beforeImpression?: string;
  afterImpression?: string;
  originalText: string;
  improvedText: string;
  rationale: string;
  interviewTrap?: string;
  accepted: boolean;
}

interface DiffViewerProps {
  suggestion: SuggestionItem;
  onToggleAccept: (id: string, nextAccepted: boolean) => Promise<void>;
}

export function DiffViewer({ suggestion, onToggleAccept }: DiffViewerProps) {
  const [viewMode, setViewMode] = useState<'split' | 'inline'>('split');
  const [saving, setSaving] = useState(false);

  const inlineParts = useMemo(
    () => diffChars(suggestion.originalText, suggestion.improvedText),
    [suggestion.originalText, suggestion.improvedText]
  );

  const handleToggle = async () => {
    setSaving(true);
    try {
      await onToggleAccept(suggestion.id, !suggestion.accepted);
    } finally {
      setSaving(false);
    }
  };

  const severityBadge =
    suggestion.severity === 'high'
      ? 'border-rose-400/35 bg-rose-500/15 text-rose-200'
      : suggestion.severity === 'medium'
      ? 'border-amber-400/35 bg-amber-500/15 text-amber-200'
      : 'border-white/15 bg-white/[0.06] text-slate-300';

  return (
    <div
      className={`studio-card overflow-hidden rounded-2xl transition-all ${
        suggestion.accepted
          ? 'border-emerald-400/45 shadow-[0_0_28px_-10px_rgba(16,185,129,0.4)]'
          : 'hover:border-white/20'
      }`}
    >
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-white/[0.07] bg-white/[0.03] px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-lg border border-cyan-400/30 bg-cyan-500/15 px-2.5 py-0.5 font-mono text-[10.5px] font-bold text-cyan-200">
            {suggestion.section}
          </span>
          <span className={`rounded-full border px-2 py-0.5 text-[10.5px] font-semibold ${severityBadge}`}>
            {suggestion.severity === 'high'
              ? '高优先级'
              : suggestion.severity === 'medium'
              ? '建议优化'
              : '润色'}
          </span>
          {suggestion.improvementTag && (
            <span className="rounded-full border border-indigo-400/30 bg-indigo-500/15 px-2 py-0.5 text-[10.5px] font-semibold text-indigo-200">
              {suggestion.improvementTag}
            </span>
          )}
          {suggestion.expectedScoreGain && (
            <span className="tabular-nums rounded-full border border-emerald-400/35 bg-emerald-500/15 px-2 py-0.5 font-mono text-[10.5px] font-bold text-emerald-300">
              {suggestion.expectedScoreGain}
            </span>
          )}
          <span className="text-xs font-semibold text-slate-100">{suggestion.issue}</span>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex rounded-lg border border-white/10 bg-black/40 p-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => setViewMode('split')}
              className={`flex items-center gap-1 rounded-md px-2 py-1 transition ${
                viewMode === 'split'
                  ? 'bg-white/15 font-semibold text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Columns2 className="h-3 w-3" />
              左右对照
            </button>
            <button
              type="button"
              onClick={() => setViewMode('inline')}
              className={`flex items-center gap-1 rounded-md px-2 py-1 transition ${
                viewMode === 'inline'
                  ? 'bg-white/15 font-semibold text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Rows2 className="h-3 w-3" />
              行内 Diff
            </button>
          </div>

          <button
            type="button"
            disabled={saving}
            onClick={handleToggle}
            className={`flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold transition ${
              suggestion.accepted
                ? 'bg-emerald-500 text-slate-950 shadow-[0_0_16px_rgba(16,185,129,0.45)] hover:bg-emerald-400'
                : 'border border-cyan-400/35 bg-cyan-500/15 text-cyan-200 hover:bg-cyan-500/25 hover:text-white'
            }`}
          >
            {suggestion.accepted ? (
              <>
                <CheckCircle2 className="h-3.5 w-3.5" />
                已采纳入库
              </>
            ) : (
              <>
                <Check className="h-3.5 w-3.5" />
                采纳改写
              </>
            )}
          </button>
        </div>
      </div>

      {/* Diff Body */}
      <div className="p-4">
        {viewMode === 'split' ? (
          <div className="grid gap-3 md:grid-cols-2">
            <div className="flex flex-col justify-between rounded-xl border border-rose-500/25 bg-rose-950/25 p-3.5">
              <div>
                <div className="mb-1.5 flex items-center gap-1.5 font-mono text-[10.5px] font-bold text-rose-300">
                  <span className="inline-flex h-4 w-4 items-center justify-center rounded bg-rose-500/25 text-rose-200">
                    -
                  </span>
                  BEFORE // 原简历表述
                </div>
                <p className="text-xs leading-relaxed text-rose-100/80 line-through decoration-rose-400/70">
                  {suggestion.originalText}
                </p>
              </div>
              {suggestion.beforeImpression && (
                <div className="mt-3 flex items-start gap-1.5 rounded-lg border border-rose-400/20 bg-black/35 px-2.5 py-2 text-[11px] leading-relaxed text-rose-200/90">
                  <Eye className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400" />
                  <span>
                    <strong className="font-semibold text-rose-200">面试官初筛：</strong>
                    {suggestion.beforeImpression}
                  </span>
                </div>
              )}
            </div>

            <div className="flex flex-col justify-between rounded-xl border border-emerald-500/30 bg-emerald-950/25 p-3.5">
              <div>
                <div className="mb-1.5 flex items-center gap-1.5 font-mono text-[10.5px] font-bold text-emerald-300">
                  <span className="inline-flex h-4 w-4 items-center justify-center rounded bg-emerald-500/25 text-emerald-200">
                    +
                  </span>
                  <Sparkles className="h-3 w-3" />
                  AFTER // STAR 升级改写版
                </div>
                <p className="text-xs leading-relaxed font-medium text-emerald-50">
                  {suggestion.improvedText}
                </p>
              </div>
              {suggestion.afterImpression && (
                <div className="mt-3 flex items-start gap-1.5 rounded-lg border border-emerald-400/25 bg-black/35 px-2.5 py-2 text-[11px] leading-relaxed text-emerald-200/95">
                  <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  <span>
                    <strong className="font-semibold text-emerald-200">改后印象：</strong>
                    {suggestion.afterImpression}
                  </span>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-white/10 bg-black/40 p-3.5 text-xs leading-relaxed">
            {inlineParts.map((part, idx) => (
              <span
                key={idx}
                className={
                  part.added
                    ? 'rounded bg-emerald-500/25 px-0.5 font-semibold text-emerald-200'
                    : part.removed
                    ? 'rounded bg-rose-500/25 px-0.5 text-rose-300 line-through'
                    : 'text-slate-300'
                }
              >
                {part.value}
              </span>
            ))}
          </div>
        )}

        <div className="mt-3 space-y-2 text-xs">
          <p className="leading-relaxed text-slate-300">
            <span className="font-bold text-white">修改逻辑：</span>
            {suggestion.rationale}
          </p>
          {suggestion.interviewTrap && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-400/30 bg-amber-500/10 px-3 py-2 text-[11px] leading-relaxed text-amber-100">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
              <span>
                <strong className="font-bold text-amber-300">改完防翻车（一面大概率追问）：</strong>
                {suggestion.interviewTrap}
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
