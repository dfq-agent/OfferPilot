import { NextResponse } from 'next/server';
import { z } from 'zod';
import { validateSafeHttpsBaseUrl } from '@/lib/llm';

export const maxDuration = 30;

const ExecuteSchema = z.object({
  language: z.enum(['java', 'cpp', 'go', 'python']),
  code: z.string().min(1).max(20000),
  stdin: z.string().max(10000).optional().default(''),
});

const PISTON_LANG_MAP: Record<string, { language: string; version: string; fileName: string }> = {
  java: { language: 'java', version: '*', fileName: 'Main.java' },
  cpp: { language: 'c++', version: '*', fileName: 'main.cpp' },
  go: { language: 'go', version: '*', fileName: 'main.go' },
  python: { language: 'python', version: '*', fileName: 'main.py' },
};

/**
 * 可选外置编译沙箱代理（兼容 Piston API）：
 * - 若站点环境变量或请求头配置了合规 Piston 沙箱地址，则真实编译并运行 Java/C++/Go ACM 标准输入输出；
 * - 未配置时诚实返回 engineAvailable: false，由前端明确提示并引导使用 Python 浏览器 WASM / JS 沙箱 / 面试官逐行评审，绝不造假编译！
 */
export async function POST(req: Request) {
  try {
    const body = ExecuteSchema.parse(await req.json());
    const customUrl = req.headers.get('x-op-compiler-url')?.trim();
    const pistonBase = customUrl || process.env.PISTON_API_URL?.trim() || '';

    if (!pistonBase) {
      return NextResponse.json({
        engineAvailable: false,
        message:
          '当前未配置 Java/C++/Go 外置编译沙箱，已自动切换为「面试官逐行逻辑与边界用例评审模式」（JavaScript 与 Python 支持浏览器本地 100% 真跑）。',
      });
    }

    const safeBase = validateSafeHttpsBaseUrl(pistonBase);
    const executeUrl = safeBase.endsWith('/execute') ? safeBase : `${safeBase}/api/v2/execute`;
    const langCfg = PISTON_LANG_MAP[body.language];

    const started = Date.now();
    const res = await fetch(executeUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        language: langCfg.language,
        version: langCfg.version,
        files: [{ name: langCfg.fileName, content: body.code }],
        stdin: body.stdin,
        run_timeout: 3000,
        compile_timeout: 8000,
      }),
      signal: AbortSignal.timeout(12_000),
    });

    if (!res.ok) {
      return NextResponse.json({
        engineAvailable: false,
        message: `外置编译沙箱暂不可用（HTTP ${res.status}），请改用「提交给面试官逐行评审」。`,
      });
    }

    const data = (await res.json()) as {
      compile?: { stdout?: string; stderr?: string; code?: number };
      run?: { stdout?: string; stderr?: string; code?: number; signal?: string };
    };

    return NextResponse.json({
      engineAvailable: true,
      durationMs: Date.now() - started,
      compileError: data.compile?.code ? data.compile.stderr || data.compile.stdout || '编译失败' : '',
      stdout: data.run?.stdout || '',
      stderr: data.run?.stderr || '',
      exitCode: data.run?.code ?? 0,
    });
  } catch (err) {
    return NextResponse.json(
      {
        engineAvailable: false,
        message: err instanceof Error ? err.message : '编译执行失败',
      },
      { status: 400 }
    );
  }
}
