import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { getOrCreateDemoUser } from '@/lib/auth';

const FeedbackSchema = z.object({
  relevanceScore: z.number().int().min(1).max(5),
  gradingFairness: z.number().int().min(1).max(5),
  usefulnessScore: z.number().int().min(1).max(5),
  comment: z.string().max(600).optional().default(''),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getOrCreateDemoUser();
    const { id } = await context.params;
    const body = FeedbackSchema.parse(await req.json());

    const session = await prisma.interviewSession.findFirst({
      where: { id, userId: user.id },
    });
    if (!session) {
      return NextResponse.json({ error: '会话不存在' }, { status: 404 });
    }

    const saved = await prisma.userFeedback.upsert({
      where: { sessionId: session.id },
      update: {
        relevanceScore: body.relevanceScore,
        gradingFairness: body.gradingFairness,
        usefulnessScore: body.usefulnessScore,
        comment: body.comment,
      },
      create: {
        sessionId: session.id,
        userId: user.id,
        relevanceScore: body.relevanceScore,
        gradingFairness: body.gradingFairness,
        usefulnessScore: body.usefulnessScore,
        comment: body.comment,
      },
    });

    return NextResponse.json({ feedback: saved });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : '提交反馈失败' },
      { status: 400 }
    );
  }
}
