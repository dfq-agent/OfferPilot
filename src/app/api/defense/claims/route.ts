import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { getCurrentUser, getOrCreateSessionUser, LEGACY_SHARED_DEMO_EMAIL } from '@/lib/auth';
import { callLlmJson, extractLlmOverrideFromRequest } from '@/lib/llm';
import { checkDailyBudget, checkIpRateLimit, extractClientIp } from '@/lib/rate-limit';
import { structuredResumeToPlainText, type StructuredResume } from '@/lib/resume-schema';

export const maxDuration = 60;

function serializeClaim(c: {
  id: string;
  documentId: string | null;
  sourceType: string;
  section: string;
  claimText: string;
  status: string;
  riskLevel: string;
  probeLadderJson: string;
  plainAnswer: string;
  honestFallback: string;
  sourceCompany: string;
  practiceCount: number;
  lastPracticedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    id: c.id,
    documentId: c.documentId,
    sourceType: c.sourceType,
    section: c.section,
    claimText: c.claimText,
    status: c.status as 'unverified' | 'shaky' | 'defended',
    riskLevel: c.riskLevel as 'high' | 'medium' | 'low',
    probeLadder: JSON.parse(c.probeLadderJson) as string[],
    plainAnswer: c.plainAnswer,
    honestFallback: c.honestFallback,
    sourceCompany: c.sourceCompany,
    practiceCount: c.practiceCount,
    lastPracticedAt: c.lastPracticedAt,
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
  };
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user || user.email === LEGACY_SHARED_DEMO_EMAIL || user.role === 'demo') {
    return NextResponse.json({ claims: [] });
  }
  const rows = await prisma.defenseClaim.findMany({
    where: {
      userId: user.id,
      sourceType: { not: 'study_note' },
    },
    orderBy: [{ updatedAt: 'desc' }],
    take: 40,
  });

  // 按未验证红灯 → 发虚黄灯 → 稳过绿灯排序，让最危险的永远排在最上面
  const rank: Record<string, number> = { unverified: 0, shaky: 1, defended: 2 };
  rows.sort((a, b) => (rank[a.status] ?? 9) - (rank[b.status] ?? 9));

  return NextResponse.json({ claims: rows.map(serializeClaim) });
}

const ExtractSchema = z.object({
  action: z.literal('extract_from_document'),
  documentId: z.string().min(1),
  userLevel: z.enum(['beginner', 'advanced']).optional().default('beginner'),
});

const ImportRealSchema = z.object({
  action: z.literal('import_real_interview'),
  company: z.string().max(60).optional().default('真实面试'),
  role: z.string().max(80).optional().default('开发岗'),
  question: z.string().min(4).max(1200),
  myAnswer: z.string().max(2000).optional().default('当时卡壳没答上来'),
});

const ManualClaimSchema = z.object({
  action: z.literal('create_manual'),
  section: z.string().max(40).optional().default('项目经历'),
  claimText: z.string().min(5).max(800),
  plainAnswer: z.string().max(1500).optional().default(''),
  honestFallback: z.string().max(600).optional().default(''),
});

const ExtractedClaimsLlmSchema = z.object({
  claims: z
    .array(
      z.object({
        section: z.string().default('项目经历'),
        claimText: z.string().min(8),
        riskLevel: z.enum(['high', 'medium', 'low']).default('high'),
        probeLadder: z.array(z.string()).min(2).max(3),
        plainAnswer: z.string().min(10),
        honestFallback: z.string().min(8),
      })
    )
    .min(1)
    .max(8),
});

const RealInterviewImportLlmSchema = z.object({
  diagnosis: z.string(),
  probeLadder: z.array(z.string()).min(2).max(3),
  plainAnswer: z.string(),
  honestFallback: z.string(),
  resumeWarning: z.string().default(''),
});

export async function POST(req: Request) {
  try {
    const user = await getOrCreateSessionUser();
    const override = extractLlmOverrideFromRequest(req);
    const ip = extractClientIp(req);
    const rawBody = await req.json();

    if (rawBody?.action === 'create_manual') {
      const body = ManualClaimSchema.parse(rawBody);
      const created = await prisma.defenseClaim.create({
        data: {
          userId: user.id,
          sourceType: 'resume',
          section: body.section,
          claimText: body.claimText,
          status: 'unverified',
          riskLevel: 'high',
          probeLadderJson: JSON.stringify([
            'L1：这项功能/技术解决了什么具体问题？为什么选它？',
            'L2：核心实现流程和边界异常怎么处理的？',
            'L3：怎么验证它真的有效？有没有压测或踩坑复盘？',
          ]),
          plainAnswer: body.plainAnswer,
          honestFallback:
            body.honestFallback ||
            '这块我目前跑通了主流程并做过基础验证，更底层的生产高并发方案我了解基本思路，正在继续补齐。',
        },
      });
      return NextResponse.json({ claim: serializeClaim(created) });
    }

    if (!override) {
      const rate = checkIpRateLimit(`defense:${ip}`, 30, 60_000);
      if (!rate.allowed) {
        return NextResponse.json({ error: `请求较频繁，请 ${rate.retryAfterSec} 秒后再试` }, { status: 429 });
      }
      const budget = await checkDailyBudget();
      if (!budget.allowed) {
        return NextResponse.json(
          { error: '今日免费额度已达上限，可在右上角「模型设置」填入自有 Key 继续使用' },
          { status: 429 }
        );
      }
    }

    if (rawBody?.action === 'extract_from_document') {
      const body = ExtractSchema.parse(rawBody);
      const doc = await prisma.resumeDocument.findFirst({
        where: { id: body.documentId, userId: user.id },
      });
      if (!doc) {
        return NextResponse.json({ error: '简历文档不存在' }, { status: 404 });
      }

      const resume: StructuredResume = JSON.parse(doc.dataJson);
      const plainResume = structuredResumeToPlainText(resume);

      const system = `你是「OfferPilot 简历防穿帮拆解官」。
请从候选人这份简历中，精准挑出 5-7 个**面试官最爱连环追问的高危陈述（项目亮点 / 技术选型 / 量化数字）**，为每条生成：
1. probeLadder：面试官真实 3 层追问路线（L1 做了啥/为何选型 → L2 核心机制/异常边界 → L3 验证口径/取舍与局限）；
2. plainAnswer：用 **3 句零黑话大白话** 写出的自然口述思路（哪怕零基础也能听懂说顺，严禁官僚空话，严禁替用户瞎编假数据！）；
3. honestFallback：万一被追到第 3 层确实不会，怎么用 1 句诚实、踏实、不扣分的话体面兜底。
${body.userLevel === 'beginner' ? '【强调】对方是纯零基础小白，plainAnswer 必须彻底说生活人话！' : '【强调】对方有一定工程基础，probeLadder 按一线大厂严苛深度设计！'}
严格输出纯 JSON，不要包含英文双引号 "。`;

      let extracted: z.infer<typeof ExtractedClaimsLlmSchema>['claims'] = [];
      try {
        const res = await callLlmJson({
          system,
          prompt: `目标岗位：${resume.profile.targetRole}\n\n【完整简历】\n${plainResume.slice(0, 3400)}\n\n输出 JSON：\n{"claims":[{"section":"项目名或技能","claimText":"简历里的具体原句","riskLevel":"high","probeLadder":["L1：...","L2：...","L3：..."],"plainAnswer":"3句大白话自然讲法","honestFallback":"1句诚实兜底话术"}]}`,
          schema: ExtractedClaimsLlmSchema,
          temperature: 0.2,
          maxTokens: 2800,
          signal: AbortSignal.timeout(20_000),
          override,
        });
        extracted = res.data.claims;
      } catch {
        // 确定性兜底：直接从项目 bullets 拆出防守卡
        for (const exp of resume.experiences) {
          for (const b of exp.bullets.slice(0, 4)) {
            if (extracted.length >= 6) break;
            extracted.push({
              section: exp.title.slice(0, 28) || '项目经历',
              claimText: b,
              riskLevel: 'high',
              probeLadder: [
                'L1：这块功能当初为什么这么设计？如果不这么做会出什么问题？',
                'L2：核心逻辑是怎么流转的？遇到超时、空值或并发报错怎么兜底？',
                'L3：你怎么验证它真的有效？目前还存在哪些局限或改进空间？',
              ],
              plainAnswer: `先讲痛点再讲做法：第一，做这块是为了解决实际场景里的卡点；第二，我具体落地了「${b.slice(0, 45)}」这套方案并处理了异常边界；第三，我通过本地实测/测试用例验证了主流程跑通。`,
              honestFallback:
                '目前这个方案已在我的项目规模下验证跑通；更大规模的高并发生产演进我还没亲手压过，但我了解可以通过引入队列/分布式缓存来扩展。',
            });
          }
        }
      }

      // 避免重复导入相同原句
      const existingRows = await prisma.defenseClaim.findMany({
        where: {
          userId: user.id,
          sourceType: { not: 'study_note' },
        },
        select: { claimText: true },
      });
      const existingSet = new Set(existingRows.map((r) => r.claimText.trim()));

      const createdList = [];
      for (const item of extracted) {
        if (existingSet.has(item.claimText.trim())) continue;
        const row = await prisma.defenseClaim.create({
          data: {
            userId: user.id,
            documentId: doc.id,
            sourceType: 'resume',
            section: item.section.slice(0, 40),
            claimText: item.claimText.slice(0, 800),
            status: 'unverified',
            riskLevel: item.riskLevel,
            probeLadderJson: JSON.stringify(item.probeLadder),
            plainAnswer: item.plainAnswer.slice(0, 1500),
            honestFallback: item.honestFallback.slice(0, 600),
          },
        });
        createdList.push(serializeClaim(row));
      }

      return NextResponse.json({
        createdCount: createdList.length,
        claims: createdList,
      });
    }

    if (rawBody?.action === 'import_real_interview') {
      const body = ImportRealSchema.parse(rawBody);
      const system = `你是实战派计算机面试复盘教练。用户刚在真实面试里被一道题问倒了，请帮他：
1. 一针见血指出面试官真正想考什么、他当时答法的失分点（diagnosis）；
2. 给出 3 层变体追问预防下次换问法再挂（probeLadder）；
3. 写出下次遇到同样问题时、用大白话也能拿高分的 3 句答法（plainAnswer）；
4. 给出实在不会时的诚实兜底句（honestFallback），以及是否要顺手微调简历表述的提醒（resumeWarning）。
严格只输出纯 JSON，不要包含英文双引号 "。`;

      let parsedRes: z.infer<typeof RealInterviewImportLlmSchema>;
      try {
        const res = await callLlmJson({
          system,
          prompt: `面试公司：${body.company}（${body.role}）\n面试官原题：${body.question}\n我当时的回答：${body.myAnswer}\n\n输出 JSON：{"diagnosis":"...","probeLadder":["L1：...","L2：...","L3：..."],"plainAnswer":"...","honestFallback":"...","resumeWarning":"..."}`,
          schema: RealInterviewImportLlmSchema,
          temperature: 0.25,
          maxTokens: 1600,
          signal: AbortSignal.timeout(19_000),
          override,
        });
        parsedRes = res.data;
      } catch {
        parsedRes = {
          diagnosis: '面试官想核实你对这道题底层原理与异常边界的真实掌握，而不仅是概念背诵。',
          probeLadder: [
            `L1（原题核心）：${body.question.slice(0, 80)}`,
            'L2（异常边界）：如果数据量扩大或发生超时/并发冲突，怎么保证不出错？',
            'L3（工程落地）：在你自己的项目里，哪一块和这个问题最相关？',
          ],
          plainAnswer:
            '下次遇到这题分三步答：第一，先用 1 句生活大白话说清它解决什么问题；第二，讲清楚核心的 2-3 个执行步骤；第三，结合你项目里的真实场景补 1 个边界处理例子。',
          honestFallback:
            '这块底层细节我刚才一下没串联起来，我的理解是核心要解决……更深入的源码实现我面后会马上补齐复盘。',
          resumeWarning: '如果这道题源于你简历里的某个高阶名词，建议先彻底吃透或把简历措辞改成你真正能讲顺的程度。',
        };
      }

      const created = await prisma.defenseClaim.create({
        data: {
          userId: user.id,
          sourceType: 'real_interview',
          section: `${body.company} · 真题复盘`.slice(0, 40),
          claimText: body.question.slice(0, 800),
          status: 'shaky',
          riskLevel: 'high',
          probeLadderJson: JSON.stringify(parsedRes.probeLadder),
          plainAnswer: `【复盘诊断】${parsedRes.diagnosis}\n\n【下次 3 句大白话答法】${parsedRes.plainAnswer}${
            parsedRes.resumeWarning ? `\n\n【简历避雷提醒】${parsedRes.resumeWarning}` : ''
          }`.slice(0, 1500),
          honestFallback: parsedRes.honestFallback.slice(0, 600),
          sourceCompany: body.company.slice(0, 60),
        },
      });

      return NextResponse.json({
        claim: serializeClaim(created),
        diagnosis: parsedRes.diagnosis,
        resumeWarning: parsedRes.resumeWarning,
      });
    }

    return NextResponse.json({ error: '不支持的操作类型' }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : '操作防穿帮账本失败' },
      { status: 400 }
    );
  }
}

const PatchClaimSchema = z.object({
  id: z.string().min(1),
  status: z.enum(['unverified', 'shaky', 'defended']).optional(),
  plainAnswer: z.string().max(1500).optional(),
  honestFallback: z.string().max(600).optional(),
  incrementPractice: z.boolean().optional(),
});

export async function PATCH(req: Request) {
  try {
    const user = await getOrCreateSessionUser();
    const body = PatchClaimSchema.parse(await req.json());
    const existing = await prisma.defenseClaim.findFirst({
      where: { id: body.id, userId: user.id },
    });
    if (!existing) {
      return NextResponse.json({ error: '防守卡不存在' }, { status: 404 });
    }

    const updated = await prisma.defenseClaim.update({
      where: { id: body.id },
      data: {
        ...(body.status ? { status: body.status } : {}),
        ...(body.plainAnswer !== undefined ? { plainAnswer: body.plainAnswer } : {}),
        ...(body.honestFallback !== undefined ? { honestFallback: body.honestFallback } : {}),
        ...(body.incrementPractice
          ? { practiceCount: { increment: 1 }, lastPracticedAt: new Date() }
          : {}),
      },
    });
    return NextResponse.json({ claim: serializeClaim(updated) });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : '更新防守卡失败' },
      { status: 400 }
    );
  }
}

export async function DELETE(req: Request) {
  try {
    const user = await getOrCreateSessionUser();
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    if (!id) {
      return NextResponse.json({ error: '缺少卡片 id' }, { status: 400 });
    }
    await prisma.defenseClaim.deleteMany({
      where: { id, userId: user.id },
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : '删除失败' },
      { status: 500 }
    );
  }
}
