// 浏览器 Web Worker 独立安全沙箱执行器
// 隔离于主线程运行用户编写的 JS/TS 小函数，支持同步与 async/await 测试用例，主线程 2000ms 超时强制 terminate 防死循环

function deepEqual(a, b) {
  if (Object.is(a, b)) return true;
  if (typeof a !== typeof b || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
      if (!deepEqual(a[i], b[i])) return false;
    }
    return true;
  }
  if (typeof a === 'object') {
    const keysA = Object.keys(a);
    const keysB = Object.keys(b);
    if (keysA.length !== keysB.length) return false;
    for (const k of keysA) {
      if (!Object.prototype.hasOwnProperty.call(b, k)) return false;
      if (!deepEqual(a[k], b[k])) return false;
    }
    return true;
  }
  return false;
}

/**
 * 轻量剥离常见基础 TypeScript 参数/返回值类型标注，让同学直接写简单 TS 语法也能在浏览器沙箱跑通
 */
function stripSimpleTs(code) {
  return code
    .replace(/\bexport\s+/g, '')
    .replace(/:\s*(number|string|boolean|any|unknown|void|never|object)(\[\])*/g, '');
}

self.onmessage = async function (event) {
  const { code, functionName, tests } = event.data;
  const startedAll = performance.now();
  const logs = [];

  const sandboxConsole = {
    log: (...args) => logs.push(args.map((x) => safeStringify(x)).join(' ')),
    warn: (...args) => logs.push('[warn] ' + args.map((x) => safeStringify(x)).join(' ')),
    error: (...args) => logs.push('[error] ' + args.map((x) => safeStringify(x)).join(' ')),
  };

  function safeStringify(val) {
    try {
      if (typeof val === 'string') return val;
      return JSON.stringify(val);
    } catch {
      return String(val);
    }
  }

  try {
    const executable = stripSimpleTs(code);
    const results = [];

    for (const tc of tests) {
      const t0 = performance.now();
      try {
        let actual;
        if (tc.customExpression) {
          const runner = new Function(
            'console',
            `${executable}\nreturn (${tc.customExpression});`
          );
          actual = await runner(sandboxConsole);
        } else {
          const factory = new Function(
            'console',
            `${executable}\nif (typeof ${functionName} !== 'function') { throw new Error('未找到函数 ${functionName}，请检查函数名拼写'); }\nreturn ${functionName};`
          );
          const fn = factory(sandboxConsole);
          const clonedArgs = JSON.parse(JSON.stringify(tc.args || []));
          actual = await fn(...clonedArgs);
        }

        // 针对两数之和这类顺序无关的返回结果做兼容处理
        let passed = deepEqual(actual, tc.expected);
        if (
          !passed &&
          functionName === 'twoSum' &&
          Array.isArray(actual) &&
          Array.isArray(tc.expected) &&
          actual.length === 2 &&
          tc.expected.length === 2
        ) {
          passed =
            (actual[0] === tc.expected[1] && actual[1] === tc.expected[0]) ||
            deepEqual(actual, tc.expected);
        }

        results.push({
          id: tc.id,
          label: tc.label,
          hidden: Boolean(tc.hidden),
          passed,
          expected: tc.expected,
          actual,
          durationMs: Math.max(1, Math.round(performance.now() - t0)),
        });
      } catch (err) {
        results.push({
          id: tc.id,
          label: tc.label,
          hidden: Boolean(tc.hidden),
          passed: false,
          expected: tc.expected,
          actual: null,
          error: err && err.message ? err.message : String(err),
          durationMs: Math.max(1, Math.round(performance.now() - t0)),
        });
      }
    }

    const passedCount = results.filter((r) => r.passed).length;
    self.postMessage({
      status: passedCount === results.length ? 'passed' : 'failed',
      passedCount,
      totalCount: results.length,
      durationMs: Math.max(1, Math.round(performance.now() - startedAll)),
      results,
      logs: logs.slice(0, 20),
    });
  } catch (err) {
    self.postMessage({
      status: 'error',
      passedCount: 0,
      totalCount: tests.length,
      durationMs: Math.max(1, Math.round(performance.now() - startedAll)),
      results: tests.map((tc) => ({
        id: tc.id,
        label: tc.label,
        hidden: Boolean(tc.hidden),
        passed: false,
        expected: tc.expected,
        actual: null,
        error: err && err.message ? err.message : String(err),
        durationMs: 0,
      })),
      error: err && err.message ? err.message : String(err),
      logs: logs.slice(0, 20),
    });
  }
};
