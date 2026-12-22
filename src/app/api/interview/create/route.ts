import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { getOrCreateSessionUser } from '@/lib/auth';
import { applyAcceptedSuggestions } from '@/lib/resume-merge';
import { structuredResumeToPlainText, type StructuredResume } from '@/lib/resume-schema';
import { detectTrackHeuristic } from '@/lib/agents/interview-graph';

export const maxDuration = 60;

const CreateSessionSchema = z.object({
  analysisId: z.string().optional(),
  documentId: z.string().optional(),
  variantId: z.string().optional(),
  claimId: z.string().optional(),
  applicationId: z.string().optional(),
  targetRole: z.string().optional(),
  targetJd: z.string().max(6000).optional(),
  interviewStyle: z.enum(['pragmatic', 'strict']).optional().default('strict'),
  recommendedProblemSlug: z.string().optional(),
});

export async function POST(req: Request) {
  try {
    const user = await getOrCreateSessionUser();
    const body = CreateSessionSchema.parse(await req.json());

    let resumeSnapshot = '应聘计算机软件开发工程师';
    let effectiveRole = body.targetRole?.trim() || '';
    let githubUrl: string | null = null;
    let repoContextRaw: Record<string, unknown> | null = null;
    let outline: Array<{
      id: string;
      category: string;
      question: string;
      sourceBasis: string;
      followUpFocus: string;
    }> = [];
    let focusClaimText = '';
    let maxRounds = 5;
    let problemSlugCandidate = body.recommendedProblemSlug || '';

    // 1. 支持直接从「防穿帮账本」某一条红灯卡启动「5 分钟单点死磕模式」
    if (body.claimId) {
      const claim = await prisma.defenseClaim.findFirst({
        where: { id: body.claimId, userId: user.id },
      });
      if (claim) {
        focusClaimText = claim.claimText;
        maxRounds = 3;
        const probes = JSON.parse(claim.probeLadderJson) as string[];
        outline = probes.map((p, idx) => ({
          id: `claim-${idx + 1}`,
          category: `单点深挖 L${idx + 1}`,
          question: p,
          sourceBasis: claim.section,
          followUpFocus: '连续追问直到讲清因果、原理与边界',
        }));
        if (claim.documentId) {
          const doc = await prisma.resumeDocument.findFirst({
            where: { id: claim.documentId, userId: user.id },
          });
          if (doc) {
            const parsedDoc = JSON.parse(doc.dataJson) as StructuredResume;
            resumeSnapshot = structuredResumeToPlainText(parsedDoc);
            effectiveRole = effectiveRole || parsedDoc.profile.targetRole || '软件开发工程师';
          }
        }
      }
    }

    // 2. 支持从「定制版简历 ResumeVariant」启动
    if (body.variantId) {
      const variant = await prisma.resumeVariant.findFirst({
        where: { id: body.variantId, userId: user.id },
      });
      if (variant) {
        const parsedVar = JSON.parse(variant.tailoredDataJson) as StructuredResume;
        resumeSnapshot = structuredResumeToPlainText(parsedVar);
        effectiveRole = effectiveRole || `${variant.companyName ? `${variant.companyName} · ` : ''}${variant.targetRole}`;
      }
    } else if (body.documentId) {
      // 3. 支持直接从「简历工坊母版 ResumeDocument」启动
      const doc = await prisma.resumeDocument.findFirst({
        where: { id: body.documentId, userId: user.id },
      });
      if (doc) {
        const parsedDoc = JSON.parse(doc.dataJson) as StructuredResume;
        resumeSnapshot = structuredResumeToPlainText(parsedDoc);
        effectiveRole = effectiveRole || parsedDoc.profile.targetRole || '软件开发工程师';
        githubUrl = doc.githubUrl || parsedDoc.profile.github || null;
      }
    } else if (body.analysisId) {
      // 4. 兼容旧版 ResumeAnalysis 启动
      const analysis = await prisma.resumeAnalysis.findFirst({
        where: { id: body.analysisId, userId: user.id },
        include: { suggestions: true },
      });
      if (analysis) {
        const merged = applyAcceptedSuggestions(analysis.rawResume, analysis.suggestions);
        resumeSnapshot = merged.mergedText;
        effectiveRole = effectiveRole || analysis.targetRole;
        githubUrl = analysis.githubUrl;
        outline = JSON.parse(analysis.outlineJson);
        if (analysis.repoSummaryJson) {
          repoContextRaw = JSON.parse(analysis.repoSummaryJson);
        }
      }
    } else if (!body.claimId) {
      // 自动拉取当前用户最新一份简历作为背景
      const latestDoc = await prisma.resumeDocument.findFirst({
        where: { userId: user.id },
        orderBy: { updatedAt: 'desc' },
      });
      if (latestDoc) {
        const parsedDoc = JSON.parse(latestDoc.dataJson) as StructuredResume;
        resumeSnapshot = structuredResumeToPlainText(parsedDoc);
        effectiveRole = effectiveRole || parsedDoc.profile.targetRole || '软件开发工程师';
      }
    }

    if (!effectiveRole) {
      effectiveRole = detectTrackHeuristic(resumeSnapshot).role;
    }

    if (!problemSlugCandidate) {
      problemSlugCandidate = detectTrackHeuristic(`${effectiveRole}\n${resumeSnapshot}`).defaultSlug;
    }

    // 校验推荐手撕题是否存在
    const problemRow = await prisma.codeProblem.findUnique({
      where: { slug: problemSlugCandidate },
    });
    const activeProblemSlug = problemRow ? problemRow.slug : 'two-sum';

    const styleLabel = body.interviewStyle === 'strict' ? '大厂压力拷打' : '中小厂务实一面';
    const firstQuestion = focusClaimText
      ? `我看你简历上写了这一句：「${focusClaimText}」。我们先死磕这一块，不用背术语——请直接用大白话告诉我：当时为什么要做这个功能，你具体是怎么实现的？`
      : outline[0]?.question ||
        (body.interviewStyle === 'strict'
          ? `我看过你应聘「${effectiveRole}」的简历了，我们直接进入正题：挑你简历里最有把握的一个项目，花 1 分钟讲清楚它的核心架构和你踩过最棘手的一个工程边界问题。`
          : `你好，欢迎参加今天「${effectiveRole}」的务实一面！不用紧张，想到哪说到哪就行：先用三四句大白话简单介绍一下自己，顺便聊聊你简历上主打的项目是干嘛的？`);

    const openingMessage = {
      role: 'assistant' as const,
      content: focusClaimText
        ? `【5 分钟单点防穿帮突击 · ${styleLabel}】\n\n${firstQuestion}`
        : `${body.interviewStyle === 'strict' ? '你好，今天这场是模拟技术深挖面，我会顺着你的回答往下追问细节，不会客套。' : '你好，今天我们按中小厂务实一面节奏来聊，重点看项目真实性和基本功。'}${githubUrl ? '我也看到了你附上的项目仓库链接。' : ''}\n\n第 1 个问题：${firstQuestion}`,
      timestamp: new Date().toISOString(),
    };

    const metaEnvelope = {
      ...(repoContextRaw || {}),
      __sessionMeta: {
        interviewStyle: body.interviewStyle,
        claimId: body.claimId || null,
        focusClaimText: focusClaimText || null,
        targetJd: body.targetJd?.slice(0, 2000) || null,
      },
    };

    const session = await prisma.interviewSession.create({
      data: {
        userId: user.id,
        analysisId: body.analysisId || null,
        title: focusClaimText
          ? `单点防穿帮 · ${focusClaimText.slice(0, 18)}`
          : `${effectiveRole} · ${styleLabel}`,
        targetRole: effectiveRole,
        stage: 'project_deep_dive',
        roundCount: 0,
        maxRounds,
        outlineJson: JSON.stringify(outline),
        repoContextJson: JSON.stringify(metaEnvelope),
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
            roleLabel: '考场初始化',
            status: 'ok',
            durationMs: 10,
            detail: `模式：${styleLabel}，预设手撕题：${activeProblemSlug}`,
            timestamp: new Date().toISOString(),
          },
        ]),
        activeProblemSlug,
      },
    });

    // 若从投递作战台启动，自动回写关联 sessionId
    if (body.applicationId) {
      await prisma.jobApplication.updateMany({
        where: { id: body.applicationId, userId: user.id },
        data: { sessionId: session.id },
      });
    }

    return NextResponse.json({ sessionId: session.id });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : '创建面试会话失败' },
      { status: 400 }
    );
  }
}
