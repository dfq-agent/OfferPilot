import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { getOrCreateSessionUser } from '@/lib/auth';
import { callLlmJson, extractLlmOverrideFromRequest } from '@/lib/llm';
import { checkDailyBudget, checkIpRateLimit, extractClientIp } from '@/lib/rate-limit';
import {
  applyBulletPatchesToResume,
  StructuredResumeSchema,
  type StructuredResume,
} from '@/lib/resume-schema';

export const maxDuration = 60;

const CompactReqSchema = z.object({
  data: StructuredResumeSchema,
  overflowPct: z.number().min(95).max(300).optional().default(112),
});

const CompactPatchSchema = z.object({
  patches: z
    .array(
      z.object({
        expId: z.string(),
        bulletIndex: z.number().int().min(0),
        newText: z.string().min(10),
      })
    )
    .default([]),
  note: z.string().default('已去除冗余修饰词，保留全部技术栈与真实数据'),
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
      const rate = checkIpRateLimit(`compact:${ip}`, 30, 60_000);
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
      select: { id: true },
    });
    if (!doc) {
      return NextResponse.json({ error: '简历文档不存在' }, { status: 404 });
    }

    const body = CompactReqSchema.parse(await req.json());
    const resume: StructuredResume = body.data;

    // 仅抽取最长的若干条 bullet 做补丁精简，4–6 秒极速返回且绝不篡改姓名/学校/时间
    const longBullets: Array<{ expId: string; bulletIndex: number; text: string }> = [];
    for (const exp of resume.experiences) {
      exp.bullets.forEach((b, idx) => {
        if (b.length >= 48) {
          longBullets.push({ expId: exp.id, bulletIndex: idx, text: b });
        }
      });
    }

    longBullets.sort((a, b) => b.text.length - a.text.length);
    const targets = longBullets.slice(0, 6);

    if (targets.length === 0) {
      return NextResponse.json({
        compactedData: resume,
        density: 'compact',
        patches: [],
        note: '当前每条经历本身已很精炼，已自动切换为紧凑排版档位帮你收进 1 页 A4。',
      });
    }

    const shrinkRatio = body.overflowPct > 120 ? '精简约 28%' : '精简约 18%';
    const system = `你是中文技术简历精炼编辑。当前简历超出了 1 页 A4（占 ${body.overflowPct}%），需要把给定几条偏长的项目要点各自${shrinkRatio}，帮用户无损压回 1 页 A4。
铁律：
1. 必须完整保留所有技术栈名词、项目名称和已有真实数字，只删掉“为了更好地实现……从而显著提升了……”之类的口水话与重复副词！
2. 绝不瞎编任何新数字或新功能。
3. 严格只输出纯 JSON，不要包含英文双引号 "。`;

    const prompt = `待精简要点列表：
${targets.map((t) => `[expId=${t.expId}, bulletIndex=${t.bulletIndex}] (${t.text.length}字): ${t.text}`).join('\n')}

请输出 JSON：
{
  "patches": [
    { "expId": "project-1", "bulletIndex": 0, "newText": "精简后的紧凑专业表述" }
  ],
  "note": "一句话说明精简了哪些冗余表达"
}`;

    let patches: z.infer<typeof CompactPatchSchema>['patches'] = [];
    let note = '已去除冗余修饰词并切换为紧凑排版，保留全部核心技术栈与真实数据。';

    try {
      const llmRes = await callLlmJson({
        system,
        prompt,
        schema: CompactPatchSchema,
        temperature: 0.15,
        maxTokens: 1400,
        signal: AbortSignal.timeout(18_000),
        override,
      });
      patches = llmRes.data.patches;
      note = llmRes.data.note;
    } catch {
      // 确定性安全兜底：去掉常见口水衔接词
      patches = targets.map((t) => ({
        expId: t.expId,
        bulletIndex: t.bulletIndex,
        newText: t.text
          .replace(/(为了更好地|在此基础上|从而有效|进而显著|进一步大幅|系统运行比较稳定)/g, '')
          .replace(/[，,]{2,}/g, '，')
          .trim(),
      }));
    }

    const compactedData = applyBulletPatchesToResume(resume, patches);
    await prisma.resumeDocument.update({
      where: { id: doc.id },
      data: {
        density: 'compact',
        dataJson: JSON.stringify(compactedData),
      },
    });

    return NextResponse.json({
      compactedData,
      density: 'compact',
      patches,
      note,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : '精简排版失败' },
      { status: 400 }
    );
  }
}
