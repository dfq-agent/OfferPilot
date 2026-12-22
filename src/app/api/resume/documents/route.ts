import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { getCurrentUser, getOrCreateSessionUser, LEGACY_SHARED_DEMO_EMAIL } from '@/lib/auth';
import {
  parseRawTextToStructuredResume,
  StructuredResumeSchema,
  STRUCTURED_PRESETS,
} from '@/lib/resume-schema';

const CreateDocSchema = z.object({
  title: z.string().max(80).optional(),
  templateId: z.enum(['latex-minimal', 'tech-clean', 'compact-geek']).optional(),
  density: z.enum(['normal', 'compact']).optional(),
  githubUrl: z.string().max(300).optional(),
  rawText: z.string().max(15000).optional(),
  presetId: z.string().optional(),
  data: StructuredResumeSchema.optional(),
});

function serializeDoc(doc: {
  id: string;
  title: string;
  templateId: string;
  density: string;
  dataJson: string;
  githubUrl: string | null;
  healthCheckJson: string | null;
  createdAt: Date;
  updatedAt: Date;
  variants?: Array<{
    id: string;
    companyName: string;
    targetRole: string;
    targetJd: string;
    tailoredDataJson: string;
    matchedKeywordsJson: string;
    missingKeywordsJson: string;
    hrGreeting: string;
    followUpMessage: string;
    matchScore: number;
    createdAt: Date;
  }>;
}) {
  return {
    id: doc.id,
    title: doc.title,
    templateId: doc.templateId,
    density: doc.density,
    data: JSON.parse(doc.dataJson),
    githubUrl: doc.githubUrl || '',
    healthCheck: doc.healthCheckJson ? JSON.parse(doc.healthCheckJson) : null,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
    variants: (doc.variants || []).map((v) => ({
      id: v.id,
      companyName: v.companyName,
      targetRole: v.targetRole,
      targetJd: v.targetJd,
      data: JSON.parse(v.tailoredDataJson),
      matchedKeywords: JSON.parse(v.matchedKeywordsJson),
      missingKeywords: JSON.parse(v.missingKeywordsJson),
      hrGreeting: v.hrGreeting,
      followUpMessage: v.followUpMessage,
      matchScore: v.matchScore,
      createdAt: v.createdAt,
    })),
  };
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user || user.email === LEGACY_SHARED_DEMO_EMAIL || user.role === 'demo') {
    return NextResponse.json({ documents: [] });
  }

  const docs = await prisma.resumeDocument.findMany({
    where: { userId: user.id },
    orderBy: { updatedAt: 'desc' },
    take: 10,
    include: {
      variants: {
        orderBy: { createdAt: 'desc' },
        take: 12,
      },
    },
  });

  return NextResponse.json({
    documents: docs.map(serializeDoc),
  });
}

export async function POST(req: Request) {
  try {
    const user = await getOrCreateSessionUser();
    const body = CreateDocSchema.parse(await req.json());

    let data = body.data;
    let title = body.title?.trim() || '';
    let githubUrl = body.githubUrl?.trim() || '';

    if (!data && body.presetId) {
      const preset = STRUCTURED_PRESETS.find((p) => p.id === body.presetId) || STRUCTURED_PRESETS[0];
      data = preset.resume;
      title = title || `${preset.label} · 母版简历`;
      githubUrl = githubUrl || preset.githubUrl;
    } else if (!data && body.rawText?.trim()) {
      data = parseRawTextToStructuredResume(body.rawText);
      title = title || `${data.profile.targetRole || '我的求职'} · 母版简历`;
      githubUrl = githubUrl || data.profile.github || '';
    } else if (!data) {
      const preset = STRUCTURED_PRESETS[0];
      data = preset.resume;
      title = title || '我的求职母版简历';
    }

    const created = await prisma.resumeDocument.create({
      data: {
        userId: user.id,
        title: title || '我的求职母版简历',
        templateId: body.templateId || 'latex-minimal',
        density: body.density || 'normal',
        dataJson: JSON.stringify(data),
        githubUrl: githubUrl || null,
      },
      include: { variants: true },
    });

    return NextResponse.json({ document: serializeDoc(created) });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : '创建简历文档失败' },
      { status: 400 }
    );
  }
}

/**
 * 一键清空当前浏览器独立空间内的全部求职数据（简历文档、定制版、防穿帮账本、投递记录、面试记录）
 */
export async function DELETE() {
  try {
    const user = await getOrCreateSessionUser();
    await prisma.$transaction([
      prisma.jobApplication.deleteMany({ where: { userId: user.id } }),
      prisma.defenseClaim.deleteMany({ where: { userId: user.id } }),
      prisma.resumeVariant.deleteMany({ where: { userId: user.id } }),
      prisma.resumeDocument.deleteMany({ where: { userId: user.id } }),
      prisma.interviewSession.deleteMany({ where: { userId: user.id } }),
      prisma.resumeAnalysis.deleteMany({ where: { userId: user.id } }),
    ]);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : '清空个人数据失败' },
      { status: 500 }
    );
  }
}
