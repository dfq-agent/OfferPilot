'use client';

import React, { useMemo, useState } from 'react';
import { diffChars } from 'diff';
import { AlertTriangle, Check, CheckCircle2, Columns2, Rows2 } from 'lucide-react';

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
      className={`overflow-hidden rounded-2xl border transition ${
        suggestion.accepted
          ? 'border-emerald-500/35 bg-[#111513]'
          : 'border-zinc-800 bg-[#111114]'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800/80 px-4 py-3">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="rounded bg-zinc-800 px-2 py-0.5 font-medium text-zinc-200">
            {suggestion.section}
          </span>
          {suggestion.expectedScoreGain && (
            <span className="font-mono text-[11px] text-emerald-400">
              {suggestion.expectedScoreGain}
            </span>
          )}
          <span className="text-zinc-400">{suggestion.issue}</span>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex rounded-lg border border-zinc-800 bg-zinc-950 p-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => setViewMode('split')}
              className={`flex items-center gap-1 rounded-md px-2 py-1 transition ${
                viewMode === 'split' ? 'bg-zinc-800 text-white' : 'text-zinc-500 hover:text-zinc-300'
              }`}
            >
              <Columns2 className="h-3 w-3" />
              对照
            </button>
            <button
              type="button"
              onClick={() => setViewMode('inline')}
              className={`flex items-center gap-1 rounded-md px-2 py-1 transition ${
                viewMode === 'inline' ? 'bg-zinc-800 text-white' : 'text-zinc-500 hover:text-zinc-300'
              }`}
            >
              <Rows2 className="h-3 w-3" />
              行内
            </button>
          </div>

          <button
            type="button"
            disabled={saving}
            onClick={handleToggle}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
              suggestion.accepted
                ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/35'
                : 'minimal-btn-primary'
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

      <div className="space-y-3 p-4">
        {viewMode === 'split' ? (
          <div className="grid gap-3 md:grid-cols-2">
            <div className="flex flex-col justify-between rounded-xl border border-zinc-800/80 bg-zinc-950/60 p-3.5">
              <div>
                <div className="mb-1.5 text-[11px] font-medium text-rose-400/80">原句</div>
                <p className="text-xs leading-relaxed text-zinc-400 line-through decoration-rose-400/45">
                  {suggestion.originalText}
                </p>
              </div>
              {suggestion.beforeImpression && (
                <div className="mt-3 border-t border-zinc-800/80 pt-2 text-[11px] leading-relaxed text-zinc-500">
                  初筛印象：{suggestion.beforeImpression}
                </div>
              )}
            </div>

            <div className="flex flex-col justify-between rounded-xl border border-emerald-500/20 bg-emerald-500/[0.03] p-3.5">
              <div>
                <div className="mb-1.5 text-[11px] font-medium text-emerald-400">改写建议</div>
                <p className="text-xs leading-relaxed text-zinc-100">
                  {suggestion.improvedText}
                </p>
              </div>
              {suggestion.afterImpression && (
                <div className="mt-3 border-t border-zinc-800/80 pt-2 text-[11px] leading-relaxed text-zinc-400">
                  改后印象：{suggestion.afterImpression}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-3.5 text-xs leading-relaxed">
            {inlineParts.map((part, idx) => (
              <span
                key={idx}
                className={
                  part.added
                    ? 'rounded bg-emerald-500/20 px-0.5 text-emerald-200'
                    : part.removed
                    ? 'rounded bg-rose-500/20 px-0.5 text-rose-300 line-through'
                    : 'text-zinc-300'
                }
              >
                {part.value}
              </span>
            ))}
          </div>
        )}

        <div className="space-y-2 text-xs">
          <p className="leading-relaxed text-zinc-400">
            <span className="text-zinc-200">修改原因：</span>
            {suggestion.rationale}
          </p>
          {suggestion.interviewTrap && (
            <div className="flex items-start gap-2 rounded-lg bg-zinc-900/90 px-3 py-2 text-[11px] leading-relaxed text-zinc-300">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
              <div>
                <span className="font-medium text-amber-300">面试官必问预警：</span>
                {suggestion.interviewTrap}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
