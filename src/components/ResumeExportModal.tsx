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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-white">
              <FileText className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">
                新版简历预览、填空与导出（{targetRole}）
              </h3>
              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-600">
                <span>
                  初筛预估分：
                  <strong className="text-slate-900">{baseScore}</strong>
                  {upgradedScore > baseScore && (
                    <>
                      {' → '}
                      <strong className="text-emerald-600">{upgradedScore} 分</strong>
                    </>
                  )}
                </span>
                <span>·</span>
                <span>
                  已自动融合{' '}
                  <strong className="text-blue-700">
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
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200 hover:text-slate-900"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {acceptedCount === 0 && (
            <div className="rounded-xl border border-blue-200 bg-blue-50/70 px-3.5 py-2.5 text-xs text-blue-900">
              提示：你还没有勾选「采纳改写」卡片，当前展示的是原始简历文本。回到卡片点击「采纳改写」后，改写版会自动精准融合到下方简历中。
            </div>
          )}

          {mergeResult.unappliedSections.length > 0 && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <div>
                有 {mergeResult.unappliedSections.length} 条已采纳改写因原文排版变化未能自动定位（
                {mergeResult.unappliedSections.join('、')}），你可以在下方编辑器中手动微调粘贴。
              </div>
            </div>
          )}

          {/* Interactive Placeholder Quick-Filler */}
          {placeholders.length > 0 && (
            <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-4">
              <div className="mb-2 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-900">
                  <Sparkles className="h-4 w-4 text-indigo-600" />
                  一键补全真实信息与实测数据（填完立即替换全文，绝不带着占位符投简历）
                </div>
                <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-indigo-700 ring-1 ring-indigo-200">
                  剩余 {remainingPlaceholders.length} 处待填
                </span>
              </div>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {placeholders.map((ph) => (
                  <div key={ph} className="space-y-1">
                    <label className="block text-[11px] font-semibold text-slate-700">{ph}</label>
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
                      className="w-full rounded-lg border border-indigo-200 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-blue-500"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Full Editable Preview */}
          <div>
            <div className="mb-1.5 flex items-center justify-between text-xs">
              <span className="font-bold text-slate-800">新版完整简历预览（可直接编辑微调）</span>
              <span className="text-slate-500">共 {filledResumeText.length} 字</span>
            </div>
            <textarea
              rows={15}
              value={filledResumeText}
              onChange={(e) => {
                setHasManualEdit(true);
                setManualDraft(e.target.value);
              }}
              className="w-full rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 font-mono text-xs leading-relaxed text-slate-800 outline-none focus:border-blue-500 focus:bg-white"
            />
          </div>
        </div>

        {/* Footer Export Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-5 py-3.5">
          <div className="text-[11px] text-slate-500">
            {remainingPlaceholders.length > 0
              ? `提醒：文中仍有 ${remainingPlaceholders.length} 处待填占位符，建议先补全后再投递。`
              : '✅ 无残留占位符，可直接投递或打印为 A4 PDF！'}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              {copied ? (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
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
              className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100"
            >
              <Download className="h-3.5 w-3.5" />
              导出 Markdown
            </button>

            <button
              type="button"
              onClick={handlePrintPdf}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-blue-700"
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
