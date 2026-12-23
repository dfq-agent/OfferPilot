import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { getOrCreateSessionUser } from '@/lib/auth';
import { applyAcceptedSuggestions } from '@/lib/resume-merge';
import { structuredResumeToPlainText, type StructuredResume } from '@/lib/resume-schema';
import { detectTrackHeuristic } from '@/lib/agents/interview-graph';
import {
  detectRoleTrack,
  resolveCompanyOrSmallStartup,
} from '@/data/china-companies';

export const maxDuration = 60;

const CreateSessionSchema = z.object({
  analysisId: z.string().optional(),
  documentId: z.string().optional(),
  variantId: z.string().optional(),
  claimId: z.string().optional(),
  applicationId: z.string().optional(),
  companyName: z.string().max(80).optional(),
  targetRole: z.string().optional(),
  targetJd: z.string().max(6000).optional(),
  companyIntelBrief: z.string().max(2500).optional(),
  interviewStyle: z.enum(['auto', 'pragmatic', 'balanced', 'strict']).optional().default('auto'),
  recommendedProblemSlug: z.string().optional(),
});

export async function POST(req: Request) {
  try {
    const user = await getOrCreateSessionUser();
    const body = CreateSessionSchema.parse(await req.json());

    let resumeSnapshot = '应聘计算机软件开发工程师';
    let effectiveRole = body.targetRole?.trim() || '';
    let effectiveCompany = body.companyName?.trim() || '';
    let effectiveJd = body.targetJd?.trim() || '';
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
        if (!effectiveCompany && claim.sourceCompany) {
          effectiveCompany = claim.sourceCompany;
        }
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
        effectiveCompany = effectiveCompany || variant.companyName || '';
        effectiveRole = effectiveRole || variant.targetRole;
        effectiveJd = effectiveJd || variant.targetJd || '';
      }
    } else if (body.documentId) {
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

    // 核心升级：按目标公司与岗位自动识别真实厂级与面风（例如「字节跳动」绝不再误判成「中小厂务实一面」！）
    const companyProfile = resolveCompanyOrSmallStartup(
      effectiveCompany,
      `${effectiveRole}\n${effectiveJd.slice(0, 400)}`
    );
    const resolvedStyle: 'pragmatic' | 'balanced' | 'strict' =
      body.interviewStyle === 'auto' ? companyProfile.interviewStyle : body.interviewStyle;

    const companyDisplay = companyProfile.isKnownCompany
      ? companyProfile.canonicalName
      : effectiveCompany;

    const styleLabel =
      resolvedStyle === 'strict'
        ? companyProfile.isKnownCompany
          ? `${companyProfile.tierLabel} · 高压深挖面`
          : '高强度压力深挖面'
        : resolvedStyle === 'balanced'
        ? `${companyProfile.tierLabel} · 均衡深挖面`
        : '中小厂务实一面';

    // 构建注入给面试官的真实企业考情简报
    const autoIntelBrief = [
      `目标企业：${companyProfile.canonicalName}（${companyProfile.tierLabel}）`,
      `典型面试节奏：${companyProfile.typicalRounds}`,
      `企业高频考察特征：${companyProfile.traits.join('；')}`,
      `算法与编程风格：${companyProfile.algoBar}`,
      body.companyIntelBrief?.trim() ? `补充面经与 JD 情报：\n${body.companyIntelBrief.trim()}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    const track = detectRoleTrack(effectiveRole, effectiveJd);
    if (!problemSlugCandidate) {
      problemSlugCandidate =
        track.recommendedSlugs[0] ||
        detectTrackHeuristic(`${effectiveRole}\n${resumeSnapshot}`).defaultSlug;
    }

    const problemRow = await prisma.codeProblem.findUnique({
      where: { slug: problemSlugCandidate },
    });
    const activeProblemSlug = problemRow ? problemRow.slug : 'two-sum';

    const roleHeadline =
      companyDisplay && !effectiveRole.includes(companyDisplay)
        ? `${companyDisplay} · ${effectiveRole}`
        : effectiveRole;

    const firstQuestion = focusClaimText
      ? `我看你简历上写了这一句：「${focusClaimText}」。我们先死磕这一块，不用背术语——请直接用大白话告诉我：当时为什么要做这个功能，你具体是怎么实现的？`
      : outline[0]?.question ||
        (resolvedStyle === 'strict'
          ? `我看过你应聘「${roleHeadline}」的简历了，我们直接进入正题：挑你简历里最核心的一段项目或实习经历，1 分钟讲清楚它的核心架构、你的真实分工，以及遇到过最棘手的一次边界故障怎么排查解决的。`
          : resolvedStyle === 'balanced'
          ? `你好，欢迎参加今天「${roleHeadline}」的技术一面。我们先从你的简历切入：挑一个你最熟悉、投入最多的项目或实习模块，讲讲它解决了什么实际问题，你负责的核心实现和踩过的坑。`
          : `你好，欢迎参加今天「${roleHeadline}」的务实一面！不用紧张，想到哪说到哪就行：先简单介绍一下自己，再重点讲讲你简历上主打的项目是干嘛的、哪一块是你亲手写通的？`);

    const openingIntro =
      resolvedStyle === 'strict'
        ? `你好，今天按「${companyDisplay || '一线大厂'}」的真实技术一面标准来面（${styleLabel}），我会顺着你的回答往底层和边界连续深挖，不会客套。`
        : resolvedStyle === 'balanced'
        ? `你好，今天按「${companyDisplay || companyProfile.tierLabel}」的技术一面节奏来聊（${styleLabel}），重点看基本功扎实度、项目真实性与问题排查思路。`
        : `你好，今天按中小厂务实一面节奏来聊，重点看项目真实动手能力、基本功和上手速度。`;

    const openingMessage = {
      role: 'assistant' as const,
      content: focusClaimText
        ? `【5 分钟单点防穿帮突击 · ${styleLabel}】\n\n${firstQuestion}`
        : `${openingIntro}${githubUrl ? '我也看到了你附上的项目仓库链接。' : ''}\n\n第 1 个问题：${firstQuestion}`,
      timestamp: new Date().toISOString(),
    };

    const metaEnvelope = {
      ...(repoContextRaw || {}),
      __sessionMeta: {
        companyName: companyDisplay || '',
        companyTier: companyProfile.tier,
        companyTierLabel: companyProfile.tierLabel,
        interviewStyle: resolvedStyle,
        interviewStyleLabel: styleLabel,
        companyIntelBrief: autoIntelBrief.slice(0, 2200),
        claimId: body.claimId || null,
        focusClaimText: focusClaimText || null,
        targetJd: effectiveJd.slice(0, 2000) || null,
      },
    };

    const session = await prisma.interviewSession.create({
      data: {
        userId: user.id,
        analysisId: body.analysisId || null,
        title: focusClaimText
          ? `单点防穿帮 · ${focusClaimText.slice(0, 18)}`
          : `${roleHeadline} · ${styleLabel}`,
        targetRole: roleHeadline,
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
            detail: `目标：${roleHeadline}｜模式：${styleLabel}｜预设手撕题：${activeProblemSlug}`,
            timestamp: new Date().toISOString(),
          },
        ]),
        activeProblemSlug,
      },
    });

    if (body.applicationId) {
      await prisma.jobApplication.updateMany({
        where: { id: body.applicationId, userId: user.id },
        data: { sessionId: session.id },
      });
    }

    return NextResponse.json({
      sessionId: session.id,
      companyName: companyDisplay,
      interviewStyle: resolvedStyle,
      interviewStyleLabel: styleLabel,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : '创建面试会话失败' },
      { status: 400 }
    );
  }
}
