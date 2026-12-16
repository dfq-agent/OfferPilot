import { NextResponse } from 'next/server';
import { z } from 'zod';
import { checkDailyBudget, checkIpRateLimit, extractClientIp } from '@/lib/rate-limit';
import { inferTargetJdFromResume } from '@/lib/agents/interview-graph';

export const maxDuration = 60;

const InferReqSchema = z.object({
  rawResume: z.string().min(20).max(12000),
  hintRole: z.string().max(80).optional(),
});

export async function POST(req: Request) {
  try {
    const ip = extractClientIp(req);
    const rate = checkIpRateLimit(ip, 25, 60_000);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: `请求过于频繁，请 ${rate.retryAfterSec} 秒后再试` },
        { status: 429 }
      );
    }
    const budget = await checkDailyBudget();
    if (!budget.allowed) {
      return NextResponse.json({ error: '今日全站 Token 预算已触发熔断' }, { status: 429 });
    }

    const body = InferReqSchema.parse(await req.json());
    const result = await inferTargetJdFromResume({
      rawResume: body.rawResume,
      hintRole: body.hintRole,
    });

    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : '自动生成 JD 失败' },
      { status: 400 }
    );
  }
}
