import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { getOrCreateSessionUser } from '@/lib/auth';
import { StructuredResumeSchema } from '@/lib/resume-schema';

const PatchDocSchema = z.object({
  title: z.string().min(1).max(80).optional(),
  templateId: z.enum(['latex-minimal', 'tech-clean', 'compact-geek']).optional(),
  density: z.enum(['normal', 'compact']).optional(),
  githubUrl: z.string().max(300).optional(),
  data: StructuredResumeSchema.optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getOrCreateSessionUser();
    const { id } = await context.params;
    const body = PatchDocSchema.parse(await req.json());

    const existing = await prisma.resumeDocument.findFirst({
      where: { id, userId: user.id },
      select: { id: true },
    });
    if (!existing) {
      return NextResponse.json({ error: '简历不存在或无权修改' }, { status: 404 });
    }

    const updated = await prisma.resumeDocument.update({
      where: { id },
      data: {
        ...(body.title !== undefined ? { title: body.title } : {}),
        ...(body.templateId !== undefined ? { templateId: body.templateId } : {}),
        ...(body.density !== undefined ? { density: body.density } : {}),
        ...(body.githubUrl !== undefined ? { githubUrl: body.githubUrl.trim() || null } : {}),
        ...(body.data !== undefined ? { dataJson: JSON.stringify(body.data) } : {}),
      },
      include: { variants: { orderBy: { createdAt: 'desc' } } },
    });

    return NextResponse.json({
      document: {
        id: updated.id,
        title: updated.title,
        templateId: updated.templateId,
        density: updated.density,
        data: JSON.parse(updated.dataJson),
        githubUrl: updated.githubUrl || '',
        healthCheck: updated.healthCheckJson ? JSON.parse(updated.healthCheckJson) : null,
        updatedAt: updated.updatedAt,
        variants: updated.variants.map((v) => ({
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
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : '保存简历失败' },
      { status: 400 }
    );
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getOrCreateSessionUser();
    const { id } = await context.params;
    const deleted = await prisma.resumeDocument.deleteMany({
      where: { id, userId: user.id },
    });
    if (deleted.count === 0) {
      return NextResponse.json({ error: '简历不存在或无权删除' }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : '删除简历失败' },
      { status: 500 }
    );
  }
}
