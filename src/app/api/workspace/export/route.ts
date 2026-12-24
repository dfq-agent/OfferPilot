import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { getOrCreateSessionUser } from '@/lib/auth';

export async function GET() {
  try {
    const user = await getOrCreateSessionUser();
    const [documents, claims, applications] = await Promise.all([
      prisma.resumeDocument.findMany({
        where: { userId: user.id },
        include: { variants: true },
        orderBy: { updatedAt: 'desc' },
      }),
      prisma.defenseClaim.findMany({
        where: { userId: user.id },
        orderBy: { updatedAt: 'desc' },
      }),
      prisma.jobApplication.findMany({
        where: { userId: user.id },
        orderBy: { updatedAt: 'desc' },
      }),
    ]);

    const archive = {
      schemaVersion: 'offerpilot-archive-v2',
      exportedAt: new Date().toISOString(),
      documents: documents.map((d) => ({
        title: d.title,
        templateId: d.templateId,
        density: d.density,
        githubUrl: d.githubUrl || '',
        data: JSON.parse(d.dataJson),
        variants: d.variants.map((v) => ({
          companyName: v.companyName,
          targetRole: v.targetRole,
          targetJd: v.targetJd,
          data: JSON.parse(v.tailoredDataJson),
          matchedKeywords: JSON.parse(v.matchedKeywordsJson),
          missingKeywords: JSON.parse(v.missingKeywordsJson),
          hrGreeting: v.hrGreeting,
          followUpMessage: v.followUpMessage,
          matchScore: v.matchScore,
        })),
      })),
      claims: claims.map((c) => ({
        sourceType: c.sourceType,
        section: c.section,
        claimText: c.claimText,
        status: c.status,
        riskLevel: c.riskLevel,
        probeLadder: JSON.parse(c.probeLadderJson),
        plainAnswer: c.plainAnswer,
        honestFallback: c.honestFallback,
        sourceCompany: c.sourceCompany,
        practiceCount: c.practiceCount,
      })),
      applications: applications.map((a) => ({
        company: a.company,
        role: a.role,
        city: a.city,
        channel: a.channel,
        jdText: a.jdText,
        status: a.status,
        hrGreeting: a.hrGreeting,
        followUpMessage: a.followUpMessage,
        notes: a.notes,
      })),
    };

    return NextResponse.json(archive);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : '导出个人档案失败' },
      { status: 500 }
    );
  }
}

const ImportArchiveSchema = z.object({
  schemaVersion: z.string().optional(),
  documents: z.array(z.any()).optional().default([]),
  claims: z.array(z.any()).optional().default([]),
  applications: z.array(z.any()).optional().default([]),
});

export async function POST(req: Request) {
  try {
    const user = await getOrCreateSessionUser();
    const body = ImportArchiveSchema.parse(await req.json());

    let importedDocs = 0;
    let importedClaims = 0;
    let importedApps = 0;

    for (const d of body.documents.slice(0, 10)) {
      if (!d?.data) continue;
      const created = await prisma.resumeDocument.create({
        data: {
          userId: user.id,
          title: String(d.title || '导入的简历').slice(0, 80),
          templateId: [
            'latex-minimal',
            'tech-clean',
            'compact-geek',
            'photo-modern',
            'forest-editorial',
          ].includes(d.templateId)
            ? d.templateId
            : 'latex-minimal',
          density: d.density === 'compact' ? 'compact' : 'normal',
          githubUrl: d.githubUrl ? String(d.githubUrl).slice(0, 300) : null,
          dataJson: JSON.stringify(d.data),
        },
      });
      importedDocs += 1;
      for (const v of (Array.isArray(d.variants) ? d.variants : []).slice(0, 10)) {
        if (!v?.data) continue;
        await prisma.resumeVariant.create({
          data: {
            documentId: created.id,
            userId: user.id,
            companyName: String(v.companyName || '').slice(0, 60),
            targetRole: String(v.targetRole || '软件开发').slice(0, 80),
            targetJd: String(v.targetJd || '').slice(0, 6000),
            tailoredDataJson: JSON.stringify(v.data),
            matchedKeywordsJson: JSON.stringify(Array.isArray(v.matchedKeywords) ? v.matchedKeywords : []),
            missingKeywordsJson: JSON.stringify(Array.isArray(v.missingKeywords) ? v.missingKeywords : []),
            hrGreeting: String(v.hrGreeting || '').slice(0, 1000),
            followUpMessage: String(v.followUpMessage || '').slice(0, 600),
            matchScore: Number(v.matchScore) || 75,
          },
        });
      }
    }

    for (const c of body.claims.slice(0, 30)) {
      if (!c?.claimText) continue;
      await prisma.defenseClaim.create({
        data: {
          userId: user.id,
          sourceType:
            c.sourceType === 'real_interview' || c.sourceType === 'study_note'
              ? c.sourceType
              : 'resume',
          section: String(c.section || '项目经历').slice(0, 40),
          claimText: String(c.claimText).slice(0, 800),
          status: ['unverified', 'shaky', 'defended'].includes(c.status) ? c.status : 'unverified',
          riskLevel: ['high', 'medium', 'low'].includes(c.riskLevel) ? c.riskLevel : 'high',
          probeLadderJson: JSON.stringify(Array.isArray(c.probeLadder) ? c.probeLadder : []),
          plainAnswer: String(c.plainAnswer || '').slice(0, 1500),
          honestFallback: String(c.honestFallback || '').slice(0, 600),
          sourceCompany: String(c.sourceCompany || '').slice(0, 60),
          practiceCount: Number(c.practiceCount) || 0,
        },
      });
      importedClaims += 1;
    }

    for (const a of body.applications.slice(0, 40)) {
      if (!a?.company) continue;
      await prisma.jobApplication.create({
        data: {
          userId: user.id,
          company: String(a.company).slice(0, 80),
          role: String(a.role || '软件开发').slice(0, 80),
          city: String(a.city || '').slice(0, 40),
          channel: String(a.channel || 'Boss直聘').slice(0, 40),
          jdText: String(a.jdText || '').slice(0, 6000),
          status: String(a.status || 'planned').slice(0, 30),
          hrGreeting: String(a.hrGreeting || '').slice(0, 1000),
          followUpMessage: String(a.followUpMessage || '').slice(0, 600),
          notes: String(a.notes || '').slice(0, 2000),
        },
      });
      importedApps += 1;
    }

    return NextResponse.json({
      ok: true,
      imported: { documents: importedDocs, claims: importedClaims, applications: importedApps },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : '导入档案失败，请确认是有效的 JSON 备份文件' },
      { status: 400 }
    );
  }
}
