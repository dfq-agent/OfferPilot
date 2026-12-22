import { NextResponse } from 'next/server';
import { callLlmText, extractLlmOverrideFromRequest } from '@/lib/llm';

export const maxDuration = 30;

export async function POST(req: Request) {
  try {
    const override = extractLlmOverrideFromRequest(req);
    if (!override) {
      return NextResponse.json(
        { error: '请先填写 API Key 再测试连通性' },
        { status: 400 }
      );
    }

    const res = await callLlmText({
      system: '你是一个连通性测试助手，请只回复 OK 两个字母。',
      messages: [{ role: 'user', content: 'ping' }],
      temperature: 0,
      maxTokens: 16,
      signal: AbortSignal.timeout(15_000),
      override,
    });

    return NextResponse.json({
      ok: true,
      provider: res.provider,
      latencyMs: res.latencyMs,
      reply: res.text.slice(0, 40),
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : '连接模型失败，请检查 Key、端点或模型名称',
      },
      { status: 400 }
    );
  }
}
