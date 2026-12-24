import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { getCurrentUser, getOrCreateSessionUser, LEGACY_SHARED_DEMO_EMAIL } from '@/lib/auth';
import {
  encodeStudyNoteMeta,
  parseStudyNoteMeta,
  serializeStudyNote,
} from '@/lib/study-notes';

const CreateNoteSchema = z.object({
  title: z.string().min(2).max(500),
  category: z.string().max(40).optional().default('项目深挖与架构'),
  company: z.string().max(60).optional().default(''),
  plainExplanation: z.string().max(2500).optional().default(''),
  spokenScript: z.string().max(1500).optional().default(''),
  status: z.enum(['unverified', 'shaky', 'defended']).optional().default('unverified'),
  keyPoints: z.array(z.string().max(240)).max(8).optional().default([]),
  followUpTraps: z.array(z.string().max(240)).max(6).optional().default([]),
  tags: z.array(z.string().max(40)).max(8).optional().default([]),
  sourceSessionId: z.string().max(80).optional().default(''),
  sourceQuestion: z.string().max(400).optional().default(''),
  userMemo: z.string().max(1200).optional().default(''),
  origin: z.enum(['tutor', 'review', 'manual']).optional().default('manual'),
});

const PatchNoteSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(2).max(500).optional(),
  category: z.string().max(40).optional(),
  company: z.string().max(60).optional(),
  plainExplanation: z.string().max(2500).optional(),
  spokenScript: z.string().max(1500).optional(),
  status: z.enum(['unverified', 'shaky', 'defended']).optional(),
  keyPoints: z.array(z.string().max(240)).max(8).optional(),
  followUpTraps: z.array(z.string().max(240)).max(6).optional(),
  tags: z.array(z.string().max(40)).max(8).optional(),
  userMemo: z.string().max(1200).optional(),
});

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user || user.email === LEGACY_SHARED_DEMO_EMAIL || user.role === 'demo') {
    return NextResponse.json({ notes: [] });
  }

  const { searchParams } = new URL(req.url);
  const sessionIdFilter = (searchParams.get('sessionId') || '').trim();

  const rows = await prisma.defenseClaim.findMany({
    where: {
      userId: user.id,
      sourceType: 'study_note',
    },
    orderBy: [{ updatedAt: 'desc' }],
    take: 100,
  });

  let notes = rows.map(serializeStudyNote);
  if (sessionIdFilter) {
    notes = notes.filter((n) => n.sourceSessionId === sessionIdFilter);
  }

  const statusRank: Record<string, number> = { unverified: 0, shaky: 1, defended: 2 };
  notes.sort((a, b) => {
    const r = (statusRank[a.status] ?? 9) - (statusRank[b.status] ?? 9);
    if (r !== 0) return r;
    return b.updatedAt.localeCompare(a.updatedAt);
  });

  return NextResponse.json({ notes });
}

export async function POST(req: Request) {
  try {
    const user = await getOrCreateSessionUser();
    const body = CreateNoteSchema.parse(await req.json());
    const cleanTitle = body.title.trim().slice(0, 500);

    // 同一用户同一标题去重更新，避免反复点收藏产生脏重复
    const existing = await prisma.defenseClaim.findFirst({
      where: {
        userId: user.id,
        sourceType: 'study_note',
        claimText: cleanTitle,
      },
    });

    const metaJson = encodeStudyNoteMeta({
      keyPoints: body.keyPoints,
      followUpTraps: body.followUpTraps,
      tags: body.tags,
      sourceSessionId: body.sourceSessionId,
      sourceQuestion: body.sourceQuestion,
      userMemo: body.userMemo,
      origin: body.origin,
    });

    if (existing) {
      const updated = await prisma.defenseClaim.update({
        where: { id: existing.id },
        data: {
          section: body.category.trim().slice(0, 40) || existing.section,
          sourceCompany: body.company.trim().slice(0, 60) || existing.sourceCompany,
          plainAnswer: body.plainExplanation.trim().slice(0, 2500) || existing.plainAnswer,
          honestFallback: body.spokenScript.trim().slice(0, 1500) || existing.honestFallback,
          probeLadderJson: metaJson,
          practiceCount: { increment: 1 },
          lastPracticedAt: new Date(),
        },
      });
      return NextResponse.json({ note: serializeStudyNote(updated), updatedExisting: true });
    }

    const created = await prisma.defenseClaim.create({
      data: {
        userId: user.id,
        sourceType: 'study_note',
        section: body.category.trim().slice(0, 40) || '项目深挖与架构',
        claimText: cleanTitle,
        status: body.status,
        riskLevel: 'medium',
        probeLadderJson: metaJson,
        plainAnswer: body.plainExplanation.trim().slice(0, 2500),
        honestFallback: body.spokenScript.trim().slice(0, 1500),
        sourceCompany: body.company.trim().slice(0, 60),
        practiceCount: 1,
        lastPracticedAt: new Date(),
      },
    });

    return NextResponse.json({ note: serializeStudyNote(created), updatedExisting: false });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : '保存面试笔记失败' },
      { status: 400 }
    );
  }
}

export async function PATCH(req: Request) {
  try {
    const user = await getOrCreateSessionUser();
    const body = PatchNoteSchema.parse(await req.json());

    const existing = await prisma.defenseClaim.findFirst({
      where: {
        id: body.id,
        userId: user.id,
        sourceType: 'study_note',
      },
    });
    if (!existing) {
      return NextResponse.json({ error: '笔记不存在或无权修改' }, { status: 404 });
    }

    const prevMeta = parseStudyNoteMeta(existing.probeLadderJson);
    const nextMetaJson = encodeStudyNoteMeta({
      ...prevMeta,
      ...(body.keyPoints !== undefined ? { keyPoints: body.keyPoints } : {}),
      ...(body.followUpTraps !== undefined ? { followUpTraps: body.followUpTraps } : {}),
      ...(body.tags !== undefined ? { tags: body.tags } : {}),
      ...(body.userMemo !== undefined ? { userMemo: body.userMemo } : {}),
    });

    const updated = await prisma.defenseClaim.update({
      where: { id: existing.id },
      data: {
        ...(body.title !== undefined ? { claimText: body.title.trim().slice(0, 500) } : {}),
        ...(body.category !== undefined ? { section: body.category.trim().slice(0, 40) } : {}),
        ...(body.company !== undefined ? { sourceCompany: body.company.trim().slice(0, 60) } : {}),
        ...(body.plainExplanation !== undefined
          ? { plainAnswer: body.plainExplanation.trim().slice(0, 2500) }
          : {}),
        ...(body.spokenScript !== undefined
          ? { honestFallback: body.spokenScript.trim().slice(0, 1500) }
          : {}),
        ...(body.status !== undefined ? { status: body.status } : {}),
        probeLadderJson: nextMetaJson,
        lastPracticedAt: new Date(),
      },
    });

    return NextResponse.json({ note: serializeStudyNote(updated) });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : '更新笔记失败' },
      { status: 400 }
    );
  }
}

export async function DELETE(req: Request) {
  try {
    const user = await getOrCreateSessionUser();
    const { searchParams } = new URL(req.url);
    const id = (searchParams.get('id') || '').trim();
    if (!id) {
      return NextResponse.json({ error: '缺少笔记 id' }, { status: 400 });
    }

    await prisma.defenseClaim.deleteMany({
      where: {
        id,
        userId: user.id,
        sourceType: 'study_note',
      },
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : '删除笔记失败' },
      { status: 500 }
    );
  }
}
