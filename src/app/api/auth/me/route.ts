import { NextResponse } from 'next/server';
import { getOrCreateDemoUser } from '@/lib/auth';
import { isLiveLlmConfigured } from '@/lib/llm';
import { checkDailyBudget } from '@/lib/rate-limit';

export async function GET() {
  const user = await getOrCreateDemoUser();
  const budget = await checkDailyBudget();
  return NextResponse.json({
    user,
    llmReady: isLiveLlmConfigured(),
    budget,
  });
}
