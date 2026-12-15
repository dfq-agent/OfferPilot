import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { getOrCreateDemoUser } from '@/lib/auth';

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getOrCreateDemoUser();
  const { id } = await context.params;

  const session = await prisma.interviewSession.findFirst({
    where: { id, userId: user.id },
    include: {
      submissions: { orderBy: { createdAt: 'desc' } },
      feedback: true,
    },
  });

  if (!session) {
    return NextResponse.json({ error: '面试会话不存在或无权访问' }, { status: 404 });
  }

  return NextResponse.json({
    session: {
      id: session.id,
      title: session.title,
      targetRole: session.targetRole,
      stage: session.stage,
      roundCount: session.roundCount,
      maxRounds: session.maxRounds,
      outline: JSON.parse(session.outlineJson),
      repoContext: session.repoContextJson ? JSON.parse(session.repoContextJson) : null,
      messages: JSON.parse(session.messagesJson),
      radarHistory: JSON.parse(session.radarHistoryJson),
      latestRadar: JSON.parse(session.latestRadarJson),
      agentTrace: JSON.parse(session.agentTraceJson),
      debriefReport: session.debriefReportJson ? JSON.parse(session.debriefReportJson) : null,
      activeProblemSlug: session.activeProblemSlug,
      totalTokens: session.totalTokens,
      avgLatencyMs: session.avgLatencyMs,
      submissions: session.submissions.map((s) => ({
        ...s,
        results: JSON.parse(s.resultsJson),
      })),
      feedback: session.feedback,
      createdAt: session.createdAt,
    },
  });
}

const PatchSessionSchema = z.object({
  stage: z.enum(['project_deep_dive', 'coding', 'completed']).optional(),
  activeProblemSlug: z.string().optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getOrCreateDemoUser();
    const { id } = await context.params;
    const body = PatchSessionSchema.parse(await req.json());

    const existing = await prisma.interviewSession.findFirst({
      where: { id, userId: user.id },
    });
    if (!existing) {
      return NextResponse.json({ error: '会话不存在' }, { status: 404 });
    }

    const updated = await prisma.interviewSession.update({
      where: { id },
      data: {
        ...(body.stage ? { stage: body.stage } : {}),
        ...(body.activeProblemSlug ? { activeProblemSlug: body.activeProblemSlug } : {}),
      },
    });

    return NextResponse.json({ ok: true, stage: updated.stage, activeProblemSlug: updated.activeProblemSlug });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : '更新会话失败' },
      { status: 400 }
    );
  }
}
