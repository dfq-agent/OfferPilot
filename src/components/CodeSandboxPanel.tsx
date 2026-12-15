'use client';

import React, { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  AlertOctagon,
  CheckCircle2,
  Clock,
  Code2,
  EyeOff,
  Lightbulb,
  Play,
  RotateCcw,
  Send,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import type { TestCaseSpec } from '@/data/problems';
import {
  runInBrowserSandbox,
  type SandboxRunReport,
} from '@/lib/sandbox/judge-runner';

const MonacoEditor = dynamic(() => import('@monaco-editor/react'), {
  ssr: false,
  loading: () => (
    <div className="flex h-64 items-center justify-center bg-slate-950 text-xs text-slate-400">
      正在加载 VS Code Monaco 代码编辑器...
    </div>
  ),
});

export interface ProblemDTO {
  id: string;
  slug: string;
  title: string;
  category: string;
  difficulty: string;
  description: string;
  functionName: string;
  starterCode: string;
  publicTests: TestCaseSpec[];
  hiddenTests: TestCaseSpec[];
  hints: string[];
  expectedComplexity: string;
  tags: string[];
}

interface CodeSandboxPanelProps {
  problems: ProblemDTO[];
  activeSlug: string;
  onSelectSlug: (slug: string) => void;
  sessionId?: string;
  onSendResultToInterviewer?: (summaryPrompt: string, codeContext: string) => void;
  compact?: boolean;
}

export function CodeSandboxPanel({
  problems,
  activeSlug,
  onSelectSlug,
  sessionId,
  onSendResultToInterviewer,
  compact = false,
}: CodeSandboxPanelProps) {
  const currentProblem =
    problems.find((p) => p.slug === activeSlug) || problems[0] || null;

  const [code, setCode] = useState(currentProblem?.starterCode || '');
  const [running, setRunning] = useState(false);
  const [report, setReport] = useState<SandboxRunReport | null>(null);
  const [showHint, setShowHint] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (currentProblem) {
      setCode(currentProblem.starterCode);
      setReport(null);
      setShowHint(false);
    }
  }, [currentProblem?.slug]);

  if (!currentProblem) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
        正在加载 15 道春招高频手撕题库...
      </div>
    );
  }

  const allTests: TestCaseSpec[] = [
    ...currentProblem.publicTests.map((t) => ({ ...t, hidden: false })),
    ...currentProblem.hiddenTests.map((t) => ({ ...t, hidden: true })),
  ];

  const handleRun = async () => {
    setRunning(true);
    setReport(null);
    try {
      const res = await runInBrowserSandbox({
        code,
        functionName: currentProblem.functionName,
        tests: allTests,
        timeoutMs: 2000,
      });
      setReport(res);

      // 若在面试会话中，真实持久化本次沙箱判题提交记录
      if (sessionId) {
        await fetch(`/api/interview/${sessionId}/code-submit`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            problemSlug: currentProblem.slug,
            code,
            passedCount: res.passedCount,
            totalCount: res.totalCount,
            status: res.status,
            durationMs: res.durationMs,
            results: res.results,
          }),
        }).catch(() => {});
      }
    } finally {
      setRunning(false);
    }
  };

  const handleInjectInfiniteLoopDemo = () => {
    setCode(
      `function ${currentProblem.functionName}() {\n  // 演示 Web Worker 安全沙箱防死循环强杀（2000ms 自动终止）\n  while (true) {}\n}`
    );
    setReport(null);
  };

  const handleSendToInterviewer = () => {
    if (!report || !onSendResultToInterviewer) return;
    setSubmitting(true);
    try {
      const failedList = report.results
        .filter((r) => !r.passed)
        .map(
          (r) =>
            `- [${r.hidden ? '隐藏用例' : '公开用例'}] ${r.label}：${
              r.error
                ? `报错 ${r.error}`
                : `期望 ${JSON.stringify(r.expected)}，实际输出 ${JSON.stringify(r.actual)}`
            }`
        )
        .join('\n');

      const codeContext = [
        `题目：${currentProblem.title} (${currentProblem.slug})`,
        `期望复杂度：${currentProblem.expectedComplexity}`,
        `沙箱实测状态：${report.status}（通过 ${report.passedCount}/${report.totalCount}，耗时 ${report.durationMs}ms）`,
        failedList ? `未通过用例明细：\n${failedList}` : '所有公开与隐藏测试用例全部通过！',
        `候选人代码：\n${code.slice(0, 1800)}`,
      ].join('\n');

      const userPrompt =
        report.status === 'passed'
          ? `面试官，我刚刚在代码沙箱完成了「${currentProblem.title}」，全部 ${report.totalCount} 个公开与隐藏测试都通过了（耗时 ${report.durationMs}ms），请帮我审查一下复杂度和可优化空间。`
          : `面试官，我写了「${currentProblem.title}」，沙箱跑完结果是 ${report.passedCount}/${report.totalCount} 通过（状态：${report.status}），你可以结合报错结果指导或追问我怎么修改吗？`;

      onSendResultToInterviewer(userPrompt, codeContext);
    } finally {
      setSubmitting(false);
    }
  };

  const diffColor =
    currentProblem.difficulty === 'easy'
      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
      : currentProblem.difficulty === 'medium'
      ? 'bg-amber-50 text-amber-700 border-amber-200'
      : 'bg-rose-50 text-rose-700 border-rose-200';

  return (
    <div className="flex flex-col rounded-2xl border border-slate-200 bg-white shadow-2xs">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
        <div className="flex items-center gap-2">
          <Code2 className="h-4 w-4 text-amber-600" />
          <h3 className="text-sm font-bold text-slate-900">
            Web Worker 安全代码手撕沙箱
          </h3>
          <span className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${diffColor}`}>
            {currentProblem.difficulty.toUpperCase()}
          </span>
        </div>

        <select
          value={currentProblem.slug}
          onChange={(e) => onSelectSlug(e.target.value)}
          className="max-w-[230px] rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 outline-none focus:border-blue-500"
        >
          {problems.map((p) => (
            <option key={p.slug} value={p.slug}>
              [{p.difficulty}] {p.title}
            </option>
          ))}
        </select>
      </div>

      {/* Problem Description */}
      <div className="border-b border-slate-100 bg-slate-50/70 px-4 py-3">
        <p className="text-xs leading-relaxed text-slate-700">
          {currentProblem.description}
        </p>
        <p className="mt-1.5 text-[11px] text-slate-500">
          安全沙箱说明：为实现零服务器成本与 2 秒防死循环隔离，浏览器 Web Worker 原生运行 JS/TS 代码；其中通用数据结构与算法题（如 LRU、滑动窗口、二分、哈希等）的复杂度思路与隐藏边界用例完全适用于 Java / C++ / Go / Python 全方向校招。
        </p>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {currentProblem.tags.map((t) => (
              <span
                key={t}
                className="rounded bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 ring-1 ring-slate-200"
              >
                {t}
              </span>
            ))}
            <span className="text-[11px] text-slate-500">
              目标复杂度：{currentProblem.expectedComplexity}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setShowHint((v) => !v)}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 hover:underline"
          >
            <Lightbulb className="h-3.5 w-3.5" />
            {showHint ? '隐藏提示' : '查看思路提示'}
          </button>
        </div>

        {showHint && (
          <div className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            {currentProblem.hints.map((h, i) => (
              <div key={i}>• {h}</div>
            ))}
          </div>
        )}
      </div>

      {/* Monaco Editor */}
      <div className="overflow-hidden border-b border-slate-200">
        <MonacoEditor
          height={compact ? '230px' : '320px'}
          defaultLanguage="javascript"
          theme="vs-dark"
          value={code}
          onChange={(v) => setCode(v ?? '')}
          options={{
            minimap: { enabled: false },
            fontSize: 13,
            lineNumbersMinChars: 3,
            scrollBeyondLastLine: false,
            automaticLayout: true,
            tabSize: 2,
            padding: { top: 10 },
          }}
        />
      </div>

      {/* Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={running}
            onClick={handleRun}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-2xs transition hover:bg-emerald-700 disabled:opacity-50"
          >
            <Play className="h-3.5 w-3.5" />
            {running ? '沙箱判题中...' : `运行全部 ${allTests.length} 组用例（含隐藏）`}
          </button>

          <button
            type="button"
            onClick={handleInjectInfiniteLoopDemo}
            className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] font-medium text-amber-800 transition hover:bg-amber-100"
            title="演示同学写出 while(true) 时，Web Worker 沙箱如何在 2 秒内自动强杀防卡死"
          >
            <ShieldAlert className="h-3.5 w-3.5" />
            测死循环 2s 强杀
          </button>

          <button
            type="button"
            onClick={() => {
              setCode(currentProblem.starterCode);
              setReport(null);
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-600 hover:bg-slate-100"
          >
            <RotateCcw className="h-3 w-3" />
            重置
          </button>
        </div>

        {report && onSendResultToInterviewer && (
          <button
            type="button"
            disabled={submitting}
            onClick={handleSendToInterviewer}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-blue-700"
          >
            <Send className="h-3.5 w-3.5" />
            把判题结果回传给面试官追问
          </button>
        )}
      </div>

      {/* Judge Results */}
      {report && (
        <div className="border-t border-slate-200 p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {report.status === 'passed' ? (
                <CheckCircle2 className="h-5 w-5 text-emerald-600" />
              ) : report.status === 'timeout' ? (
                <AlertOctagon className="h-5 w-5 text-amber-600" />
              ) : (
                <XCircle className="h-5 w-5 text-rose-600" />
              )}
              <span
                className={`text-sm font-bold ${
                  report.status === 'passed'
                    ? 'text-emerald-700'
                    : report.status === 'timeout'
                    ? 'text-amber-700'
                    : 'text-rose-700'
                }`}
              >
                {report.status === 'passed'
                  ? `全部通过！(${report.passedCount}/${report.totalCount})`
                  : report.status === 'timeout'
                  ? `超时强杀拦截 (${report.passedCount}/${report.totalCount})`
                  : `部分未通过 (${report.passedCount}/${report.totalCount})`}
              </span>
            </div>
            <span className="inline-flex items-center gap-1 text-xs text-slate-500">
              <Clock className="h-3.5 w-3.5" />
              沙箱耗时 {report.durationMs}ms
            </span>
          </div>

          {report.error && (
            <div className="mb-3 rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-xs font-medium text-rose-800">
              {report.error}
            </div>
          )}

          <div className="grid gap-2 sm:grid-cols-2">
            {report.results.map((r) => (
              <div
                key={r.id}
                className={`rounded-lg border p-2.5 text-xs ${
                  r.passed
                    ? 'border-emerald-200 bg-emerald-50/50'
                    : 'border-rose-200 bg-rose-50/50'
                }`}
              >
                <div className="flex items-center justify-between gap-1 font-semibold">
                  <span className="flex items-center gap-1 text-slate-800">
                    {r.hidden && <EyeOff className="h-3 w-3 text-slate-400" />}
                    {r.label}
                  </span>
                  <span className={r.passed ? 'text-emerald-700' : 'text-rose-700'}>
                    {r.passed ? 'PASS' : 'FAIL'} · {r.durationMs}ms
                  </span>
                </div>
                {!r.passed && (
                  <div className="mt-1 space-y-0.5 text-[11px] text-rose-800">
                    {r.error ? (
                      <div>错误：{r.error}</div>
                    ) : (
                      <>
                        <div>期望：{JSON.stringify(r.expected)}</div>
                        <div>实际：{JSON.stringify(r.actual)}</div>
                      </>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
