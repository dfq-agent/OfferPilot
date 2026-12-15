import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { getOrCreateDemoUser } from '@/lib/auth';

const CreateSessionSchema = z.object({
  analysisId: z.string().optional(),
  targetRole: z.string().optional(),
  recommendedProblemSlug: z.string().optional(),
});

export async function POST(req: Request) {
  try {
    const user = await getOrCreateDemoUser();
    const body = CreateSessionSchema.parse(await req.json());

    let analysis = null;
    if (body.analysisId) {
      analysis = await prisma.resumeAnalysis.findFirst({
        where: { id: body.analysisId, userId: user.id },
        include: { suggestions: true },
      });
    }

    // 把用户已点“采纳”的简历改写同步合入本场面试简历快照（实现“改完简历立刻进考场验证”）
    let resumeSnapshot = analysis?.rawResume || '应聘前端/全栈/AI应用开发工程师';
    if (analysis) {
      for (const s of analysis.suggestions) {
        if (s.accepted && resumeSnapshot.includes(s.originalText)) {
          resumeSnapshot = resumeSnapshot.replace(s.originalText, s.improvedText);
        }
      }
    }

    const outline: Array<{
      id: string;
      category: string;
      question: string;
      sourceBasis: string;
      followUpFocus: string;
    }> = analysis ? JSON.parse(analysis.outlineJson) : [];

    const acceptedCount = analysis
      ? analysis.suggestions.filter((s) => s.accepted).length
      : 0;

    const firstQuestion =
      outline[0]?.question ||
      '你好！欢迎来到 OfferPilot 模拟技术面试。请先结合你最有代表性的一个全栈或前端项目，讲一下它的整体架构和你在其中解决的最棘手的一个工程问题。';

    const openingMessage = {
      role: 'assistant' as const,
      content: `你好，我是本场主面试官。${
        acceptedCount > 0
          ? `我已经同步了你刚刚采纳的 ${acceptedCount} 处简历改写亮点，`
          : ''
      }${
        analysis?.githubUrl
          ? `并通过 MCP 工具阅读了你的项目仓库（${analysis.githubUrl}）。`
          : ''
      }\n\n本场面试分为 **项目深挖（最多 5 轮）→ 右侧代码手撕判题 → 复盘报告** 三个阶段，右侧雷达图会由后台评分官实时更新。\n\n我们直接进入第 1 题：\n${firstQuestion}`,
      timestamp: new Date().toISOString(),
    };

    // 校验推荐手撕题是否存在
    const problemSlugCandidate = body.recommendedProblemSlug || 'flat-to-tree';
    const problemRow = await prisma.codeProblem.findUnique({
      where: { slug: problemSlugCandidate },
    });
    const activeProblemSlug = problemRow ? problemRow.slug : 'two-sum';

    const session = await prisma.interviewSession.create({
      data: {
        userId: user.id,
        analysisId: analysis?.id || null,
        title: `${analysis?.targetRole || body.targetRole || 'AI 全栈开发工程师'} · 模拟技术面`,
        targetRole: analysis?.targetRole || body.targetRole || 'AI 全栈开发工程师',
        stage: 'project_deep_dive',
        roundCount: 0,
        maxRounds: 5,
        outlineJson: JSON.stringify(outline),
        repoContextJson: analysis?.repoSummaryJson || null,
        resumeSnapshot,
        messagesJson: JSON.stringify([openingMessage]),
        radarHistoryJson: JSON.stringify([]),
        latestRadarJson: JSON.stringify({
          depth: 60,
          principle: 60,
          edgeCase: 60,
          clarity: 60,
        }),
        agentTraceJson: JSON.stringify([
          {
            node: 'session_init',
            roleLabel: 'LangGraph 考场初始化',
            status: 'ok',
            durationMs: 12,
            detail: `载入 ${outline.length} 道考纲题（含 ${acceptedCount} 条新采纳简历亮点），预设手撕题：${activeProblemSlug}`,
            timestamp: new Date().toISOString(),
          },
        ]),
        activeProblemSlug,
      },
    });

    return NextResponse.json({ sessionId: session.id });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : '创建面试会话失败' },
      { status: 400 }
    );
  }
}
