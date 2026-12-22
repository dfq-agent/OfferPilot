import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { getCurrentUser, getOrCreateSessionUser, LEGACY_SHARED_DEMO_EMAIL } from '@/lib/auth';
import { callLlmJson, extractLlmOverrideFromRequest } from '@/lib/llm';
import { checkDailyBudget, checkIpRateLimit, extractClientIp } from '@/lib/rate-limit';
import { structuredResumeToPlainText, type StructuredResume } from '@/lib/resume-schema';

export const maxDuration = 60;

export async function GET() {
  const user = await getCurrentUser();
  if (!user || user.email === LEGACY_SHARED_DEMO_EMAIL || user.role === 'demo') {
    return NextResponse.json({ applications: [], todayAppliedCount: 0 });
  }
  const rows = await prisma.jobApplication.findMany({
    where: { userId: user.id },
    orderBy: { updatedAt: 'desc' },
    take: 60,
  });

  const todayPrefix = new Date().toISOString().slice(0, 10);
  const todayAppliedCount = rows.filter(
    (r) => r.appliedAt && r.appliedAt.toISOString().slice(0, 10) === todayPrefix
  ).length;

  return NextResponse.json({ applications: rows, todayAppliedCount });
}

const CreateAppSchema = z.object({
  company: z.string().min(1).max(80),
  role: z.string().min(1).max(80),
  city: z.string().max(40).optional().default(''),
  channel: z.string().max(40).optional().default('Boss直聘'),
  jdText: z.string().max(6000).optional().default(''),
  status: z
    .enum(['planned', 'applied', 'read', 'interview', 'written_test', 'offer', 'rejected'])
    .optional()
    .default('planned'),
  variantId: z.string().optional(),
  hrGreeting: z.string().max(1000).optional().default(''),
  followUpMessage: z.string().max(600).optional().default(''),
  notes: z.string().max(2000).optional().default(''),
  autoGenerateIcebreaker: z.boolean().optional().default(true),
});

const IcebreakerSchema = z.object({
  hrGreeting: z.string(),
  followUpMessage: z.string(),
});

export async function POST(req: Request) {
  try {
    const user = await getOrCreateSessionUser();
    const override = extractLlmOverrideFromRequest(req);
    const ip = extractClientIp(req);
    const body = CreateAppSchema.parse(await req.json());

    let hrGreeting = body.hrGreeting.trim();
    let followUpMessage = body.followUpMessage.trim();

    if (!hrGreeting && body.autoGenerateIcebreaker) {
      const latestDoc = await prisma.resumeDocument.findFirst({
        where: { userId: user.id },
        orderBy: { updatedAt: 'desc' },
      });
      const resumeSummary = latestDoc
        ? structuredResumeToPlainText(JSON.parse(latestDoc.dataJson) as StructuredResume).slice(0, 1500)
        : `计算机应届生，求职方向：${body.role}`;

      const allowLlm =
        Boolean(override) ||
        (checkIpRateLimit(`icebreaker:${ip}`, 30, 60_000).allowed && (await checkDailyBudget()).allowed);

      if (allowLlm) {
        try {
          const res = await callLlmJson({
            system: `你是熟悉 2026 Boss 直聘招聘端机制的计算机求职教练。
Boss 直聘 HR 列表页只显示打招呼的**前 17 个字**！
请生成：
1. hrGreeting（80-115字）：前 17 字必须直给「应届科班 + 最硬核匹配技术栈或可演示作品」，绝不说“您好，对贵司很感兴趣”这种废话，绝不吹嘘 GitHub Star 或编造假实习，语气真诚务实、说明随时可到岗实习；
2. followUpMessage（40-65字）：如果已读不回 24–48 小时后温和跟进一次，不卑微、主动提可附在线项目或代码复盘。
严格输出纯 JSON，不要包含英文双引号 "。`,
            prompt: `公司：${body.company}（${body.city || '目标城市'}）\n岗位：${body.role}\n渠道：${body.channel}\n岗位 JD：${body.jdText.slice(0, 1200) || '未提供'}\n候选人简历：${resumeSummary}\n\n输出 JSON：{"hrGreeting":"...","followUpMessage":"..."}`,
            schema: IcebreakerSchema,
            temperature: 0.3,
            maxTokens: 600,
            signal: AbortSignal.timeout(14_000),
            override,
          });
          hrGreeting = res.data.hrGreeting;
          followUpMessage = res.data.followUpMessage;
        } catch {
          // fallback below
        }
      }

      if (!hrGreeting) {
        hrGreeting = `27届软工应届+${body.role}，有独立上线可演示项目与完整代码复盘。看到贵司${body.company}在招，踏实肯干可尽快到岗，简历已备好期待沟通！`;
      }
      if (!followUpMessage) {
        followUpMessage = `您好，昨天发了${body.role}应聘消息看到已读，补充说明我有在线项目链接和核心复盘文档，随时方便发您审阅或约聊！`;
      }
    }

    const created = await prisma.jobApplication.create({
      data: {
        userId: user.id,
        company: body.company.trim(),
        role: body.role.trim(),
        city: body.city.trim(),
        channel: body.channel.trim() || 'Boss直聘',
        jdText: body.jdText.trim(),
        status: body.status,
        variantId: body.variantId || null,
        hrGreeting,
        followUpMessage,
        notes: body.notes.trim(),
        appliedAt: body.status !== 'planned' ? new Date() : null,
      },
    });

    return NextResponse.json({ application: created });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : '创建投递记录失败' },
      { status: 400 }
    );
  }
}

const PatchAppSchema = z.object({
  id: z.string().min(1),
  status: z
    .enum(['planned', 'applied', 'read', 'interview', 'written_test', 'offer', 'rejected'])
    .optional(),
  variantId: z.string().nullable().optional(),
  sessionId: z.string().nullable().optional(),
  hrGreeting: z.string().max(1000).optional(),
  followUpMessage: z.string().max(600).optional(),
  notes: z.string().max(2000).optional(),
  jdText: z.string().max(6000).optional(),
});

export async function PATCH(req: Request) {
  try {
    const user = await getOrCreateSessionUser();
    const body = PatchAppSchema.parse(await req.json());
    const existing = await prisma.jobApplication.findFirst({
      where: { id: body.id, userId: user.id },
    });
    if (!existing) {
      return NextResponse.json({ error: '投递记录不存在' }, { status: 404 });
    }

    const shouldStampApplied =
      body.status && body.status !== 'planned' && !existing.appliedAt;

    const updated = await prisma.jobApplication.update({
      where: { id: body.id },
      data: {
        ...(body.status ? { status: body.status } : {}),
        ...(body.variantId !== undefined ? { variantId: body.variantId } : {}),
        ...(body.sessionId !== undefined ? { sessionId: body.sessionId } : {}),
        ...(body.hrGreeting !== undefined ? { hrGreeting: body.hrGreeting } : {}),
        ...(body.followUpMessage !== undefined ? { followUpMessage: body.followUpMessage } : {}),
        ...(body.notes !== undefined ? { notes: body.notes } : {}),
        ...(body.jdText !== undefined ? { jdText: body.jdText } : {}),
        ...(shouldStampApplied ? { appliedAt: new Date() } : {}),
      },
    });

    return NextResponse.json({ application: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : '更新投递记录失败' },
      { status: 400 }
    );
  }
}

export async function DELETE(req: Request) {
  try {
    const user = await getOrCreateSessionUser();
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    if (!id) {
      return NextResponse.json({ error: '缺少投递记录 id' }, { status: 400 });
    }
    await prisma.jobApplication.deleteMany({
      where: { id, userId: user.id },
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : '删除失败' },
      { status: 500 }
    );
  }
}
