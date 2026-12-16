import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { runRealAblationBenchmark } from '@/lib/eval/ablation';

export const maxDuration = 60;

export async function GET() {
  const [
    totalAnalyses,
    totalSuggestions,
    acceptedSuggestions,
    sessions,
    submissions,
    feedbacks,
    evalRuns,
    dailyUsage,
  ] = await Promise.all([
    prisma.resumeAnalysis.count(),
    prisma.resumeSuggestion.count(),
    prisma.resumeSuggestion.count({ where: { accepted: true } }),
    prisma.interviewSession.findMany({
      orderBy: { createdAt: 'desc' },
      take: 50,
      select: {
        id: true,
        title: true,
        stage: true,
        roundCount: true,
        totalTokens: true,
        avgLatencyMs: true,
        latestRadarJson: true,
        createdAt: true,
      },
    }),
    prisma.codeSubmission.findMany({
      orderBy: { createdAt: 'desc' },
      take: 100,
    }),
    prisma.userFeedback.findMany({
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: { user: { select: { name: true } } },
    }),
    prisma.evalRun.findMany({
      orderBy: { createdAt: 'desc' },
      take: 5,
    }),
    prisma.dailyUsage.findMany({
      orderBy: { dateKey: 'desc' },
      take: 7,
    }),
  ]);

  const adoptionRate =
    totalSuggestions > 0
      ? Math.round((acceptedSuggestions / totalSuggestions) * 100)
      : 0;

  const passedSubs = submissions.filter((s) => s.status === 'passed').length;
  const timeoutSubs = submissions.filter((s) => s.status === 'timeout').length;
  const sandboxPassRate =
    submissions.length > 0 ? Math.round((passedSubs / submissions.length) * 100) : 0;

  const avgRelevance =
    feedbacks.length > 0
      ? Number(
          (
            feedbacks.reduce((a, f) => a + f.relevanceScore, 0) / feedbacks.length
          ).toFixed(2)
        )
      : 0;
  const avgFairness =
    feedbacks.length > 0
      ? Number(
          (
            feedbacks.reduce((a, f) => a + f.gradingFairness, 0) / feedbacks.length
          ).toFixed(2)
        )
      : 0;
  const avgUsefulness =
    feedbacks.length > 0
      ? Number(
          (
            feedbacks.reduce((a, f) => a + f.usefulnessScore, 0) / feedbacks.length
          ).toFixed(2)
        )
      : 0;

  const totalTokens = sessions.reduce((a, s) => a + s.totalTokens, 0);
  const latencies = sessions.filter((s) => s.avgLatencyMs > 0).map((s) => s.avgLatencyMs);
  const avgLatencyMs =
    latencies.length > 0
      ? Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length)
      : 0;

  return NextResponse.json({
    overview: {
      totalAnalyses,
      totalSuggestions,
      acceptedSuggestions,
      adoptionRate,
      totalSessions: sessions.length,
      completedSessions: sessions.filter((s) => s.stage === 'completed').length,
      totalSubmissions: submissions.length,
      sandboxPassRate,
      timeoutBlockedCount: timeoutSubs,
      feedbackCount: feedbacks.length,
      avgRelevance,
      avgFairness,
      avgUsefulness,
      totalTokens,
      avgLatencyMs,
    },
    recentSessions: sessions.slice(0, 10).map((s) => ({
      ...s,
      latestRadar: JSON.parse(s.latestRadarJson),
    })),
    feedbacks,
    dailyUsage,
    evalRuns: evalRuns.map((r) => ({
      id: r.id,
      name: r.name,
      sampleCount: r.sampleCount,
      results: JSON.parse(r.resultsJson),
      summaryMarkdown: r.summaryMarkdown,
      createdAt: r.createdAt,
    })),
  });
}

export async function POST(req: Request) {
  try {
    const body = (await req.json().catch(() => ({}))) as { liveLlm?: boolean };
    const bench = await runRealAblationBenchmark(body.liveLlm !== false);
    const saved = await prisma.evalRun.create({
      data: {
        name: `三组消融实测 (${new Date().toLocaleString('zh-CN')})`,
        sampleCount: bench.details.length,
        resultsJson: JSON.stringify(bench),
        summaryMarkdown: bench.summaryMarkdown,
      },
    });

    return NextResponse.json({
      evalRun: {
        id: saved.id,
        name: saved.name,
        sampleCount: saved.sampleCount,
        results: bench,
        summaryMarkdown: saved.summaryMarkdown,
        createdAt: saved.createdAt,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : '运行消融评测失败' },
      { status: 500 }
    );
  }
}
