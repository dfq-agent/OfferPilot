import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { getOrCreateDemoUser } from '@/lib/auth';
import { checkDailyBudget, checkIpRateLimit, extractClientIp } from '@/lib/rate-limit';
import { inspectGitHubRepoViaMcp } from '@/lib/mcp/github-mcp';
import { runOutlineAgent } from '@/lib/agents/interview-graph';

const AnalyzeReqSchema = z.object({
  targetRole: z.string().min(2).max(80),
  targetJd: z.string().min(10).max(6000),
  rawResume: z.string().min(20).max(12000),
  githubUrl: z.string().max(300).optional().default(''),
});

export async function GET() {
  const user = await getOrCreateDemoUser();
  const analyses = await prisma.resumeAnalysis.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: 'desc' },
    take: 8,
    include: {
      suggestions: true,
      sessions: {
        select: { id: true, stage: true, roundCount: true, createdAt: true },
        orderBy: { createdAt: 'desc' },
        take: 1,
      },
    },
  });

  return NextResponse.json({
    analyses: analyses.map((a) => {
      const cred = a.credibilityJson ? JSON.parse(a.credibilityJson) : null;
      return {
        id: a.id,
        targetRole: a.targetRole,
        githubUrl: a.githubUrl,
        overallScore: a.overallScore,
        scoreBreakdown: cred?.scoreBreakdown || null,
        matchedKeywords: cred?.matchedKeywords || [],
        missingKeywords: cred?.missingKeywords || [],
        keepAsIs: cred?.keepAsIs || [],
        trace: cred?.trace || null,
        strengths: JSON.parse(a.strengthsJson),
        gaps: JSON.parse(a.gapsJson),
        outline: JSON.parse(a.outlineJson),
        repoSummary: a.repoSummaryJson ? JSON.parse(a.repoSummaryJson) : null,
        suggestions: a.suggestions.map((s) => {
          const extra = s.extraJson ? JSON.parse(s.extraJson) : {};
          return {
            ...s,
            improvementTag: extra.improvementTag || 'STAR 工程深化',
            expectedScoreGain: extra.expectedScoreGain || '+3 分',
            interviewTrap: extra.interviewTrap || '',
          };
        }),
        latestSession: a.sessions[0] || null,
        latencyMs: a.latencyMs,
        createdAt: a.createdAt,
      };
    }),
  });
}

export async function POST(req: Request) {
  try {
    const ip = extractClientIp(req);
    const rate = checkIpRateLimit(ip, 20, 60_000);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: `请求过于频繁，请 ${rate.retryAfterSec} 秒后再试` },
        { status: 429 }
      );
    }

    const budget = await checkDailyBudget();
    if (!budget.allowed) {
      return NextResponse.json(
        { error: '今日全站 AI 预算额度已触发熔断保护，请明日再试' },
        { status: 429 }
      );
    }

    const user = await getOrCreateDemoUser();
    const parsed = AnalyzeReqSchema.parse(await req.json());

    // 1. 若填写了公开 GitHub 仓库链接，通过标准 MCP 协议拉取目录与关键源码
    const repoInfo = parsed.githubUrl?.trim()
      ? await inspectGitHubRepoViaMcp(parsed.githubUrl.trim())
      : null;

    // 2. 运行「出题官 Agent」完成 STAR 逐条诊断改写 + 专属 5 题考纲
    const agentRes = await runOutlineAgent({
      targetRole: parsed.targetRole,
      targetJd: parsed.targetJd,
      rawResume: parsed.rawResume,
      repoInfo,
    });

    const credibilityPayload = {
      scoreBreakdown: agentRes.diagnosis.scoreBreakdown,
      matchedKeywords: agentRes.diagnosis.matchedKeywords,
      missingKeywords: agentRes.diagnosis.missingKeywords,
      keepAsIs: agentRes.diagnosis.keepAsIs,
      trace: agentRes.trace,
    };

    // 3. 写入数据库（带 userId 隔离）
    const saved = await prisma.resumeAnalysis.create({
      data: {
        userId: user.id,
        targetRole: parsed.targetRole,
        targetJd: parsed.targetJd,
        rawResume: parsed.rawResume,
        githubUrl: parsed.githubUrl?.trim() || null,
        repoSummaryJson: repoInfo ? JSON.stringify(repoInfo) : null,
        mcpFilesJson: repoInfo ? JSON.stringify(repoInfo.files) : null,
        overallScore: Math.round(agentRes.diagnosis.overallScore),
        credibilityJson: JSON.stringify(credibilityPayload),
        strengthsJson: JSON.stringify(agentRes.diagnosis.strengths),
        gapsJson: JSON.stringify(agentRes.diagnosis.gaps),
        outlineJson: JSON.stringify(agentRes.diagnosis.outline),
        latencyMs: agentRes.latencyMs,
        tokensUsed: agentRes.tokensUsed,
        suggestions: {
          create: agentRes.diagnosis.suggestions.map((s) => ({
            section: s.section,
            issue: s.issue,
            severity: s.severity,
            originalText: s.originalText,
            improvedText: s.improvedText,
            rationale: s.rationale,
            extraJson: JSON.stringify({
              improvementTag: s.improvementTag,
              expectedScoreGain: s.expectedScoreGain,
              interviewTrap: s.interviewTrap,
            }),
            accepted: false,
          })),
        },
      },
      include: { suggestions: true },
    });

    return NextResponse.json({
      analysis: {
        id: saved.id,
        targetRole: saved.targetRole,
        githubUrl: saved.githubUrl,
        overallScore: saved.overallScore,
        scoreBreakdown: agentRes.diagnosis.scoreBreakdown,
        matchedKeywords: agentRes.diagnosis.matchedKeywords,
        missingKeywords: agentRes.diagnosis.missingKeywords,
        keepAsIs: agentRes.diagnosis.keepAsIs,
        strengths: agentRes.diagnosis.strengths,
        gaps: agentRes.diagnosis.gaps,
        outline: agentRes.diagnosis.outline,
        recommendedProblemSlug: agentRes.diagnosis.recommendedProblemSlug,
        repoSummary: repoInfo,
        suggestions: saved.suggestions.map((s) => {
          const extra = s.extraJson ? JSON.parse(s.extraJson) : {};
          return {
            ...s,
            improvementTag: extra.improvementTag || 'STAR 工程深化',
            expectedScoreGain: extra.expectedScoreGain || '+3 分',
            interviewTrap: extra.interviewTrap || '',
          };
        }),
        trace: agentRes.trace,
        latencyMs: saved.latencyMs,
        tokensUsed: saved.tokensUsed,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : '简历诊断失败' },
      { status: 400 }
    );
  }
}
