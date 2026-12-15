import { prisma } from './prisma';

interface Bucket {
  count: number;
  resetAt: number;
}

const ipBuckets = new Map<string, Bucket>();

/**
 * 内存滑动窗口 IP 限流器（默认 60 秒内最多 30 次 AI/核心接口调用）
 */
export function checkIpRateLimit(
  ip: string,
  limit = 30,
  windowMs = 60_000
): { allowed: boolean; remaining: number; retryAfterSec: number } {
  const now = Date.now();
  const key = ip || 'local';
  const entry = ipBuckets.get(key);

  if (!entry || now > entry.resetAt) {
    ipBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, remaining: limit - 1, retryAfterSec: 0 };
  }

  if (entry.count >= limit) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSec: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)),
    };
  }

  entry.count += 1;
  return { allowed: true, remaining: limit - entry.count, retryAfterSec: 0 };
}

function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * 每日全站 Token 预算熔断检查，防止异常流量打穿 API 余额
 */
export async function checkDailyBudget(): Promise<{
  allowed: boolean;
  usedTokens: number;
  budget: number;
}> {
  const budget = Number(process.env.DAILY_TOKEN_BUDGET || '500000');
  const key = todayKey();
  const row = await prisma.dailyUsage.findUnique({ where: { dateKey: key } });
  const usedTokens = row?.totalTokens ?? 0;
  return {
    allowed: usedTokens < budget,
    usedTokens,
    budget,
  };
}

export async function recordTokenUsage(tokens: number): Promise<void> {
  if (!Number.isFinite(tokens) || tokens <= 0) return;
  const key = todayKey();
  await prisma.dailyUsage.upsert({
    where: { dateKey: key },
    update: {
      totalTokens: { increment: Math.round(tokens) },
      requestCount: { increment: 1 },
    },
    create: {
      dateKey: key,
      totalTokens: Math.round(tokens),
      requestCount: 1,
    },
  });
}

export function extractClientIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();
  return request.headers.get('x-real-ip') || '127.0.0.1';
}
