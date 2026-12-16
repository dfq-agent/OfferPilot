import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getOrCreateDemoUser } from '@/lib/auth';
import { runCoachAgent } from '@/lib/agents/interview-graph';

export const maxDuration = 60;

export async function POST(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getOrCreateDemoUser();
    const { id } = await context.params;

    const session = await prisma.interviewSession.findFirst({
      where: { id, userId: user.id },
      include: { submissions: true },
    });
    if (!session) {
      return NextResponse.json({ error: '面试会话不存在' }, { status: 404 });
    }

    const messages = JSON.parse(session.messagesJson);
    const radarHistory = JSON.parse(session.radarHistoryJson);

    const coachRes = await runCoachAgent({
      targetRole: session.targetRole,
      messages,
      radarHistory,
      submissions: session.submissions.map((s) => ({
        problemSlug: s.problemSlug,
        status: s.status,
        passedCount: s.passedCount,
        totalCount: s.totalCount,
        durationMs: s.durationMs,
      })),
    });

    const prevTraces = JSON.parse(session.agentTraceJson);
    prevTraces.push(coachRes.trace);

    await prisma.interviewSession.update({
      where: { id: session.id },
      data: {
        stage: 'completed',
        debriefReportJson: JSON.stringify(coachRes.report),
        agentTraceJson: JSON.stringify(prevTraces.slice(-30)),
        totalTokens: { increment: coachRes.tokensUsed },
      },
    });

    return NextResponse.json({
      report: coachRes.report,
      trace: coachRes.trace,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : '生成复盘报告失败' },
      { status: 500 }
    );
  }
}
