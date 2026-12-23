import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser, LEGACY_SHARED_DEMO_EMAIL } from '@/lib/auth';

/**
 * 获取当前访客/账号最近的模拟面试足迹（解决离开面试室后找不回进度与复盘的问题）
 */
export async function GET() {
  const user = await getCurrentUser();
  if (!user || user.email === LEGACY_SHARED_DEMO_EMAIL || user.role === 'demo') {
    return NextResponse.json({ sessions: [] });
  }

  const rows = await prisma.interviewSession.findMany({
    where: { userId: user.id },
    orderBy: { updatedAt: 'desc' },
    take: 15,
    select: {
      id: true,
      title: true,
      targetRole: true,
      stage: true,
      roundCount: true,
      maxRounds: true,
      repoContextJson: true,
      debriefReportJson: true,
      updatedAt: true,
      createdAt: true,
    },
  });

  const sessions = rows.map((row) => {
    let meta: {
      companyName?: string;
      companyTierLabel?: string;
      interviewStyle?: string;
      interviewStyleLabel?: string;
      focusClaimText?: string;
    } = {};
    try {
      if (row.repoContextJson) {
        const parsed = JSON.parse(row.repoContextJson);
        meta = parsed?.__sessionMeta || {};
      }
    } catch {
      // ignore
    }

    let overallScore: number | null = null;
    try {
      if (row.debriefReportJson) {
        const rep = JSON.parse(row.debriefReportJson);
        if (typeof rep?.overallScore === 'number') overallScore = rep.overallScore;
      }
    } catch {
      // ignore
    }

    return {
      id: row.id,
      title: row.title,
      targetRole: row.targetRole,
      stage: row.stage as 'project_deep_dive' | 'coding' | 'completed',
      roundCount: row.roundCount,
      maxRounds: row.maxRounds,
      companyName: meta.companyName || '',
      companyTierLabel: meta.companyTierLabel || '',
      interviewStyle: meta.interviewStyle || 'strict',
      interviewStyleLabel: meta.interviewStyleLabel || '',
      isSingleClaimDrill: Boolean(meta.focusClaimText),
      overallScore,
      updatedAt: row.updatedAt,
      createdAt: row.createdAt,
    };
  });

  return NextResponse.json({ sessions });
}
