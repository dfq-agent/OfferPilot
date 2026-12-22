'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Download,
  Printer,
  X,
} from 'lucide-react';
import type { SuggestionItem } from '@/components/DiffViewer';
import { ScoreRing } from '@/components/ScoreRing';
import {
  applyAcceptedSuggestions,
  estimateUpgradedScore,
  extractPlaceholders,
} from '@/lib/resume-merge';

interface ResumeExportModalProps {
  open: boolean;
  onClose: () => void;
  targetRole: string;
  baseScore: number;
  rawResume: string;
  suggestions: SuggestionItem[];
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildPrintableResumeHtml(resumeText: string, targetRole: string): string {
  const lines = resumeText.split('\n');
  const htmlBlocks: string[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;

    if (i === 0) {
      htmlBlocks.push(`<h1 class="resume-title">${escapeHtml(line)}</h1>`);
    } else if (/^(【[^】]+】|##?\s+.+)$/.test(line)) {
      const cleanHeading = line.replace(/^##?\s+/, '').replace(/^【|】$/g, '');
      htmlBlocks.push(`<h2 class="section-heading">${escapeHtml(cleanHeading)}</h2>`);
    } else if (/^[-•*·]\s*/.test(line)) {
      htmlBlocks.push(
        `<div class="bullet-item"><span class="bullet-dot">•</span><span>${escapeHtml(
          line.replace(/^[-•*·]\s*/, '')
        )}</span></div>`
      );
    } else if (/^\d+[.、]\s+/.test(line)) {
      htmlBlocks.push(`<h3 class="project-heading">${escapeHtml(line)}</h3>`);
    } else {
      htmlBlocks.push(`<p class="body-line">${escapeHtml(line)}</p>`);
    }
  }

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <title>优化版简历 - ${escapeHtml(targetRole)}</title>
  <style>
    @page { size: A4; margin: 11.5mm 15mm; }
    * { box-sizing: border-box; }
    body {
      font-family: "SimSun", "Songti SC", "Microsoft YaHei", "PingFang SC", -apple-system, serif;
      color: #111111;
      font-size: 9.8pt;
      line-height: 1.48;
      margin: 0;
      padding: 0;
      background: #ffffff;
    }
    .sheet { max-width: 790px; margin: 0 auto; }
    .resume-title {
      font-family: "SimHei", "Microsoft YaHei", sans-serif;
      font-size: 14.5pt;
      font-weight: 700;
      color: #000000;
      margin: 0 0 6px 0;
      padding-bottom: 5px;
      border-bottom: 1.2pt solid #111111;
    }
    .section-heading {
      font-family: "SimHei", "Microsoft YaHei", sans-serif;
      font-size: 11pt;
      font-weight: 700;
      color: #000000;
      margin: 11px 0 4px 0;
      padding-bottom: 2px;
      border-bottom: 0.75pt solid #222222;
    }
    .project-heading {
      font-family: "SimHei", "Microsoft YaHei", sans-serif;
      font-size: 10pt;
      font-weight: 700;
      color: #000000;
      margin: 7px 0 3px 0;
    }
    .body-line { margin: 2.5px 0; color: #18181b; }
    .bullet-item { display: flex; gap: 6px; margin: 2.5px 0; color: #18181b; }
    .bullet-dot { color: #111111; font-weight: 700; }
    @media screen {
      body { padding: 24px; background: #e9edf2; }
      .sheet { background: #fff; padding: 28px 34px; border-radius: 6px; box-shadow: 0 6px 24px rgba(15,23,42,0.1); }
    }
  </style>
</head>
<body>
  <div class="sheet">${htmlBlocks.join('\n    ')}</div>
  <script>window.onload = function() { setTimeout(function() { window.print(); }, 250); };</script>
</body>
</html>`;
}

export function ResumeExportModal({
  open,
  onClose,
  targetRole,
  baseScore,
  rawResume,
  suggestions,
}: ResumeExportModalProps) {
  const mergeResult = useMemo(
    () => applyAcceptedSuggestions(rawResume, suggestions),
    [rawResume, suggestions]
  );

  const acceptedCount = useMemo(
    () => suggestions.filter((s) => s.accepted).length,
    [suggestions]
  );

  const upgradedScore = useMemo(
    () => estimateUpgradedScore(baseScore, suggestions),
    [baseScore, suggestions]
  );

  const placeholders = useMemo(
    () => extractPlaceholders(mergeResult.mergedText),
    [mergeResult.mergedText]
  );

  const [placeholderValues, setPlaceholderValues] = useState<Record<string, string>>({});
  const [manualDraft, setManualDraft] = useState<string>('');
  const [hasManualEdit, setHasManualEdit] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (open) {
      setHasManualEdit(false);
      setManualDraft(mergeResult.mergedText);
    }
  }, [open, mergeResult.mergedText]);

  const filledResumeText = useMemo(() => {
    if (hasManualEdit) return manualDraft;
    let out = mergeResult.mergedText;
    for (const ph of placeholders) {
      const val = placeholderValues[ph]?.trim();
      if (val) out = out.split(ph).join(val);
    }
    return out;
  }, [hasManualEdit, manualDraft, mergeResult.mergedText, placeholders, placeholderValues]);

  if (!open) return null;

  const remainingPlaceholders = extractPlaceholders(filledResumeText);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(filledResumeText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownloadMd = () => {
    const blob = new Blob([filledResumeText], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `优化版简历_${targetRole.replace(/[\\/:*?"<>|\s]+/g, '_')}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadHtml = () => {
    const editableHtml = buildPrintableResumeHtml(filledResumeText, targetRole)
      .replace('<div class="sheet">', '<div class="sheet" contenteditable="true">')
      .replace(/<script>[\s\S]*?<\/script>/, '');
    const blob = new Blob([editableHtml], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `优化版简历_${targetRole.replace(/[\\/:*?"<>|\s]+/g, '_')}.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handlePrintPdf = () => {
    const w = window.open('', '_blank', 'width=900,height=780');
    if (!w) {
      alert('浏览器拦截了新窗口，请允许弹窗后再打印 / 另存为 PDF');
      return;
    }
    w.document.open();
    w.document.write(buildPrintableResumeHtml(filledResumeText, targetRole));
    w.document.close();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="minimal-card flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl shadow-2xl">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-800 px-6 py-4">
          <div className="flex items-center gap-4">
            <ScoreRing score={baseScore} projectedScore={upgradedScore} size={60} label="预估" />
            <div>
              <h3 className="text-sm font-semibold text-white">新版简历预览与导出</h3>
              <p className="mt-0.5 text-xs text-zinc-400">
                {targetRole} · 已融合 {mergeResult.appliedCount}/{acceptedCount} 条已采纳改写
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-6">
          {acceptedCount === 0 && (
            <div className="rounded-xl bg-zinc-900 px-4 py-2.5 text-xs text-zinc-400">
              提示：尚未勾选「采纳改写」，当前为原始简历内容。
            </div>
          )}

          {mergeResult.unappliedSections.length > 0 && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-500/25 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              <div>
                有 {mergeResult.unappliedSections.length} 条改写未能自动定位（
                {mergeResult.unappliedSections.join('、')}），可在下方直接微调。
              </div>
            </div>
          )}

          {placeholders.length > 0 && (
            <div className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-4">
              <div className="mb-3 flex items-center justify-between text-xs">
                <span className="font-medium text-zinc-200">补全占位符（填完实时替换全文）</span>
                <span className="text-zinc-500">剩余 {remainingPlaceholders.length} 处</span>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {placeholders.map((ph) => (
                  <div key={ph} className="space-y-1">
                    <label className="block font-mono text-[11px] text-zinc-400">{ph}</label>
                    <input
                      type="text"
                      value={placeholderValues[ph] || ''}
                      onChange={(e) => {
                        setHasManualEdit(false);
                        setPlaceholderValues((prev) => ({ ...prev, [ph]: e.target.value }));
                      }}
                      placeholder={`输入真实内容替换 ${ph}`}
                      className="minimal-input w-full rounded-lg px-3 py-1.5 text-xs"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          <div>
            <div className="mb-1.5 flex items-center justify-between text-xs text-zinc-400">
              <span>完整新版简历（可直接编辑）</span>
              <span className="font-mono text-zinc-500">{filledResumeText.length} 字</span>
            </div>
            <textarea
              rows={14}
              value={filledResumeText}
              onChange={(e) => {
                setHasManualEdit(true);
                setManualDraft(e.target.value);
              }}
              className="minimal-input w-full rounded-xl p-4 font-mono text-xs leading-relaxed"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-800 bg-zinc-950/60 px-6 py-4">
          <div className="text-xs text-zinc-500">
            {remainingPlaceholders.length > 0
              ? `仍有 ${remainingPlaceholders.length} 处占位符待填写`
              : '已无占位符，可直接投递或打印为 A4 PDF'}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="minimal-btn-secondary inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium"
            >
              {copied ? (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                  已复制
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  复制纯文本
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleDownloadMd}
              className="minimal-btn-secondary inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium"
            >
              <Download className="h-3.5 w-3.5" />
              导出 MD
            </button>

            <button
              type="button"
              onClick={handleDownloadHtml}
              className="minimal-btn-secondary inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium"
            >
              <Download className="h-3.5 w-3.5" />
              导出可编辑 HTML
            </button>

            <button
              type="button"
              onClick={handlePrintPdf}
              className="minimal-btn-primary inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold"
            >
              <Printer className="h-3.5 w-3.5" />
              打印 / 另存 A4 PDF
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
