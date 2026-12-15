'use client';

import React, { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  AlertOctagon,
  CheckCircle2,
  Clock,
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
    <div className="flex h-72 items-center justify-center bg-[#0d0d10] text-xs text-zinc-500">
      正在加载代码编辑器...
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

const DIFF_LABEL: Record<string, string> = {
  easy: '简单',
  medium: '中等',
  hard: '困难',
};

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
      <div className="minimal-card rounded-2xl p-6 text-center text-xs text-zinc-500">
        正在加载题库...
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
          ? `面试官，我完成了「${currentProblem.title}」，全部 ${report.totalCount} 组公开与隐藏测试都通过了（耗时 ${report.durationMs}ms），请帮我看看复杂度和可优化点。`
          : `面试官，我写了「${currentProblem.title}」，目前通过 ${report.passedCount}/${report.totalCount} 组用例（状态：${report.status}），麻烦结合报错指点一下思路。`;

      onSendResultToInterviewer(userPrompt, codeContext);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="minimal-card flex flex-col overflow-hidden rounded-2xl">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 px-4 py-3">
        <div className="flex items-center gap-2">
          <h3 className="text-xs font-semibold text-zinc-100">{currentProblem.title}</h3>
          <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] text-zinc-300">
            {DIFF_LABEL[currentProblem.difficulty] || currentProblem.difficulty}
          </span>
        </div>

        <select
          value={currentProblem.slug}
          onChange={(e) => onSelectSlug(e.target.value)}
          className="minimal-input max-w-[210px] rounded-lg px-2.5 py-1 text-xs"
        >
          {problems.map((p) => (
            <option key={p.slug} value={p.slug} className="bg-zinc-900 text-zinc-100">
              [{DIFF_LABEL[p.difficulty] || p.difficulty}] {p.title}
            </option>
          ))}
        </select>
      </div>

      {/* Problem Description */}
      <div className="border-b border-zinc-800/80 bg-zinc-950/40 px-4 py-3">
        <p className="text-xs leading-relaxed text-zinc-300">{currentProblem.description}</p>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-500">
          <span>目标复杂度：{currentProblem.expectedComplexity}</span>
          <button
            type="button"
            onClick={() => setShowHint((v) => !v)}
            className="inline-flex items-center gap-1 text-zinc-400 hover:text-zinc-200"
          >
            <Lightbulb className="h-3.5 w-3.5" />
            {showHint ? '收起提示' : '查看提示'}
          </button>
        </div>

        {showHint && (
          <div className="mt-2 rounded-lg bg-zinc-900 px-3 py-2 text-xs text-zinc-300">
            {currentProblem.hints.map((h, i) => (
              <div key={i}>· {h}</div>
            ))}
          </div>
        )}
      </div>

      {/* Monaco Editor */}
      <div className="overflow-hidden border-b border-zinc-800">
        <MonacoEditor
          height={compact ? '280px' : '380px'}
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
            padding: { top: 12 },
          }}
        />
      </div>

      {/* Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-zinc-950/60 px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={running}
            onClick={handleRun}
            className="minimal-btn-primary inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold disabled:opacity-50"
          >
            <Play className="h-3.5 w-3.5" />
            {running ? '运行中...' : `运行全部 ${allTests.length} 组用例`}
          </button>

          <button
            type="button"
            onClick={handleInjectInfiniteLoopDemo}
            className="minimal-btn-secondary inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px]"
            title="注入死循环演示 2 秒安全强杀"
          >
            <ShieldAlert className="h-3.5 w-3.5 text-zinc-400" />
            死循环测试
          </button>

          <button
            type="button"
            onClick={() => {
              setCode(currentProblem.starterCode);
              setReport(null);
            }}
            className="minimal-btn-secondary inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px]"
          >
            <RotateCcw className="h-3 w-3 text-zinc-400" />
            重置
          </button>
        </div>

        {report && onSendResultToInterviewer && (
          <button
            type="button"
            disabled={submitting}
            onClick={handleSendToInterviewer}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/15 px-3 py-1.5 text-xs font-medium text-emerald-300 transition hover:bg-emerald-500/25"
          >
            <Send className="h-3.5 w-3.5" />
            提交给面试官点评
          </button>
        )}
      </div>

      {/* Test Results */}
      {report && (
        <div className="border-t border-zinc-800 bg-zinc-950/50 p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              {report.status === 'passed' ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
              ) : report.status === 'timeout' ? (
                <AlertOctagon className="h-4 w-4 text-amber-400" />
              ) : (
                <XCircle className="h-4 w-4 text-rose-400" />
              )}
              <span
                className={
                  report.status === 'passed'
                    ? 'font-medium text-emerald-300'
                    : report.status === 'timeout'
                    ? 'font-medium text-amber-300'
                    : 'font-medium text-rose-300'
                }
              >
                {report.status === 'passed'
                  ? `全部通过 (${report.passedCount}/${report.totalCount})`
                  : report.status === 'timeout'
                  ? `2000ms 超时拦截 (${report.passedCount}/${report.totalCount})`
                  : `通过 ${report.passedCount}/${report.totalCount}`}
              </span>
            </div>
            <span className="inline-flex items-center gap-1 font-mono text-[11px] text-zinc-500">
              <Clock className="h-3 w-3" />
              {report.durationMs}ms
            </span>
          </div>

          {report.error && (
            <div className="mb-3 rounded-lg border border-rose-500/25 bg-rose-500/10 p-2.5 font-mono text-[11px] text-rose-300">
              {report.error}
            </div>
          )}

          <div className="grid gap-2 sm:grid-cols-2">
            {report.results.map((r) => (
              <div
                key={r.id}
                className="rounded-lg border border-zinc-800 bg-zinc-900/60 p-2.5 text-xs"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="flex items-center gap-1 text-zinc-200">
                    {r.hidden && <EyeOff className="h-3 w-3 text-zinc-500" />}
                    {r.label}
                  </span>
                  <span
                    className={`font-mono text-[11px] ${
                      r.passed ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {r.passed ? '通过' : '未通过'} · {r.durationMs}ms
                  </span>
                </div>
                {!r.passed && (
                  <div className="mt-1 space-y-0.5 font-mono text-[10px] text-rose-300/90">
                    {r.error ? (
                      <div>报错：{r.error}</div>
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
