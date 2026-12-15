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
  Lock,
  Play,
  RotateCcw,
  Send,
  ShieldAlert,
  Unlock,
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
    <div className="flex h-60 items-center justify-center bg-[#090d16] text-xs text-slate-500">
      正在初始化 VS Code Monaco 编辑器...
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
  lockedByScoreGate?: boolean;
  currentAvgScore?: number;
  requiredScore?: number;
  currentRounds?: number;
  requiredRounds?: number;
  onManualUnlock?: () => void;
}

export function CodeSandboxPanel({
  problems,
  activeSlug,
  onSelectSlug,
  sessionId,
  onSendResultToInterviewer,
  compact = false,
  lockedByScoreGate = false,
  currentAvgScore = 60,
  requiredScore = 70,
  currentRounds = 0,
  requiredRounds = 2,
  onManualUnlock,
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
      <div className="studio-card rounded-2xl p-6 text-center text-xs text-slate-500">
        正在加载 15 道校招高频算法/工程手撕题库...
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
          ? `面试官，我刚刚在代码沙箱完成了「${currentProblem.title}」，全部 ${report.totalCount} 个公开与隐藏测试都通过了（耗时 ${report.durationMs}ms），请帮我审查一下复杂度和可优化空间。`
          : `面试官，我写了「${currentProblem.title}」，沙箱跑完结果是 ${report.passedCount}/${report.totalCount} 通过（状态：${report.status}），你可以结合报错结果指导或追问我怎么修改吗？`;

      onSendResultToInterviewer(userPrompt, codeContext);
    } finally {
      setSubmitting(false);
    }
  };

  const diffBadge =
    currentProblem.difficulty === 'easy'
      ? 'border-emerald-400/25 bg-emerald-500/10 text-emerald-300'
      : currentProblem.difficulty === 'medium'
      ? 'border-amber-400/25 bg-amber-500/10 text-amber-300'
      : 'border-rose-400/25 bg-rose-500/10 text-rose-300';

  const scorePct = Math.min(100, Math.round((currentAvgScore / requiredScore) * 100));

  return (
    <div className="studio-card relative flex flex-col overflow-hidden rounded-2xl">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] px-4 py-3">
        <div className="flex items-center gap-2">
          <Code2 className="h-4 w-4 text-sky-400" />
          <h3 className="text-xs font-semibold tracking-wide text-slate-200">
            Web Worker 安全代码沙箱
          </h3>
          <span className={`rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase ${diffBadge}`}>
            {currentProblem.difficulty}
          </span>
        </div>

        <select
          value={currentProblem.slug}
          onChange={(e) => onSelectSlug(e.target.value)}
          disabled={lockedByScoreGate}
          className="studio-input max-w-[220px] rounded-lg px-2.5 py-1 text-xs disabled:opacity-50"
        >
          {problems.map((p) => (
            <option key={p.slug} value={p.slug} className="bg-[#0b1120] text-slate-100">
              [{p.difficulty}] {p.title}
            </option>
          ))}
        </select>
      </div>

      {/* Problem Description */}
      <div className="border-b border-white/[0.07] bg-white/[0.02] px-4 py-3">
        <p className="text-xs leading-relaxed text-slate-300">
          {currentProblem.description}
        </p>
        <p className="mt-1.5 text-[11px] text-slate-500">
          浏览器 Web Worker 独立线程原生执行 JS/TS（2 秒死循环强杀、零服务器成本），通用算法逻辑与边界测试适用全方向校招。
        </p>
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {currentProblem.tags.map((t) => (
              <span
                key={t}
                className="rounded-md border border-white/[0.08] bg-white/[0.04] px-2 py-0.5 text-[10px] text-slate-300"
              >
                {t}
              </span>
            ))}
            <span className="font-mono text-[11px] text-slate-500">
              目标：{currentProblem.expectedComplexity}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setShowHint((v) => !v)}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-400 hover:text-sky-300"
          >
            <Lightbulb className="h-3.5 w-3.5" />
            {showHint ? '隐藏提示' : '思路提示'}
          </button>
        </div>

        {showHint && (
          <div className="mt-2.5 rounded-xl border border-sky-400/20 bg-sky-500/[0.07] px-3 py-2 text-xs text-sky-200/90">
            {currentProblem.hints.map((h, i) => (
              <div key={i}>• {h}</div>
            ))}
          </div>
        )}
      </div>

      {/* Editor + Action Area (with Score-Gate Lock Overlay when locked!) */}
      <div className="relative">
        <div className={lockedByScoreGate ? 'pointer-events-none select-none opacity-30 blur-[2px]' : ''}>
          <div className="overflow-hidden border-b border-white/[0.07]">
            <MonacoEditor
              height={compact ? '228px' : '340px'}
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

          <div className="flex flex-wrap items-center justify-between gap-2 bg-black/30 px-4 py-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={running}
                onClick={handleRun}
                className="studio-btn-primary inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
              >
                <Play className="h-3.5 w-3.5" />
                {running ? '沙箱判题中...' : `运行全部 ${allTests.length} 组用例`}
              </button>

              <button
                type="button"
                onClick={handleInjectInfiniteLoopDemo}
                className="inline-flex items-center gap-1 rounded-lg border border-amber-400/25 bg-amber-500/10 px-2.5 py-1.5 text-[11px] font-medium text-amber-300 transition hover:bg-amber-500/20"
                title="演示 while(true) 死循环在 2 秒内被 Web Worker 自动终止"
              >
                <ShieldAlert className="h-3.5 w-3.5" />
                测 2s 强杀
              </button>

              <button
                type="button"
                onClick={() => {
                  setCode(currentProblem.starterCode);
                  setReport(null);
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-[11px] font-medium text-slate-300 hover:bg-white/10"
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
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/35 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/25"
              >
                <Send className="h-3.5 w-3.5" />
                回传结果给数字人面试官
              </button>
            )}
          </div>
        </div>

        {/* Frosted-Glass Score-Gate Lock Overlay */}
        {lockedByScoreGate && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#060912]/72 p-6 text-center backdrop-blur-sm">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-sky-400/30 bg-sky-500/15 text-sky-300 shadow-[0_0_24px_-4px_rgba(56,189,248,0.5)]">
              <Lock className="h-5 w-5" />
            </div>
            <h4 className="text-sm font-semibold text-white">
              算法手撕考场 · 评分门控待解锁
            </h4>
            <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-slate-400">
              LangGraph 条件路由规则：项目深挖至少完成{' '}
              <span className="font-mono font-semibold text-slate-200">{requiredRounds} 轮</span> 且
              Critic 综合均分达到{' '}
              <span className="font-mono font-semibold text-sky-300">{requiredScore} 分</span>{' '}
              自动晋级解锁代码关。
            </p>

            <div className="mt-4 w-full max-w-xs space-y-1.5">
              <div className="flex justify-between font-mono text-[11px]">
                <span className="text-slate-400">
                  当前进度：第 {currentRounds}/{requiredRounds} 轮
                </span>
                <span className="font-semibold text-sky-300">
                  {currentAvgScore} / {requiredScore} 分
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-sky-400 to-indigo-400 transition-all duration-500"
                  style={{ width: `${scorePct}%` }}
                />
              </div>
            </div>

            {onManualUnlock && (
              <button
                type="button"
                onClick={onManualUnlock}
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.06] px-3.5 py-1.5 text-[11px] font-medium text-slate-300 transition hover:border-sky-400/40 hover:bg-white/10 hover:text-white"
              >
                <Unlock className="h-3.5 w-3.5 text-sky-400" />
                答辩 / 练习模式：跳过门控手动解锁
              </button>
            )}
          </div>
        )}
      </div>

      {/* Judge Results */}
      {report && !lockedByScoreGate && (
        <div className="border-t border-white/[0.08] bg-black/25 p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {report.status === 'passed' ? (
                <CheckCircle2 className="h-4.5 w-4.5 text-emerald-400" />
              ) : report.status === 'timeout' ? (
                <AlertOctagon className="h-4.5 w-4.5 text-amber-400" />
              ) : (
                <XCircle className="h-4.5 w-4.5 text-rose-400" />
              )}
              <span
                className={`text-xs font-semibold ${
                  report.status === 'passed'
                    ? 'text-emerald-300'
                    : report.status === 'timeout'
                    ? 'text-amber-300'
                    : 'text-rose-300'
                }`}
              >
                {report.status === 'passed'
                  ? `全部通过 (${report.passedCount}/${report.totalCount})`
                  : report.status === 'timeout'
                  ? `2000ms 超时强杀拦截 (${report.passedCount}/${report.totalCount})`
                  : `部分用例未通过 (${report.passedCount}/${report.totalCount})`}
              </span>
            </div>
            <span className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-500">
              <Clock className="h-3 w-3" />
              {report.durationMs}ms
            </span>
          </div>

          {report.error && (
            <div className="mb-3 rounded-xl border border-rose-500/25 bg-rose-500/10 p-2.5 font-mono text-[11px] text-rose-200">
              {report.error}
            </div>
          )}

          <div className="grid gap-2 sm:grid-cols-2">
            {report.results.map((r) => (
              <div
                key={r.id}
                className={`rounded-xl border p-2.5 text-xs ${
                  r.passed
                    ? 'border-emerald-500/20 bg-emerald-500/[0.06]'
                    : 'border-rose-500/25 bg-rose-500/[0.07]'
                }`}
              >
                <div className="flex items-center justify-between gap-1 font-medium">
                  <span className="flex items-center gap-1 text-slate-200">
                    {r.hidden && <EyeOff className="h-3 w-3 text-slate-500" />}
                    {r.label}
                  </span>
                  <span
                    className={`font-mono text-[11px] ${
                      r.passed ? 'text-emerald-300' : 'text-rose-300'
                    }`}
                  >
                    {r.passed ? 'PASS' : 'FAIL'} · {r.durationMs}ms
                  </span>
                </div>
                {!r.passed && (
                  <div className="mt-1 space-y-0.5 font-mono text-[10px] text-rose-200/90">
                    {r.error ? (
                      <div>ERR: {r.error}</div>
                    ) : (
                      <>
                        <div>EXP: {JSON.stringify(r.expected)}</div>
                        <div>GOT: {JSON.stringify(r.actual)}</div>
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
