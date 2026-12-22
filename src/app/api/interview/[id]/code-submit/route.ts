import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { getOrCreateDemoUser } from '@/lib/auth';

const CodeSubmitSchema = z.object({
  problemSlug: z.string().min(1),
  code: z.string().min(1).max(15000),
  language: z.enum(['javascript', 'java', 'python', 'cpp', 'go']).optional().default('javascript'),
  passedCount: z.number().int().min(0),
  totalCount: z.number().int().min(0),
  status: z.enum(['passed', 'failed', 'timeout', 'error', 'reviewed']),
  durationMs: z.number().int().min(0),
  results: z.array(z.any()),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getOrCreateDemoUser();
    const { id } = await context.params;
    const body = CodeSubmitSchema.parse(await req.json());

    const session = await prisma.interviewSession.findFirst({
      where: { id, userId: user.id },
    });
    if (!session) {
      return NextResponse.json({ error: '面试会话不存在' }, { status: 404 });
    }

    const submission = await prisma.codeSubmission.create({
      data: {
        sessionId: session.id,
        problemSlug: body.problemSlug,
        code: body.code,
        passedCount: body.passedCount,
        totalCount: body.totalCount,
        status: body.status,
        durationMs: body.durationMs,
        resultsJson: JSON.stringify(body.results),
      },
    });

    // 记录代码提交轨迹到会话
    const prevTraces = JSON.parse(session.agentTraceJson);
    prevTraces.push({
      node: body.status === 'reviewed' ? 'multilang_code_review' : 'web_worker_sandbox',
      roleLabel: body.status === 'reviewed' ? `${body.language.toUpperCase()} 代码评审` : 'Web Worker 代码沙箱',
      status: body.status === 'passed' || body.status === 'reviewed' ? 'ok' : 'fallback',
      durationMs: body.durationMs,
      detail:
        body.status === 'reviewed'
          ? `提交 ${body.language.toUpperCase()} 代码（题目 ${body.problemSlug}）交由面试官逐行审查`
          : `题目 ${body.problemSlug} 判题状态: ${body.status}（通过 ${body.passedCount}/${body.totalCount}）`,
      timestamp: new Date().toISOString(),
    });

    await prisma.interviewSession.update({
      where: { id: session.id },
      data: {
        stage: session.stage === 'project_deep_dive' ? 'coding' : session.stage,
        activeProblemSlug: body.problemSlug,
        agentTraceJson: JSON.stringify(prevTraces.slice(-30)),
      },
    });

    return NextResponse.json({
      submission: {
        ...submission,
        results: body.results,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : '保存代码提交失败' },
      { status: 400 }
    );
  }
}
