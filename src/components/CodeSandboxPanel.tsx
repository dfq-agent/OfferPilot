'use client';

import React, { useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  AlertOctagon,
  CheckCircle2,
  Clock,
  Code2,
  EyeOff,
  Lightbulb,
  Loader2,
  Play,
  RotateCcw,
  Send,
  Terminal,
  XCircle,
} from 'lucide-react';
import type { TestCaseSpec } from '@/data/problems';
import {
  runInBrowserSandbox,
  type SandboxRunReport,
} from '@/lib/sandbox/judge-runner';
import {
  runJsAcmInWorker,
  runPythonAcmInBrowser,
  runPythonTestsInBrowser,
} from '@/lib/sandbox/pyodide-runner';
import { loadSandboxUiState, saveSandboxUiState } from '@/lib/client-settings';
import {
  buildAcmStarterCode,
  buildSampleAcmStdin,
  buildStarterCodeForLanguage,
  CODING_LANGUAGE_OPTIONS,
  inferDefaultCodingLanguage,
  type CodingLanguage,
  type CodingMode,
} from '@/lib/coding-languages';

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
  targetRole?: string;
  defaultCodingMode?: CodingMode;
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
  targetRole,
  defaultCodingMode,
  sessionId,
  onSendResultToInterviewer,
  compact = false,
}: CodeSandboxPanelProps) {
  const currentProblem =
    problems.find((p) => p.slug === activeSlug) || problems[0] || null;

  const [codingMode, setCodingMode] = useState<CodingMode>(() => {
    const saved = loadSandboxUiState().codingMode;
    if (saved === 'core' || saved === 'acm') return saved;
    return defaultCodingMode || 'core';
  });
  const [language, setLanguage] = useState<CodingLanguage>(() => {
    const saved = loadSandboxUiState().language as CodingLanguage | undefined;
    if (saved && CODING_LANGUAGE_OPTIONS.some((o) => o.id === saved)) return saved;
    return inferDefaultCodingLanguage(targetRole);
  });
  const [code, setCode] = useState('');
  const [acmStdin, setAcmStdin] = useState('2 7 11 15\n9');
  const [acmOutput, setAcmOutput] = useState<{
    stdout: string;
    stderr: string;
    error?: string;
    notice?: string;
    durationMs: number;
  } | null>(null);

  const [running, setRunning] = useState(false);
  const [runningHint, setRunningHint] = useState('');
  const [report, setReport] = useState<SandboxRunReport | null>(null);
  const [showHint, setShowHint] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const langOption = useMemo(
    () =>
      CODING_LANGUAGE_OPTIONS.find((item) => item.id === language) ||
      CODING_LANGUAGE_OPTIONS[0],
    [language]
  );

  useEffect(() => {
    if (targetRole) {
      setLanguage(inferDefaultCodingLanguage(targetRole));
    }
  }, [targetRole]);

  useEffect(() => {
    if (currentProblem) {
      setCode(
        codingMode === 'acm'
          ? buildAcmStarterCode(language, currentProblem.title)
          : buildStarterCodeForLanguage(currentProblem, language)
      );
      setAcmStdin(buildSampleAcmStdin(currentProblem));
      setReport(null);
      setAcmOutput(null);
      setShowHint(false);
    }
  }, [currentProblem?.slug, language, codingMode]);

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

  // 核心代码模式运行（JS Web Worker / Python Pyodide WASM）
  const handleRunCore = async () => {
    if (!langOption.supportsSandbox) return;
    setRunning(true);
    setReport(null);
    setRunningHint(language === 'python' ? '首次加载浏览器 Python 3 (WASM) 环境，约 3–5 秒...' : '沙箱运行中...');
    try {
      const res =
        language === 'python'
          ? await runPythonTestsInBrowser({
              code,
              functionName: currentProblem.functionName,
              tests: allTests,
            })
          : await runInBrowserSandbox({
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
            language,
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
      setRunningHint('');
    }
  };

  // ACM 标准输入输出模式运行（JS Worker / Python WASM / Java·C++·Go 外置 Piston 或诚实降级）
  const handleRunAcm = async () => {
    setRunning(true);
    setAcmOutput(null);
    setRunningHint(
      language === 'python'
        ? '正在浏览器 Pyodide WASM 中运行 Python 3 (stdin → stdout)...'
        : language === 'javascript'
        ? '正在沙箱中运行 JS ACM 脚本...'
        : '正在连接编译运行环境...'
    );
    try {
      if (language === 'python') {
        const res = await runPythonAcmInBrowser(code, acmStdin);
        setAcmOutput(res);
      } else if (language === 'javascript') {
        const res = await runJsAcmInWorker(code, acmStdin, 2000);
        setAcmOutput(res);
      } else {
        const res = await fetch('/api/sandbox/execute', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ language, code, stdin: acmStdin }),
        });
        const data = await res.json();
        if (data.engineAvailable) {
          setAcmOutput({
            stdout: data.stdout || '',
            stderr: data.stderr || '',
            error: data.compileError || undefined,
            durationMs: data.durationMs || 1,
          });
        } else {
          setAcmOutput({
            stdout: '',
            stderr: '',
            notice:
              data.message ||
              '当前未连接 Java/C++/Go 外置编译器（绝不伪造输出）。可直接切换到 Python / JavaScript 在浏览器 100% 真跑，或提交给面试官逐行评审。',
            durationMs: 0,
          });
        }
      }
    } catch (err) {
      setAcmOutput({
        stdout: '',
        stderr: '',
        error: err instanceof Error ? err.message : '运行失败',
        durationMs: 0,
      });
    } finally {
      setRunning(false);
      setRunningHint('');
    }
  };

  const handleSendToInterviewer = async () => {
    if (!onSendResultToInterviewer || !code.trim()) return;
    setSubmitting(true);
    try {
      if (codingMode === 'acm') {
        const codeContext = [
          `模式：ACM 标准输入输出模式（${langOption.shortLabel}）`,
          `题目：${currentProblem.title} (${currentProblem.slug})`,
          `测试输入 stdin：\n${acmStdin.slice(0, 600)}`,
          acmOutput?.stdout ? `实测输出 stdout：\n${acmOutput.stdout.slice(0, 600)}` : '',
          acmOutput?.error ? `运行报错：\n${acmOutput.error.slice(0, 600)}` : '',
          `候选人代码：\n${code.slice(0, 2400)}`,
        ]
          .filter(Boolean)
          .join('\n');
        onSendResultToInterviewer(
          `面试官，我用 ${langOption.shortLabel} 以牛客 ACM 标准输入输出模式写了「${currentProblem.title}」，请帮我点评逻辑正确性、IO 读写细节与复杂度。`,
          codeContext
        );
        return;
      }

      if (langOption.supportsSandbox && report) {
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
          `编程语言：${langOption.shortLabel}（浏览器真实运行）`,
          `题目：${currentProblem.title} (${currentProblem.slug})`,
          `期望复杂度：${currentProblem.expectedComplexity}`,
          `沙箱实测状态：${report.status}（通过 ${report.passedCount}/${report.totalCount}，耗时 ${report.durationMs}ms）`,
          failedList ? `未通过用例明细：\n${failedList}` : '所有公开与隐藏测试用例全部通过！',
          `候选人代码：\n${code.slice(0, 2200)}`,
        ].join('\n');

        const userPrompt =
          report.status === 'passed'
            ? `面试官，我用 ${langOption.shortLabel} 完成了「${currentProblem.title}」，全部 ${report.totalCount} 组公开与隐藏测试都通过了（耗时 ${report.durationMs}ms），请帮我点评复杂度和可优化点。`
            : `面试官，我用 ${langOption.shortLabel} 写了「${currentProblem.title}」，目前通过 ${report.passedCount}/${report.totalCount} 组用例（状态：${report.status}），麻烦结合报错指点一下思路。`;

        onSendResultToInterviewer(userPrompt, codeContext);
        return;
      }

      if (sessionId) {
        await fetch(`/api/interview/${sessionId}/code-submit`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            problemSlug: currentProblem.slug,
            language,
            code,
            passedCount: 0,
            totalCount: allTests.length,
            status: 'reviewed',
            durationMs: 0,
            results: [],
          }),
        }).catch(() => {});
      }

      const sampleIo = currentProblem.publicTests
        .slice(0, 2)
        .map((t) => `${t.label}: 输入 ${JSON.stringify(t.args)} -> 期望 ${JSON.stringify(t.expected)}`)
        .join('；');

      const codeContext = [
        `编程语言：${langOption.shortLabel}（提交给面试官逐行评审模式）`,
        `题目：${currentProblem.title} (${currentProblem.slug})`,
        `期望复杂度：${currentProblem.expectedComplexity}`,
        `参考公开用例：${sampleIo}`,
        `候选人代码：\n${code.slice(0, 2400)}`,
      ].join('\n');

      onSendResultToInterviewer(
        `面试官，我用 ${langOption.shortLabel} 完成了「${currentProblem.title}」的核心代码，麻烦帮我逐行评审一下逻辑正确性、边界条件和时间/空间复杂度。`,
        codeContext
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="minimal-card flex flex-col overflow-hidden rounded-2xl">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-xs font-semibold text-zinc-100">{currentProblem.title}</h3>
          <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] text-zinc-300">
            {DIFF_LABEL[currentProblem.difficulty] || currentProblem.difficulty}
          </span>
          {/* 核心代码 vs 牛客/赛码 ACM 模式切换 */}
          <div className="flex rounded-lg border border-zinc-800 bg-zinc-950 p-0.5 text-[10.5px]">
            <button
              type="button"
              onClick={() => {
                setCodingMode('core');
                saveSandboxUiState({ codingMode: 'core' });
              }}
              className={`rounded-md px-2 py-0.5 font-medium transition ${
                codingMode === 'core' ? 'bg-zinc-800 text-white' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              核心代码
            </button>
            <button
              type="button"
              onClick={() => {
                setCodingMode('acm');
                saveSandboxUiState({ codingMode: 'acm' });
              }}
              className={`rounded-md px-2 py-0.5 font-medium transition ${
                codingMode === 'acm' ? 'bg-emerald-500/20 text-emerald-300' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              ACM 输入输出
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={language}
            onChange={(e) => {
              const nextLang = e.target.value as CodingLanguage;
              setLanguage(nextLang);
              saveSandboxUiState({ language: nextLang });
            }}
            aria-label="选择编程语言"
            className="minimal-input rounded-lg px-2.5 py-1 text-xs"
          >
            {CODING_LANGUAGE_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id} className="bg-zinc-900 text-zinc-100">
                {opt.label}
              </option>
            ))}
          </select>

          <select
            value={currentProblem.slug}
            onChange={(e) => onSelectSlug(e.target.value)}
            aria-label="选择题目"
            className="minimal-input max-w-[190px] rounded-lg px-2.5 py-1 text-xs"
          >
            {problems.map((p) => (
              <option key={p.slug} value={p.slug} className="bg-zinc-900 text-zinc-100">
                [{DIFF_LABEL[p.difficulty] || p.difficulty}] {p.title}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Problem Description */}
      <div className="border-b border-zinc-800/80 bg-zinc-950/40 px-4 py-3">
        <p className="text-xs leading-relaxed text-zinc-300">{currentProblem.description}</p>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-500">
          <span>
            目标复杂度：{currentProblem.expectedComplexity} · 运行环境：{langOption.runtimeLabel}
          </span>
          <button
            type="button"
            onClick={() => setShowHint((v) => !v)}
            className="inline-flex items-center gap-1 text-zinc-400 hover:text-zinc-200"
          >
            <Lightbulb className="h-3.5 w-3.5" />
            {showHint ? '收起提示' : '查看提示'}
          </button>
        </div>

        {codingMode === 'core' && !langOption.supportsSandbox && (
          <div className="mt-2.5 flex items-start gap-2 rounded-lg border border-zinc-800 bg-zinc-900/70 px-3 py-2 text-[11px] leading-relaxed text-zinc-300">
            <Code2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-zinc-400" />
            <span>
              当前为 <strong>{langOption.shortLabel}</strong> 模式：如需浏览器内 100% 自动真跑隐藏用例，可切换为{' '}
              <strong>JavaScript</strong> 或 <strong>Python（Pyodide WASM）</strong>；也可切到「ACM 输入输出」练牛客/赛码笔试模板。
            </span>
          </div>
        )}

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
          height={compact ? '270px' : '360px'}
          language={langOption.monacoLanguage}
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

      {/* ACM 模式下专属 stdin/stdout 面板 */}
      {codingMode === 'acm' && (
        <div className="grid gap-3 border-b border-zinc-800 bg-zinc-950/60 p-3.5 sm:grid-cols-2">
          <div>
            <label className="mb-1 flex items-center gap-1 text-[11px] font-medium text-zinc-400">
              <Terminal className="h-3 w-3" />
              标准输入（stdin，模拟牛客/赛码自测数据）
            </label>
            <textarea
              rows={3}
              value={acmStdin}
              onChange={(e) => setAcmStdin(e.target.value)}
              className="minimal-input w-full rounded-lg p-2 font-mono text-xs"
            />
          </div>
          <div>
            <div className="mb-1 flex items-center justify-between text-[11px] font-medium text-zinc-400">
              <span>运行输出（stdout / 报错）</span>
              {acmOutput && acmOutput.durationMs > 0 && (
                <span className="font-mono text-[10px] text-zinc-500">{acmOutput.durationMs}ms</span>
              )}
            </div>
            <div className="h-[76px] overflow-y-auto rounded-lg border border-zinc-800 bg-[#0c0c0f] p-2 font-mono text-xs">
              {!acmOutput ? (
                <span className="text-zinc-600">点击下方「运行 ACM 自测」查看真实输出...</span>
              ) : acmOutput.notice ? (
                <span className="text-amber-300">{acmOutput.notice}</span>
              ) : acmOutput.error ? (
                <pre className="whitespace-pre-wrap text-rose-300">{acmOutput.error}</pre>
              ) : (
                <pre className="whitespace-pre-wrap text-emerald-300">
                  {acmOutput.stdout || '（程序执行完成，无标准输出）'}
                </pre>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-zinc-950/60 px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          {codingMode === 'acm' ? (
            <button
              type="button"
              disabled={running}
              onClick={handleRunAcm}
              className="minimal-btn-primary inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold disabled:opacity-50"
            >
              {running ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
              {running ? runningHint || '运行中...' : `运行 ${langOption.shortLabel} ACM 自测`}
            </button>
          ) : (
            langOption.supportsSandbox && (
              <button
                type="button"
                disabled={running}
                onClick={handleRunCore}
                className="minimal-btn-primary inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold disabled:opacity-50"
              >
                {running ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
                {running
                  ? runningHint || '运行中...'
                  : `运行全部 ${allTests.length} 组用例 (${langOption.shortLabel})`}
              </button>
            )
          )}

          <button
            type="button"
            onClick={() => {
              setCode(
                codingMode === 'acm'
                  ? buildAcmStarterCode(language, currentProblem.title)
                  : buildStarterCodeForLanguage(currentProblem, language)
              );
              setReport(null);
              setAcmOutput(null);
            }}
            className="minimal-btn-secondary inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px]"
          >
            <RotateCcw className="h-3 w-3 text-zinc-400" />
            重置模板
          </button>
        </div>

        {onSendResultToInterviewer && (
          <button
            type="button"
            disabled={submitting || !code.trim()}
            onClick={handleSendToInterviewer}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/15 px-3.5 py-1.5 text-xs font-medium text-emerald-300 transition hover:bg-emerald-500/25 disabled:opacity-40"
          >
            <Send className="h-3.5 w-3.5" />
            {codingMode === 'core' && langOption.supportsSandbox && report
              ? '提交测试结果给面试官点评'
              : `提交 ${langOption.shortLabel} 代码给面试官评审`}
          </button>
        )}
      </div>

      {/* Public Sample IO for non-sandbox practice */}
      {codingMode === 'core' && !langOption.supportsSandbox && currentProblem.publicTests.length > 0 && (
        <div className="border-t border-zinc-800 bg-zinc-950/40 p-4">
          <div className="mb-2 text-[11px] font-medium text-zinc-400">公开测试用例参考</div>
          <div className="grid gap-2 sm:grid-cols-2">
            {currentProblem.publicTests.map((tc) => (
              <div
                key={tc.id}
                className="rounded-lg border border-zinc-800 bg-zinc-900/50 p-2.5 font-mono text-[11px] text-zinc-300"
              >
                <div className="text-zinc-400">{tc.label}</div>
                {!tc.customExpression ? (
                  <>
                    <div className="mt-1 truncate">输入：{JSON.stringify(tc.args)}</div>
                    <div className="truncate text-emerald-400/90">
                      输出：{JSON.stringify(tc.expected)}
                    </div>
                  </>
                ) : (
                  <div className="mt-1 text-zinc-500">行为校验题（请按题意实现核心逻辑）</div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Core Test Results */}
      {codingMode === 'core' && report && (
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
            <div className="mb-3 rounded-lg border border-rose-500/25 bg-rose-500/10 p-2.5 font-mono text-[11px] whitespace-pre-wrap text-rose-300">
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
