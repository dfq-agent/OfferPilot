import { NextResponse } from 'next/server';
import { z } from 'zod';
import { extractLlmOverrideFromRequest } from '@/lib/llm';
import { checkDailyBudget, checkIpRateLimit, extractClientIp } from '@/lib/rate-limit';
import { generateTargetBattlePlan } from '@/lib/company-intel';

export const maxDuration = 60;

const IntelReqSchema = z.object({
  company: z.string().max(80).optional().default(''),
  role: z.string().min(1).max(100),
  jd: z.string().max(6000).optional().default(''),
});

export async function POST(req: Request) {
  try {
    const body = IntelReqSchema.parse(await req.json());
    const override = extractLlmOverrideFromRequest(req);
    const ip = extractClientIp(req);

    let allowLlm = true;
    if (!override) {
      const rate = checkIpRateLimit(`intel:${ip}`, 35, 60_000);
      if (!rate.allowed) {
        return NextResponse.json(
          { error: `请求较频繁，请 ${rate.retryAfterSec} 秒后再试` },
          { status: 429 }
        );
      }
      const budget = await checkDailyBudget();
      if (!budget.allowed) {
        allowLlm = false;
      }
    }

    const plan = await generateTargetBattlePlan({
      company: body.company,
      role: body.role,
      jd: body.jd,
      override,
      allowLlm,
    });

    return NextResponse.json({ plan });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : '生成目标公司备战情报失败' },
      { status: 400 }
    );
  }
}
