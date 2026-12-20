import { NextResponse } from 'next/server';
import { z } from 'zod';
import { checkIpRateLimit, extractClientIp } from '@/lib/rate-limit';
import { searchKnowledgeBase } from '@/lib/rag/vector-store';

const SearchReqSchema = z.object({
  query: z.string().trim().min(1, '请输入检索关键词').max(500),
  track: z.enum(['all', 'frontend', 'fullstack', 'ai-agent', 'security']).default('all'),
  topK: z.number().int().min(1).max(10).default(4),
});

export async function GET(req: Request) {
  const ip = extractClientIp(req);
  const rate = checkIpRateLimit(ip, 60, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: `请求过于频繁，请 ${rate.retryAfterSec} 秒后再试` },
      { status: 429 }
    );
  }

  const url = new URL(req.url);
  const parsed = SearchReqSchema.safeParse({
    query: url.searchParams.get('q') || 'Next.js RSC 与 RAG 向量检索',
    track: url.searchParams.get('track') || 'all',
    topK: Number(url.searchParams.get('topK') || 4),
  });

  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const result = await searchKnowledgeBase(parsed.data.query, {
    track: parsed.data.track,
    topK: parsed.data.topK,
  });

  return NextResponse.json({
    query: parsed.data.query,
    track: parsed.data.track,
    ...result,
  });
}

export async function POST(req: Request) {
  const ip = extractClientIp(req);
  const rate = checkIpRateLimit(ip, 60, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: `请求过于频繁，请 ${rate.retryAfterSec} 秒后再试` },
      { status: 429 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: '无效的 JSON 请求体' }, { status: 400 });
  }

  const parsed = SearchReqSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const result = await searchKnowledgeBase(parsed.data.query, {
    track: parsed.data.track,
    topK: parsed.data.topK,
  });

  return NextResponse.json({
    query: parsed.data.query,
    track: parsed.data.track,
    ...result,
  });
}
