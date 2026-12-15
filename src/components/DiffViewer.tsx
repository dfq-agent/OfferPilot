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
      ? 'bg-rose-50 text-rose-700 border-rose-200/80'
      : suggestion.severity === 'medium'
      ? 'bg-amber-50 text-amber-800 border-amber-200/80'
      : 'bg-slate-100 text-slate-600 border-slate-200';

  return (
    <div
      className={`group overflow-hidden rounded-2xl border transition-all ${
        suggestion.accepted
          ? 'border-emerald-300/90 bg-white shadow-sm ring-2 ring-emerald-500/10'
          : 'border-slate-900/[0.08] bg-white shadow-2xs hover:border-slate-900/15'
      }`}
    >
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-100 bg-slate-50/70 px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-lg bg-slate-950 px-2.5 py-0.5 text-[11px] font-bold tracking-tight text-white">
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
            <span className="rounded-full border border-indigo-200/80 bg-indigo-50/80 px-2 py-0.5 text-[10.5px] font-semibold text-indigo-700">
              {suggestion.improvementTag}
            </span>
          )}
          {suggestion.expectedScoreGain && (
            <span className="tabular-nums rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10.5px] font-bold text-emerald-700">
              预计 {suggestion.expectedScoreGain}
            </span>
          )}
          <span className="text-xs font-semibold text-slate-800">{suggestion.issue}</span>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex rounded-lg border border-slate-200/90 bg-white p-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => setViewMode('split')}
              className={`flex items-center gap-1 rounded-md px-2 py-1 transition ${
                viewMode === 'split'
                  ? 'bg-slate-900 font-semibold text-white'
                  : 'text-slate-500 hover:text-slate-900'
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
                  ? 'bg-slate-900 font-semibold text-white'
                  : 'text-slate-500 hover:text-slate-900'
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
                ? 'bg-emerald-600 text-white shadow-xs hover:bg-emerald-700'
                : 'bg-slate-950 text-white hover:bg-blue-600'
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
            <div className="flex flex-col justify-between rounded-xl border border-rose-200/70 bg-rose-50/40 p-3.5">
              <div>
                <div className="mb-1.5 flex items-center gap-1.5 font-mono text-[10.5px] font-bold text-rose-700">
                  <span className="inline-flex h-4 w-4 items-center justify-center rounded bg-rose-200/80 text-rose-800">
                    -
                  </span>
                  原简历表述
                </div>
                <p className="text-xs leading-relaxed text-rose-950/90 line-through decoration-rose-400/70">
                  {suggestion.originalText}
                </p>
              </div>
              {suggestion.beforeImpression && (
                <div className="mt-3 flex items-start gap-1.5 rounded-lg border border-rose-200/60 bg-white/90 px-2.5 py-2 text-[11px] leading-relaxed text-rose-900">
                  <Eye className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-500" />
                  <span>
                    <strong className="font-semibold">面试官初筛：</strong>
                    {suggestion.beforeImpression}
                  </span>
                </div>
              )}
            </div>

            <div className="flex flex-col justify-between rounded-xl border border-emerald-200/80 bg-emerald-50/45 p-3.5">
              <div>
                <div className="mb-1.5 flex items-center gap-1.5 font-mono text-[10.5px] font-bold text-emerald-700">
                  <span className="inline-flex h-4 w-4 items-center justify-center rounded bg-emerald-200/90 text-emerald-900">
                    +
                  </span>
                  <Sparkles className="h-3 w-3" />
                  STAR 升级改写版
                </div>
                <p className="text-xs leading-relaxed font-medium text-emerald-950">
                  {suggestion.improvedText}
                </p>
              </div>
              {suggestion.afterImpression && (
                <div className="mt-3 flex items-start gap-1.5 rounded-lg border border-emerald-200/70 bg-white/95 px-2.5 py-2 text-[11px] leading-relaxed text-emerald-900">
                  <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  <span>
                    <strong className="font-semibold">改后印象：</strong>
                    {suggestion.afterImpression}
                  </span>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 text-xs leading-relaxed">
            {inlineParts.map((part, idx) => (
              <span
                key={idx}
                className={
                  part.added
                    ? 'rounded bg-emerald-200/80 px-0.5 font-semibold text-emerald-950'
                    : part.removed
                    ? 'rounded bg-rose-200/80 px-0.5 text-rose-900 line-through'
                    : 'text-slate-700'
                }
              >
                {part.value}
              </span>
            ))}
          </div>
        )}

        <div className="mt-3 space-y-2 text-xs">
          <p className="leading-relaxed text-slate-600">
            <span className="font-bold text-slate-900">修改逻辑：</span>
            {suggestion.rationale}
          </p>
          {suggestion.interviewTrap && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-200/90 bg-amber-50/75 px-3 py-2 text-[11px] leading-relaxed text-amber-950">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
              <span>
                <strong className="font-bold">改完防翻车（一面大概率追问）：</strong>
                {suggestion.interviewTrap}
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
