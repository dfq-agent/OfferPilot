import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { getOrCreateDemoUser } from '@/lib/auth';

const PatchSchema = z.object({
  accepted: z.boolean(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getOrCreateDemoUser();
    const { id } = await context.params;
    const body = PatchSchema.parse(await req.json());

    // 严格防 IDOR 越权校验：确保该改写建议属于当前登录用户
    const existing = await prisma.resumeSuggestion.findUnique({
      where: { id },
      include: { analysis: { select: { userId: true } } },
    });

    if (!existing || existing.analysis.userId !== user.id) {
      return NextResponse.json({ error: '记录不存在或无权限操作' }, { status: 404 });
    }

    const updated = await prisma.resumeSuggestion.update({
      where: { id },
      data: { accepted: body.accepted },
    });

    return NextResponse.json({ suggestion: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : '更新失败' },
      { status: 400 }
    );
  }
}
