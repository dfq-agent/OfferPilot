import type { TestCaseSpec } from '@/data/problems';

export interface SandboxCaseResult {
  id: string;
  label: string;
  hidden: boolean;
  passed: boolean;
  expected: unknown;
  actual: unknown;
  error?: string;
  durationMs: number;
}

export interface SandboxRunReport {
  status: 'passed' | 'failed' | 'timeout' | 'error';
  passedCount: number;
  totalCount: number;
  durationMs: number;
  results: SandboxCaseResult[];
  logs: string[];
  error?: string;
}

/**
 * 在浏览器 Web Worker 安全沙箱中执行候选人提交的代码
 * 默认 2000ms 超时强制 worker.terminate() 强杀线程，防止 while(true) 死循环卡死页面
 */
export function runInBrowserSandbox(options: {
  code: string;
  functionName: string;
  tests: TestCaseSpec[];
  timeoutMs?: number;
}): Promise<SandboxRunReport> {
  const timeoutMs = options.timeoutMs ?? 2000;

  return new Promise((resolve) => {
    const worker = new Worker('/sandbox-worker.js');
    let settled = false;
    const started = performance.now();

    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      worker.terminate();
      resolve({
        status: 'timeout',
        passedCount: 0,
        totalCount: options.tests.length,
        durationMs: timeoutMs,
        logs: [],
        error: `执行超时（>${timeoutMs}ms），检测到疑似死循环或复杂度过高，Web Worker 沙箱已自动强制终止线程。`,
        results: options.tests.map((tc) => ({
          id: tc.id,
          label: tc.label,
          hidden: Boolean(tc.hidden),
          passed: false,
          expected: tc.expected,
          actual: null,
          error: `运行超时（>${timeoutMs}ms）`,
          durationMs: timeoutMs,
        })),
      });
    }, timeoutMs);

    worker.onmessage = (evt: MessageEvent<SandboxRunReport>) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      worker.terminate();
      resolve(evt.data);
    };

    worker.onerror = (evt) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      worker.terminate();
      const message = evt.message || '代码存在语法错误，无法在沙箱中编译执行';
      resolve({
        status: 'error',
        passedCount: 0,
        totalCount: options.tests.length,
        durationMs: Math.max(1, Math.round(performance.now() - started)),
        logs: [],
        error: message,
        results: options.tests.map((tc) => ({
          id: tc.id,
          label: tc.label,
          hidden: Boolean(tc.hidden),
          passed: false,
          expected: tc.expected,
          actual: null,
          error: message,
          durationMs: 0,
        })),
      });
    };

    worker.postMessage({
      code: options.code,
      functionName: options.functionName,
      tests: options.tests,
    });
  });
}
