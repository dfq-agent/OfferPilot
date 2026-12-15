'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Download,
  FileText,
  Printer,
  Sparkles,
  X,
} from 'lucide-react';
import type { SuggestionItem } from '@/components/DiffViewer';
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
    @page { size: A4; margin: 13mm 15mm; }
    * { box-sizing: border-box; }
    body {
      font-family: "Microsoft YaHei", "PingFang SC", "Noto Sans SC", -apple-system, sans-serif;
      color: #0f172a;
      font-size: 10.2pt;
      line-height: 1.52;
      margin: 0;
      padding: 0;
      background: #ffffff;
    }
    .sheet {
      max-width: 790px;
      margin: 0 auto;
    }
    .resume-title {
      font-size: 14pt;
      font-weight: 700;
      color: #0f172a;
      margin: 0 0 6px 0;
      padding-bottom: 6px;
      border-bottom: 2px solid #1e3a8a;
    }
    .section-heading {
      font-size: 11pt;
      font-weight: 700;
      color: #1e3a8a;
      margin: 12px 0 5px 0;
      padding-bottom: 3px;
      border-bottom: 1px solid #cbd5e1;
      letter-spacing: 0.4px;
    }
    .project-heading {
      font-size: 10.3pt;
      font-weight: 700;
      color: #0f172a;
      margin: 8px 0 3px 0;
    }
    .body-line {
      margin: 3px 0;
      color: #1e293b;
    }
    .bullet-item {
      display: flex;
      gap: 6px;
      margin: 3px 0;
      color: #1e293b;
    }
    .bullet-dot {
      color: #2563eb;
      font-weight: 700;
    }
    @media screen {
      body { padding: 24px; background: #f1f5f9; }
      .sheet { background: #fff; padding: 28px 34px; border-radius: 8px; box-shadow: 0 4px 20px rgba(15,23,42,0.08); }
    }
  </style>
</head>
<body>
  <div class="sheet">
    ${htmlBlocks.join('\n    ')}
  </div>
  <script>
    window.onload = function() { setTimeout(function() { window.print(); }, 250); };
  </script>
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

  // 每次弹窗打开或合并结果变化时重置为最新合并内容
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
      if (val) {
        out = out.split(ph).join(val);
      }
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

  const handlePrintPdf = () => {
    const w = window.open('', '_blank', 'width=900,height=780');
    if (!w) {
      alert('浏览器拦截了新窗口，请允许弹窗后再点击排版打印 / 另存为 PDF');
      return;
    }
    w.document.open();
    w.document.write(buildPrintableResumeHtml(filledResumeText, targetRole));
    w.document.close();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md">
      <div className="studio-card animate-fade-up flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-white/12 text-slate-100 shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] bg-white/[0.03] px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-cyan-400/30 bg-cyan-500/15 text-cyan-300">
              <FileText className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">
                新版简历预览、填空与导出（{targetRole}）
              </h3>
              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                <span>
                  初筛预估分：
                  <strong className="tabular-nums text-white">{baseScore}</strong>
                  {upgradedScore > baseScore && (
                    <>
                      {' → '}
                      <strong className="tabular-nums text-emerald-300">{upgradedScore} 分</strong>
                    </>
                  )}
                </span>
                <span>·</span>
                <span>
                  已自动融合{' '}
                  <strong className="tabular-nums text-cyan-300">
                    {mergeResult.appliedCount}/{acceptedCount}
                  </strong>{' '}
                  条已采纳改写
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {acceptedCount === 0 && (
            <div className="rounded-xl border border-cyan-400/25 bg-cyan-500/10 px-3.5 py-2.5 text-xs text-cyan-100">
              提示：你还没有勾选「采纳改写」卡片，当前展示的是原始简历文本。回到卡片点击「采纳改写」后，改写版会自动精准融合到下方简历中。
            </div>
          )}

          {mergeResult.unappliedSections.length > 0 && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-400/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-100">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              <div>
                有 {mergeResult.unappliedSections.length} 条已采纳改写因原文排版变化未能自动定位（
                {mergeResult.unappliedSections.join('、')}），你可以在下方编辑器中手动微调粘贴。
              </div>
            </div>
          )}

          {/* Interactive Placeholder Quick-Filler */}
          {placeholders.length > 0 && (
            <div className="rounded-xl border border-indigo-400/25 bg-indigo-500/10 p-4">
              <div className="mb-2 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-200">
                  <Sparkles className="h-4 w-4 text-indigo-400" />
                  一键补全真实信息与实测数据（填完立即替换全文，绝不带着占位符投简历）
                </div>
                <span className="rounded-full border border-indigo-400/30 bg-black/40 px-2.5 py-0.5 font-mono text-[10.5px] font-semibold text-indigo-200">
                  剩余 {remainingPlaceholders.length} 处待填
                </span>
              </div>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {placeholders.map((ph) => (
                  <div key={ph} className="space-y-1">
                    <label className="block text-[11px] font-semibold text-slate-300">{ph}</label>
                    <input
                      type="text"
                      value={placeholderValues[ph] || ''}
                      onChange={(e) => {
                        setHasManualEdit(false);
                        setPlaceholderValues((prev) => ({
                          ...prev,
                          [ph]: e.target.value,
                        }));
                      }}
                      placeholder={`输入真实内容替换 ${ph}`}
                      className="hud-input w-full rounded-lg px-2.5 py-1.5 text-xs"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Full Editable Preview */}
          <div>
            <div className="mb-1.5 flex items-center justify-between text-xs">
              <span className="font-bold text-slate-200">新版完整简历预览（可直接编辑微调）</span>
              <span className="tabular-nums font-mono text-slate-400">{filledResumeText.length} 字</span>
            </div>
            <textarea
              rows={15}
              value={filledResumeText}
              onChange={(e) => {
                setHasManualEdit(true);
                setManualDraft(e.target.value);
              }}
              className="hud-input w-full rounded-xl p-3.5 font-mono text-xs leading-relaxed"
            />
          </div>
        </div>

        {/* Footer Export Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] bg-white/[0.03] px-5 py-3.5">
          <div className="text-[11px] text-slate-400">
            {remainingPlaceholders.length > 0
              ? `提醒：文中仍有 ${remainingPlaceholders.length} 处待填占位符，建议先补全后再投递。`
              : '✅ 无残留占位符，可直接投递或打印为白底 A4 PDF！'}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/12 bg-white/[0.05] px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10"
            >
              {copied ? (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                  已复制全文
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
              className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/30 bg-cyan-500/15 px-3.5 py-2 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/25"
            >
              <Download className="h-3.5 w-3.5" />
              导出 Markdown
            </button>

            <button
              type="button"
              onClick={handlePrintPdf}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-400 to-blue-500 px-4 py-2 text-xs font-bold text-slate-950 shadow-lg hover:brightness-110"
            >
              <Printer className="h-3.5 w-3.5" />
              排版打印 / 另存为 A4 PDF
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
