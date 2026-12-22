import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { getOrCreateSessionUser } from '@/lib/auth';
import { callLlmJson, extractLlmOverrideFromRequest } from '@/lib/llm';
import { checkDailyBudget, checkIpRateLimit, extractClientIp } from '@/lib/rate-limit';

export const maxDuration = 60;

const RescueSchema = z.object({
  plainRescue3Sentences: z.string(),
  honestFallback: z.string(),
  retryQuestion: z.string(),
  coreConcept: z.string().default('核心考点'),
});

/**
 * 「我卡壳了 · 救命卡」：
 * 读取面试官刚问的最后一道题，即时生成「3 句大白话救命思路 + 诚实兜底话术 + 换问法复考题」，
 * 并自动把这条卡壳点标记为 🟡 shaky 存入用户的「防穿帮账本」供考前 5 分钟速览！
 */
export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getOrCreateSessionUser();
    const override = extractLlmOverrideFromRequest(req);
    const ip = extractClientIp(req);

    if (!override) {
      const rate = checkIpRateLimit(`rescue:${ip}`, 35, 60_000);
      if (!rate.allowed) {
        return NextResponse.json({ error: `请求较频繁，请 ${rate.retryAfterSec} 秒后再试` }, { status: 429 });
      }
      const budget = await checkDailyBudget();
      if (!budget.allowed) {
        return NextResponse.json(
          { error: '今日免费额度已达上限，可在右上角「模型设置」填入自有 Key 继续使用' },
          { status: 429 }
        );
      }
    }

    const { id } = await context.params;
    const session = await prisma.interviewSession.findFirst({
      where: { id, userId: user.id },
    });
    if (!session) {
      return NextResponse.json({ error: '面试会话不存在' }, { status: 404 });
    }

    const messages = JSON.parse(session.messagesJson) as Array<{ role: string; content: string }>;
    const lastQuestion =
      [...messages].reverse().find((m) => m.role === 'assistant')?.content ||
      '请讲讲你项目里最核心的工程实现和遇到的难点。';

    const system = `你是温和接地气的计算机面试急救教练。候选人在模拟面试里卡壳答不上来了！
请严格基于他的简历原文和面试官刚问的题，输出：
1. plainRescue3Sentences：用 **3 句纯大白话（像跟同学聊天一样，绝不堆生僻黑话，绝不替他编造简历里没有的虚假数据！）** 教他现在立刻能怎么接住这道题；
2. honestFallback：万一这块真没深入做过，怎么用 1 句诚实、踏实、不丢分的收口话术体面过关；
3. retryQuestion：换一种问法、针对同一个考点再考他一次的变体题；
4. coreConcept：用 4-10 个字总结这道题对应的考点名。
严格只输出纯 JSON，不要包含英文双引号 "。`;

    let rescue: z.infer<typeof RescueSchema>;
    try {
      const res = await callLlmJson({
        system,
        prompt: `目标岗位：${session.targetRole}\n候选人简历：\n${session.resumeSnapshot.slice(0, 1800)}\n\n面试官刚问的题：\n${lastQuestion.slice(0, 800)}\n\n输出 JSON：{"coreConcept":"...","plainRescue3Sentences":"第一，...；第二，...；第三，...","honestFallback":"...","retryQuestion":"..."}`,
        schema: RescueSchema,
        temperature: 0.25,
        maxTokens: 1000,
        signal: AbortSignal.timeout(16_000),
        override,
      });
      rescue = res.data;
    } catch {
      rescue = {
        coreConcept: '项目核心实现与兜底',
        plainRescue3Sentences:
          '第一，先说清楚当时是为了解决什么具体问题（痛点）；第二，用大白话按“输入 → 处理 → 返回”讲出你实际写过的那一步；第三，补一句你是怎么本地测试或用 F12/单测验证它没出 Bug 的。',
        honestFallback:
          '这块更底层的原理/高并发生产经验我目前还在补齐，在我这个项目里我先确保了主流程和基础边界校验跑通，后面我会把这块深挖补上。',
        retryQuestion: '换个问法：如果现在让你给完全不懂技术的新同学讲一下你刚才卡住的这个功能，它主要解决什么麻烦、出错时怎么兜底？',
      };
    }

    // 自动沉淀为 🟡 shaky 卡片进入防穿帮账本，确保跨场次不丢失
    const claimText = lastQuestion.replace(/\s+/g, ' ').trim().slice(0, 220);
    const existing = await prisma.defenseClaim.findFirst({
      where: { userId: user.id, claimText },
    });
    if (existing) {
      await prisma.defenseClaim.update({
        where: { id: existing.id },
        data: {
          status: existing.status === 'defended' ? 'shaky' : existing.status,
          plainAnswer: rescue.plainRescue3Sentences,
          honestFallback: rescue.honestFallback,
          practiceCount: { increment: 1 },
          lastPracticedAt: new Date(),
        },
      });
    } else {
      await prisma.defenseClaim.create({
        data: {
          userId: user.id,
          sourceType: 'resume',
          section: `卡壳急救 · ${rescue.coreConcept}`.slice(0, 40),
          claimText,
          status: 'shaky',
          riskLevel: 'high',
          probeLadderJson: JSON.stringify([lastQuestion.slice(0, 140), rescue.retryQuestion]),
          plainAnswer: rescue.plainRescue3Sentences,
          honestFallback: rescue.honestFallback,
          practiceCount: 1,
          lastPracticedAt: new Date(),
        },
      });
    }

    return NextResponse.json({ rescue, savedToDefenseLedger: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : '生成救命提示失败' },
      { status: 400 }
    );
  }
}
