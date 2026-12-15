'use client';

import React, { useMemo, useState } from 'react';
import { diffChars } from 'diff';
import { Check, CheckCircle2, Columns2, Rows2, Sparkles } from 'lucide-react';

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
      ? 'bg-rose-50 text-rose-700 border-rose-200'
      : suggestion.severity === 'medium'
      ? 'bg-amber-50 text-amber-700 border-amber-200'
      : 'bg-slate-100 text-slate-600 border-slate-200';

  return (
    <div
      className={`rounded-xl border transition ${
        suggestion.accepted
          ? 'border-emerald-300 bg-emerald-50/30 shadow-xs'
          : 'border-slate-200 bg-white shadow-2xs'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-md bg-slate-900 px-2 py-0.5 text-xs font-semibold text-white">
            {suggestion.section}
          </span>
          <span className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${severityBadge}`}>
            {suggestion.severity === 'high'
              ? '高优先级修改'
              : suggestion.severity === 'medium'
              ? '建议优化'
              : '润色'}
          </span>
          {suggestion.improvementTag && (
            <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700">
              {suggestion.improvementTag}
            </span>
          )}
          {suggestion.expectedScoreGain && (
            <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
              预计 {suggestion.expectedScoreGain}
            </span>
          )}
          <span className="text-xs font-medium text-slate-700">{suggestion.issue}</span>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => setViewMode('split')}
              className={`flex items-center gap-1 rounded-md px-2 py-1 ${
                viewMode === 'split' ? 'bg-white font-semibold text-slate-900 shadow-2xs' : 'text-slate-500'
              }`}
            >
              <Columns2 className="h-3 w-3" />
              左右对照
            </button>
            <button
              type="button"
              onClick={() => setViewMode('inline')}
              className={`flex items-center gap-1 rounded-md px-2 py-1 ${
                viewMode === 'inline' ? 'bg-white font-semibold text-slate-900 shadow-2xs' : 'text-slate-500'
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
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              suggestion.accepted
                ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                : 'border border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100'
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

      <div className="p-4">
        {viewMode === 'split' ? (
          <div className="grid gap-3 md:grid-cols-2">
            <div className="flex flex-col justify-between rounded-lg border border-rose-200/80 bg-rose-50/50 p-3">
              <div>
                <div className="mb-1.5 text-[11px] font-semibold text-rose-700">
                  原简历表述（待改进）
                </div>
                <p className="text-xs leading-relaxed text-rose-950/90 line-through decoration-rose-400/70">
                  {suggestion.originalText}
                </p>
              </div>
              {suggestion.beforeImpression && (
                <div className="mt-2.5 rounded-md border border-rose-200/70 bg-white/80 px-2.5 py-1.5 text-[11px] text-rose-800">
                  <span className="font-semibold">面试官初筛印象：</span>
                  {suggestion.beforeImpression}
                </div>
              )}
            </div>
            <div className="flex flex-col justify-between rounded-lg border border-emerald-200/90 bg-emerald-50/55 p-3">
              <div>
                <div className="mb-1.5 flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                  <Sparkles className="h-3 w-3" />
                  STAR 法则改写版（面试好讲）
                </div>
                <p className="text-xs leading-relaxed font-medium text-emerald-950">
                  {suggestion.improvedText}
                </p>
              </div>
              {suggestion.afterImpression && (
                <div className="mt-2.5 rounded-md border border-emerald-200/80 bg-white/85 px-2.5 py-1.5 text-[11px] text-emerald-800">
                  <span className="font-semibold">改后初筛印象：</span>
                  {suggestion.afterImpression}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed">
            {inlineParts.map((part, idx) => (
              <span
                key={idx}
                className={
                  part.added
                    ? 'rounded bg-emerald-200/80 px-0.5 font-medium text-emerald-950'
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

        <div className="mt-2.5 space-y-1.5 text-xs">
          <p className="text-slate-600">
            <span className="font-semibold text-slate-800">为什么改后更好：</span>
            {suggestion.rationale}
          </p>
          {suggestion.interviewTrap && (
            <div className="rounded-lg border border-amber-200/90 bg-amber-50/70 px-3 py-2 text-[11px] text-amber-900">
              <span className="font-bold">⚠️ 改完防翻车（面试官必问）：</span>
              {suggestion.interviewTrap}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
