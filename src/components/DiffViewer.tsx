'use client';

import React, { useMemo, useState } from 'react';
import { diffChars } from 'diff';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Columns2,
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

  return (
    <div
      className={`overflow-hidden rounded-2xl border transition-all duration-200 ${
        suggestion.accepted
          ? 'border-emerald-400/35 bg-[#0c161c]/90 shadow-[0_0_24px_-12px_rgba(52,211,153,0.45)]'
          : 'border-white/[0.08] bg-[#0b101c]/90 hover:border-white/15'
      }`}
    >
      {/* Minimalist Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-md border border-white/10 bg-white/[0.06] px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-200">
            {suggestion.section}
          </span>
          {suggestion.expectedScoreGain && (
            <span className="rounded-md border border-emerald-400/25 bg-emerald-500/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-300">
              {suggestion.expectedScoreGain}
            </span>
          )}
          {suggestion.improvementTag && (
            <span className="text-[11px] text-sky-300/90">· {suggestion.improvementTag}</span>
          )}
          <span className="text-xs text-slate-300">{suggestion.issue}</span>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex rounded-lg border border-white/[0.08] bg-black/40 p-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => setViewMode('split')}
              className={`flex items-center gap-1 rounded-md px-2 py-1 transition ${
                viewMode === 'split'
                  ? 'bg-white/10 font-medium text-white'
                  : 'text-slate-500 hover:text-slate-300'
              }`}
            >
              <Columns2 className="h-3 w-3" />
              对照
            </button>
            <button
              type="button"
              onClick={() => setViewMode('inline')}
              className={`flex items-center gap-1 rounded-md px-2 py-1 transition ${
                viewMode === 'inline'
                  ? 'bg-white/10 font-medium text-white'
                  : 'text-slate-500 hover:text-slate-300'
              }`}
            >
              <Rows2 className="h-3 w-3" />
              Diff
            </button>
          </div>

          <button
            type="button"
            disabled={saving}
            onClick={handleToggle}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              suggestion.accepted
                ? 'border border-emerald-400/40 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30'
                : 'border border-sky-400/30 bg-sky-500/15 text-sky-200 hover:bg-sky-500/25'
            }`}
          >
            {suggestion.accepted ? (
              <>
                <CheckCircle2 className="h-3.5 w-3.5" />
                已采纳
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

      {/* Clean Dark Diff Body */}
      <div className="space-y-3 p-4">
        {viewMode === 'split' ? (
          <div className="grid gap-3 md:grid-cols-2">
            <div className="flex flex-col justify-between rounded-xl border border-rose-500/20 bg-rose-500/[0.04] p-3.5">
              <div>
                <div className="mb-1.5 font-mono text-[10px] font-semibold tracking-wider text-rose-300/80 uppercase">
                  — BEFORE · 原句
                </div>
                <p className="text-xs leading-relaxed text-slate-300/80 line-through decoration-rose-400/50">
                  {suggestion.originalText}
                </p>
              </div>
              {suggestion.beforeImpression && (
                <div className="mt-3 border-t border-white/[0.06] pt-2 text-[11px] leading-relaxed text-slate-400">
                  <span className="font-medium text-slate-300">初筛印象：</span>
                  {suggestion.beforeImpression}
                </div>
              )}
            </div>

            <div className="flex flex-col justify-between rounded-xl border border-emerald-500/25 bg-emerald-500/[0.05] p-3.5">
              <div>
                <div className="mb-1.5 flex items-center gap-1 font-mono text-[10px] font-semibold tracking-wider text-emerald-300 uppercase">
                  <Sparkles className="h-3 w-3" />
                  + AFTER · STAR 升级版
                </div>
                <p className="text-xs leading-relaxed font-medium text-slate-100">
                  {suggestion.improvedText}
                </p>
              </div>
              {suggestion.afterImpression && (
                <div className="mt-3 border-t border-white/[0.06] pt-2 text-[11px] leading-relaxed text-slate-300">
                  <span className="font-medium text-emerald-300">改后印象：</span>
                  {suggestion.afterImpression}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-white/[0.08] bg-black/40 p-3.5 text-xs leading-relaxed">
            {inlineParts.map((part, idx) => (
              <span
                key={idx}
                className={
                  part.added
                    ? 'rounded bg-emerald-500/20 px-0.5 text-emerald-200'
                    : part.removed
                    ? 'rounded bg-rose-500/20 px-0.5 text-rose-300 line-through'
                    : 'text-slate-300'
                }
              >
                {part.value}
              </span>
            ))}
          </div>
        )}

        {/* Crisp Rationale + Interview Trap Footer */}
        <div className="space-y-2 pt-0.5 text-xs">
          <p className="leading-relaxed text-slate-400">
            <span className="font-medium text-slate-200">改写逻辑：</span>
            {suggestion.rationale}
          </p>
          {suggestion.interviewTrap && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-400/20 bg-amber-500/[0.06] px-3 py-2 text-[11px] leading-relaxed text-amber-200/90">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
              <div>
                <span className="font-semibold text-amber-300">防翻车追问预警：</span>
                {suggestion.interviewTrap}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
