import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getOrCreateSessionUser } from '@/lib/auth';
import { extractLlmOverrideFromRequest } from '@/lib/llm';
import { runCoachAgent } from '@/lib/agents/interview-graph';

export const maxDuration = 60;

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getOrCreateSessionUser();
    const override = extractLlmOverrideFromRequest(req);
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
      override,
    });

    // 把本场复盘中暴露的薄弱题自动回写到「防穿帮账本」
    for (const qr of coachRes.report.questionReviews.slice(0, 3)) {
      const claimText = `[面试复盘] ${qr.topic}`.slice(0, 220);
      const exists = await prisma.defenseClaim.findFirst({
        where: { userId: user.id, claimText },
      });
      if (!exists) {
        await prisma.defenseClaim.create({
          data: {
            userId: user.id,
            sourceType: 'resume',
            section: `${session.targetRole.slice(0, 18)} · 面后薄弱项`,
            claimText,
            status: coachRes.report.overallScore >= 78 ? 'defended' : 'shaky',
            riskLevel: coachRes.report.overallScore >= 78 ? 'medium' : 'high',
            probeLadderJson: JSON.stringify([qr.topic, qr.candidatePerformance]),
            plainAnswer: qr.idealAnswer.slice(0, 1400),
            honestFallback: '这块我已整理出核心思路，正在结合具体边界场景深化练习。',
            practiceCount: 1,
            lastPracticedAt: new Date(),
          },
        });
      }
    }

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
