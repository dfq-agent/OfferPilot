'use client';

import type { TestCaseSpec } from '@/data/problems';
import type { SandboxCaseResult, SandboxRunReport } from '@/lib/sandbox/judge-runner';
import { toSnakeCase } from '@/lib/coding-languages';

interface PyodideInterface {
  runPythonAsync: (code: string) => Promise<unknown>;
  globals: {
    set: (key: string, val: unknown) => void;
    delete: (key: string) => void;
  };
}

let pyodidePromise: Promise<PyodideInterface> | null = null;

const PYODIDE_CDN = 'https://cdn.jsdelivr.net/pyodide/v0.26.2/full/pyodide.js';

function loadScriptOnce(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${src}"]`);
    if (existing) {
      if ((window as unknown as { loadPyodide?: unknown }).loadPyodide) {
        resolve();
        return;
      }
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('加载 Python WASM 脚本失败')), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('无法加载 Pyodide CDN（请检查网络或切回 JavaScript 沙箱）'));
    document.head.appendChild(script);
  });
}

export async function getPyodide(): Promise<PyodideInterface> {
  if (typeof window === 'undefined') {
    throw new Error('Pyodide 只能在浏览器端运行');
  }
  if (!pyodidePromise) {
    pyodidePromise = (async () => {
      await loadScriptOnce(PYODIDE_CDN);
      const loader = (window as unknown as {
        loadPyodide?: (opts: { indexURL: string }) => Promise<PyodideInterface>;
      }).loadPyodide;
      if (!loader) throw new Error('Pyodide 初始化失败');
      return loader({ indexURL: 'https://cdn.jsdelivr.net/pyodide/v0.26.2/full/' });
    })().catch((err) => {
      pyodidePromise = null;
      throw err;
    });
  }
  return pyodidePromise;
}

export interface AcmRunResult {
  stdout: string;
  stderr: string;
  durationMs: number;
  error?: string;
}

/**
 * 浏览器内 100% 真实运行 Python 3 ACM 标准输入输出 (sys.stdin -> sys.stdout)
 */
export async function runPythonAcmInBrowser(
  code: string,
  stdin: string
): Promise<AcmRunResult> {
  const started = performance.now();
  try {
    const py = await getPyodide();
    py.globals.set('__op_user_code', code);
    py.globals.set('__op_stdin_text', stdin);

    const jsonOut = String(
      await py.runPythonAsync(`
import sys, io, json, traceback

_old_in, _old_out, _old_err = sys.stdin, sys.stdout, sys.stderr
_out_buf, _err_buf = io.StringIO(), io.StringIO()
sys.stdin = io.StringIO(__op_stdin_text)
sys.stdout = _out_buf
sys.stderr = _err_buf
_err_msg = ""
_ns = {"__name__": "__main__"}
try:
    exec(__op_user_code, _ns)
except Exception:
    _err_msg = traceback.format_exc()
finally:
    sys.stdin, sys.stdout, sys.stderr = _old_in, _old_out, _old_err

json.dumps({
    "stdout": _out_buf.getvalue(),
    "stderr": _err_buf.getvalue(),
    "error": _err_msg
})
`)
    );
    const parsed = JSON.parse(jsonOut) as { stdout: string; stderr: string; error: string };
    return {
      stdout: parsed.stdout || '',
      stderr: parsed.stderr || '',
      error: parsed.error || undefined,
      durationMs: Math.max(1, Math.round(performance.now() - started)),
    };
  } catch (err) {
    return {
      stdout: '',
      stderr: '',
      error: err instanceof Error ? err.message : String(err),
      durationMs: Math.max(1, Math.round(performance.now() - started)),
    };
  }
}

/**
 * 浏览器内 100% 真实运行 Python 3 核心代码模式测试用例（公开 + 隐藏）
 */
export async function runPythonTestsInBrowser(params: {
  code: string;
  functionName: string;
  tests: TestCaseSpec[];
}): Promise<SandboxRunReport> {
  const started = performance.now();
  const runnableTests = params.tests.filter((t) => !t.customExpression);
  const pyFuncName = toSnakeCase(params.functionName);

  if (runnableTests.length === 0) {
    return {
      status: 'error',
      passedCount: 0,
      totalCount: params.tests.length,
      durationMs: 1,
      results: [],
      logs: [],
      error: '该题为特殊行为交互类题目，请切换到「ACM 模式」自定义输入测试，或切到 JavaScript 沙箱一键运行全部行为校验。',
    };
  }

  try {
    const py = await getPyodide();
    py.globals.set('__op_user_code', params.code);
    py.globals.set('__op_func_snake', pyFuncName);
    py.globals.set('__op_func_camel', params.functionName);
    py.globals.set('__op_tests_json', JSON.stringify(runnableTests));

    const raw = String(
      await py.runPythonAsync(`
import json, time, traceback

_ns = {}
_compile_err = ""
try:
    exec(__op_user_code, _ns)
except Exception:
    _compile_err = traceback.format_exc()

_fn = _ns.get(__op_func_snake) or _ns.get(__op_func_camel)
_tests = json.loads(__op_tests_json)
_results = []

if _compile_err:
    _out = {"error": _compile_err, "results": []}
elif not callable(_fn):
    _out = {"error": f"未找到函数 {__op_func_snake} 或 {__op_func_camel}，请保持模板函数名不变", "results": []}
else:
    for tc in _tests:
        t0 = time.perf_counter()
        try:
            args = tc.get("args") or []
            actual = _fn(*args)
            expected = tc.get("expected")
            passed = (actual == expected)
            _results.append({
                "id": tc["id"],
                "label": tc["label"],
                "hidden": bool(tc.get("hidden")),
                "passed": bool(passed),
                "expected": expected,
                "actual": actual,
                "durationMs": max(1, int((time.perf_counter() - t0) * 1000))
            })
        except Exception as e:
            _results.append({
                "id": tc["id"],
                "label": tc["label"],
                "hidden": bool(tc.get("hidden")),
                "passed": False,
                "expected": tc.get("expected"),
                "error": str(e),
                "durationMs": max(1, int((time.perf_counter() - t0) * 1000))
            })
    _out = {"error": "", "results": _results}

json.dumps(_out, default=str)
`)
    );

    const parsed = JSON.parse(raw) as { error: string; results: SandboxCaseResult[] };
    const durationMs = Math.max(1, Math.round(performance.now() - started));
    if (parsed.error) {
      return {
        status: 'error',
        passedCount: 0,
        totalCount: runnableTests.length,
        durationMs,
        results: [],
        logs: [],
        error: parsed.error,
      };
    }

    const passedCount = parsed.results.filter((r) => r.passed).length;
    return {
      status: passedCount === runnableTests.length ? 'passed' : 'failed',
      passedCount,
      totalCount: runnableTests.length,
      durationMs,
      results: parsed.results,
      logs: [],
    };
  } catch (err) {
    return {
      status: 'error',
      passedCount: 0,
      totalCount: runnableTests.length,
      durationMs: Math.max(1, Math.round(performance.now() - started)),
      results: [],
      logs: [],
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

/**
 * 浏览器内安全运行 JavaScript ACM 模式（隔离 Web Worker，2 秒防死循环强杀）
 */
export function runJsAcmInWorker(code: string, stdin: string, timeoutMs = 2000): Promise<AcmRunResult> {
  return new Promise((resolve) => {
    const started = performance.now();
    const workerSrc = `
self.onmessage = function(e) {
  const { code, stdin } = e.data;
  const logs = [];
  const console = {
    log: (...args) => logs.push(args.map(a => typeof a === 'object' ? JSON.stringify(a) : String(a)).join(' ')),
    error: (...args) => logs.push('[err] ' + args.join(' ')),
  };
  try {
    const fn = new Function('STDIN', 'console', code);
    fn(stdin, console);
    self.postMessage({ stdout: logs.join('\\n'), stderr: '', error: '' });
  } catch (err) {
    self.postMessage({ stdout: logs.join('\\n'), stderr: '', error: err && err.message ? err.message : String(err) });
  }
};
`;
    const blob = new Blob([workerSrc], { type: 'application/javascript' });
    const url = URL.createObjectURL(blob);
    const worker = new Worker(url);
    const timer = setTimeout(() => {
      worker.terminate();
      URL.revokeObjectURL(url);
      resolve({
        stdout: '',
        stderr: '',
        error: `代码运行超过 ${timeoutMs}ms（可能存在死循环），已被沙箱强杀保护`,
        durationMs: timeoutMs,
      });
    }, timeoutMs);

    worker.onmessage = (ev) => {
      clearTimeout(timer);
      worker.terminate();
      URL.revokeObjectURL(url);
      const data = ev.data as { stdout: string; stderr: string; error: string };
      resolve({
        stdout: data.stdout || '',
        stderr: data.stderr || '',
        error: data.error || undefined,
        durationMs: Math.max(1, Math.round(performance.now() - started)),
      });
    };
    worker.onerror = (ev) => {
      clearTimeout(timer);
      worker.terminate();
      URL.revokeObjectURL(url);
      resolve({
        stdout: '',
        stderr: '',
        error: ev.message || '执行异常',
        durationMs: Math.max(1, Math.round(performance.now() - started)),
      });
    };

    worker.postMessage({ code, stdin });
  });
}
