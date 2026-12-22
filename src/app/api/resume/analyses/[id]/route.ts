import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getOrCreateSessionUser } from '@/lib/auth';

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getOrCreateSessionUser();
    const { id } = await context.params;

    const existing = await prisma.resumeAnalysis.findFirst({
      where: { id, userId: user.id },
      select: { id: true },
    });
    if (!existing) {
      return NextResponse.json({ error: '记录不存在或无权删除' }, { status: 404 });
    }

    await prisma.$transaction([
      prisma.interviewSession.deleteMany({
        where: { analysisId: id, userId: user.id },
      }),
      prisma.resumeAnalysis.deleteMany({
        where: { id, userId: user.id },
      }),
    ]);

    return NextResponse.json({ ok: true, deletedId: id });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : '删除失败' },
      { status: 500 }
    );
  }
}
