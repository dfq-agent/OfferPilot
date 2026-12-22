import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { getOrCreateSessionUser } from '@/lib/auth';
import { callLlmJson, extractLlmOverrideFromRequest } from '@/lib/llm';
import { checkDailyBudget, checkIpRateLimit, extractClientIp } from '@/lib/rate-limit';
import {
  applyBulletPatchesToResume,
  StructuredResumeSchema,
  structuredResumeToPlainText,
  type StructuredResume,
} from '@/lib/resume-schema';

export const maxDuration = 60;

const TailorReqSchema = z.object({
  companyName: z.string().max(60).optional().default('目标公司'),
  targetRole: z.string().min(1).max(80),
  targetJd: z.string().min(15).max(6000),
  data: StructuredResumeSchema.optional(),
});

const TailorPatchSchema = z.object({
  matchScore: z.number().transform((n) => Math.max(0, Math.min(100, Math.round(n)))),
  matchedKeywords: z.array(z.string()).default([]).transform((a) => a.slice(0, 12)),
  missingKeywords: z.array(z.string()).default([]).transform((a) => a.slice(0, 10)),
  skillOrder: z.array(z.string()).default([]),
  patches: z
    .array(
      z.object({
        expId: z.string(),
        bulletIndex: z.number().int().min(0),
        newText: z.string().min(12),
      })
    )
    .default([])
    .transform((a) => a.slice(0, 5)),
  hrGreeting: z.string().default(''),
  followUpMessage: z.string().default(''),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getOrCreateSessionUser();
    const override = extractLlmOverrideFromRequest(req);
    const ip = extractClientIp(req);

    if (!override) {
      const rate = checkIpRateLimit(`tailor:${ip}`, 30, 60_000);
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

    const { id } = await context.params;
    const doc = await prisma.resumeDocument.findFirst({
      where: { id, userId: user.id },
    });
    if (!doc) {
      return NextResponse.json({ error: '母版简历不存在' }, { status: 404 });
    }

    const body = TailorReqSchema.parse(await req.json());
    const baseResume: StructuredResume = body.data || JSON.parse(doc.dataJson);

    const indexedSkills = baseResume.skills
      .map((s) => `[id=${s.id}] ${s.category}: ${s.items}`)
      .join('\n');
    const indexedBullets = baseResume.experiences
      .map(
        (exp) =>
          `[expId=${exp.id}] ${exp.title}:\n` +
          exp.bullets.map((b, i) => `  bulletIndex=${i}: ${b}`).join('\n')
      )
      .join('\n\n');

    const system = `你是「OfferPilot 按 JD 补丁式定制简历专家」。
任务：基于候选人的真实母版简历和这份具体公司 JD，输出极速精准补丁（绝不篡改姓名/学校/时间，绝不伪造候选人没用过的技术栈！）：
1. 【重排技能顺序】把最贴合该 JD 的技能分组 id 放最前面（skillOrder）。
2. 【精准微调 2-4 条最相关要点】只用候选人真实做过的经历，换成贴合该 JD 招聘语境的专业关键词与侧重点，严禁凭空编造假数据或假实习！
3. 【Boss 直聘前 17 字定生死破冰句（hrGreeting）】调研证明 Boss 直聘 HR 列表只看前 17 个字！所以 hrGreeting 开头前 17 个字必须直接亮出「应届科班 + 核心匹配技术栈/代表项目」，总长度 80–120 字，真诚不油腻、绝不吹嘘 GitHub Star！
4. 【24–48h 已读不回温和二次跟进句（followUpMessage）】40–70 字，礼貌不卑微、主动附项目演示或复盘。
5. 严格只输出纯 JSON，字符串内禁止英文双引号 "。`;

    const prompt = `目标公司：${body.companyName}
目标岗位：${body.targetRole}

【目标岗位 JD】
${body.targetJd.slice(0, 2200)}

【候选人母版简历摘要】
${structuredResumeToPlainText(baseResume).slice(0, 2200)}

【技能分组编号】
${indexedSkills}

【项目要点编号】
${indexedBullets.slice(0, 2200)}

请输出 JSON：
{
  "matchScore": 80,
  "matchedKeywords": ["命中的核心词1", "核心词2"],
  "missingKeywords": ["JD要求但简历欠缺的词1"],
  "skillOrder": ["skill-1", "skill-2"],
  "patches": [
    { "expId": "project-1", "bulletIndex": 0, "newText": "贴合该JD侧重点的真实改写版" }
  ],
  "hrGreeting": "27届软工+TS/React全栈，独立上线AI面试平台...",
  "followUpMessage": "您好，昨天发过应聘信息看到已读，补充附上线演示和核心复盘..."
}`;

    let patchResult: z.infer<typeof TailorPatchSchema>;
    try {
      const llmRes = await callLlmJson({
        system,
        prompt,
        schema: TailorPatchSchema,
        temperature: 0.2,
        maxTokens: 1800,
        signal: AbortSignal.timeout(19_000),
        override,
      });
      patchResult = llmRes.data;
    } catch {
      patchResult = {
        matchScore: 74,
        matchedKeywords: [body.targetRole],
        missingKeywords: ['可对照 JD 补充具体核心关键词'],
        skillOrder: baseResume.skills.map((s) => s.id),
        patches: [],
        hrGreeting: `27届软工应届，主攻${body.targetRole}，有独立上线可演示项目与完整代码复盘。看到贵司${body.companyName}在招该岗，可尽快到岗实习，简历已附上，期待沟通！`,
        followUpMessage: `您好，昨天给您发了${body.targetRole}应聘信息，补充说明我有可在线体验的完整项目作品，随时方便沟通或约面，期待回复！`,
      };
    }

    const tailoredResume = applyBulletPatchesToResume(
      {
        ...baseResume,
        profile: {
          ...baseResume.profile,
          targetRole: body.targetRole,
        },
      },
      patchResult.patches,
      patchResult.skillOrder
    );

    const saved = await prisma.resumeVariant.create({
      data: {
        documentId: doc.id,
        userId: user.id,
        companyName: body.companyName.trim() || '定制岗位',
        targetRole: body.targetRole.trim(),
        targetJd: body.targetJd.trim(),
        tailoredDataJson: JSON.stringify(tailoredResume),
        matchedKeywordsJson: JSON.stringify(patchResult.matchedKeywords),
        missingKeywordsJson: JSON.stringify(patchResult.missingKeywords),
        hrGreeting: patchResult.hrGreeting,
        followUpMessage: patchResult.followUpMessage,
        matchScore: patchResult.matchScore,
      },
    });

    return NextResponse.json({
      variant: {
        id: saved.id,
        documentId: saved.documentId,
        companyName: saved.companyName,
        targetRole: saved.targetRole,
        targetJd: saved.targetJd,
        data: tailoredResume,
        matchedKeywords: patchResult.matchedKeywords,
        missingKeywords: patchResult.missingKeywords,
        hrGreeting: saved.hrGreeting,
        followUpMessage: saved.followUpMessage,
        matchScore: saved.matchScore,
        patchCount: patchResult.patches.length,
        createdAt: saved.createdAt,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : '按 JD 派生定制简历失败' },
      { status: 400 }
    );
  }
}
