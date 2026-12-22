import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { getOrCreateSessionUser } from '@/lib/auth';
import { callLlmJson, extractLlmOverrideFromRequest } from '@/lib/llm';
import { checkDailyBudget, checkIpRateLimit, extractClientIp } from '@/lib/rate-limit';
import { inspectGitHubRepoViaMcp, type RepoInspectionResult } from '@/lib/mcp/github-mcp';
import {
  StructuredResumeSchema,
  structuredResumeToPlainText,
  type StructuredResume,
} from '@/lib/resume-schema';

export const maxDuration = 60;

const AuditReqSchema = z.object({
  data: StructuredResumeSchema.optional(),
  githubUrl: z.string().max(300).optional(),
  userLevel: z.enum(['beginner', 'advanced']).optional().default('beginner'),
});

const AuditResultSchema = z.object({
  overallScore: z.number().transform((n) => Math.max(0, Math.min(100, Math.round(n)))),
  aiFlavorLevel: z.enum(['low', 'medium', 'high']).default('medium'),
  summaryVerdict: z.string(),
  keepAsIs: z.array(z.string()).default([]).transform((a) => a.slice(0, 5)),
  flags: z
    .array(
      z.object({
        expId: z.string(),
        bulletIndex: z.number().int().min(0),
        originalText: z.string(),
        flagType: z.enum(['ai_buzzword', 'boilerplate_demo', 'unverified_metric', 'vague_impact']),
        flagLabel: z.string(),
        whyRisky: z.string(),
        honestRewrite: z.string(),
        interviewTrap: z.string(),
      })
    )
    .default([])
    .transform((a) => a.slice(0, 6)),
  githubDiscoveries: z
    .array(
      z.object({
        filePath: z.string(),
        suggestedBullet: z.string(),
        plainExplanation: z.string(),
      })
    )
    .default([])
    .transform((a) => a.slice(0, 3)),
});

async function fetchRepoFast(url: string): Promise<RepoInspectionResult | null> {
  try {
    return await Promise.race([
      inspectGitHubRepoViaMcp(url),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 6000)),
    ]);
  } catch {
    return null;
  }
}

function buildRuleAuditFallback(resume: StructuredResume) {
  const aiBuzzRe = /(赋能|闭环|架构重构|显著提升|极大提高|运行比较稳定|运行正常|高度可扩展|极致体验|300%|百万)/;
  const flags: z.infer<typeof AuditResultSchema>['flags'] = [];

  for (const exp of resume.experiences) {
    exp.bullets.forEach((bullet, idx) => {
      if (flags.length >= 4) return;
      if (aiBuzzRe.test(bullet) || bullet.length < 35) {
        flags.push({
          expId: exp.id,
          bulletIndex: idx,
          originalText: bullet,
          flagType: aiBuzzRe.test(bullet) ? 'ai_buzzword' : 'vague_impact',
          flagLabel: aiBuzzRe.test(bullet) ? 'AI 空话 / 缺乏依据' : '缺少技术细节',
          whyRisky: 'HR 和技术面试官每天看上百份简历，看到泛泛的形容词会直接划过，或一追问具体实现就露馅。',
          honestRewrite: `${bullet.replace(/[。！!]+$/, '')}；补充你亲手解决的 1 个具体报错或边界测试验证结果（如：通过 [待填实测工具] 验证边界场景通过）。`,
          interviewTrap: '面试官一定会追问：你具体改了哪一块代码、遇到过什么报错、怎么验证修好了？',
        });
      }
    });
  }

  return {
    overallScore: 72,
    aiFlavorLevel: flags.length >= 2 ? ('medium' as const) : ('low' as const),
    summaryVerdict: '已完成基础防穿帮扫描，建议点击标红条目的「师兄 3 问挖细节」补足你真实做过的工程细节。',
    keepAsIs: ['教育背景、时间线与技术栈结构清晰，建议保持真实原貌，不虚构任何数字。'],
    flags,
    githubDiscoveries: [],
  };
}

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getOrCreateSessionUser();
    const override = extractLlmOverrideFromRequest(req);
    const ip = extractClientIp(req);

    if (!override) {
      const rate = checkIpRateLimit(`audit:${ip}`, 35, 60_000);
      if (!rate.allowed) {
        return NextResponse.json({ error: `请求较频繁，请 ${rate.retryAfterSec} 秒后再试` }, { status: 429 });
      }
      const budget = await checkDailyBudget();
      if (!budget.allowed) {
        return NextResponse.json(
          { error: '今日全站免费额度已达上限，可在右上角「模型设置」填入自有 Key 无限制继续使用' },
          { status: 429 }
        );
      }
    }

    const { id } = await context.params;
    const body = AuditReqSchema.parse(await req.json());

    const doc = await prisma.resumeDocument.findFirst({
      where: { id, userId: user.id },
    });
    if (!doc) {
      return NextResponse.json({ error: '简历文档不存在' }, { status: 404 });
    }

    const resume: StructuredResume = body.data || JSON.parse(doc.dataJson);
    const effectiveGithub = (body.githubUrl ?? doc.githubUrl ?? resume.profile.github ?? '').trim();
    const repoInfo = effectiveGithub ? await fetchRepoFast(effectiveGithub) : null;
    const hasLiveRepo = Boolean(repoInfo && repoInfo.source === 'github-mcp-live' && repoInfo.files.length > 0);

    const indexedBullets = resume.experiences
      .map(
        (exp) =>
          `[expId=${exp.id}] ${exp.title} (${exp.role}):\n` +
          exp.bullets.map((b, i) => `  bulletIndex=${i}: ${b}`).join('\n')
      )
      .join('\n\n');

    const repoContext =
      hasLiveRepo && repoInfo
        ? `【已真实读取的 GitHub 仓库 ${repoInfo.repoFullName}】\n目录：${repoInfo.treePaths.slice(0, 30).join(', ')}\n` +
          repoInfo.files.map((f) => `--- ${f.path} ---\n${f.content.slice(0, 1200)}`).join('\n')
        : '（未连接真实 GitHub 源码，githubDiscoveries 必须返回空数组 []）';

    const levelTone =
      body.userLevel === 'beginner'
        ? '当前用户是零基础/无实习小白：请用通俗直白的大白话点出问题，给出的 honestRewrite 必须克制踏实、绝不堆吓人黑话，确保他面试张嘴就能讲清楚！'
        : '当前用户有一定工程/实习基础：按一线互联网技术面试官标准严苛挑刺，去掉任何虚浮包装，突出并发/一致性/异常兜底与可验证证据。';

    const system = `你是「OfferPilot 反 AI 味简历安检官」，专治 2026 计算机校招中“ChatGPT 瞎编吹牛、AI 味空话、烂大街课设 Demo、一问就穿帮”四大毒瘤。
${levelTone}

严格遵守 5 条铁律：
1. 【严禁瞎编数据】绝不允许编造 QPS、日活、百分比！如果原句缺少依据，改为实在的工程机制表述，或至多放 1 个 [待填入真实数据] 提示。
2. 【精准定位】flags 里每个条目的 expId 和 bulletIndex 必须严格来自下方给定编号；只标真正有风险的 2-5 条，写得好的原样放进 keepAsIs。
3. 【去 AI 味】识别“赋能、闭环、主导架构重构、运行稳定、显著提升”等 HR 一眼识破的 AI 空话（ai_buzzword）、烂大街模板描述（boilerplate_demo）和无依据夸张指标（unverified_metric）。
4. 【GitHub 源码挖宝】若上方提供了真实源码文件，从代码里挖掘 2-3 条“代码里真实现了但简历没写”的亮点放进 githubDiscoveries，每条必须标注真实 filePath、可直接塞进简历的 suggestedBullet，以及用大白话教用户怎么跟面试官讲的 plainExplanation。若无真实源码，返回 []。
5. 【严格纯 JSON】字符串内禁止英文双引号 "，一律改用「」。`;

    const prompt = `目标岗位：${resume.profile.targetRole || '软件开发实习生'}

【完整简历文本】
${structuredResumeToPlainText(resume).slice(0, 3200)}

【带编号的项目要点（用于精确定位 flags）】
${indexedBullets.slice(0, 2600)}

${repoContext.slice(0, 4200)}

请输出 JSON：
{
  "overallScore": 76,
  "aiFlavorLevel": "low | medium | high",
  "summaryVerdict": "一句话毒舌但真诚的总评",
  "keepAsIs": ["写得扎实建议保留的具体亮点"],
  "flags": [
    {
      "expId": "project-1",
      "bulletIndex": 0,
      "originalText": "原句",
      "flagType": "ai_buzzword | boilerplate_demo | unverified_metric | vague_impact",
      "flagLabel": "如：AI 空话警报 / 课设模板感太重 / 缺少实测依据",
      "whyRisky": "面试官看到这句的真实心理吐槽",
      "honestRewrite": "去 AI 味、零造假、面试能接住的务实改写版",
      "interviewTrap": "写这句后，面试官大概率顺着追问的问题"
    }
  ],
  "githubDiscoveries": [
    {
      "filePath": "src/xxx.ts",
      "suggestedBullet": "可直接加入简历的一条真实工程亮点",
      "plainExplanation": "用 2-3 句生活大白话教候选人怎么在面试里把这段代码讲清楚"
    }
  ]
}`;

    let result: z.infer<typeof AuditResultSchema>;
    let usedFallback = false;
    try {
      const llmRes = await callLlmJson({
        system,
        prompt,
        schema: AuditResultSchema,
        temperature: 0.2,
        maxTokens: 2800,
        signal: AbortSignal.timeout(20_000),
        override,
      });
      result = llmRes.data;
      if (!hasLiveRepo) result.githubDiscoveries = [];
    } catch {
      usedFallback = true;
      result = buildRuleAuditFallback(resume);
    }

    const healthPayload = {
      ...result,
      repoChecked: hasLiveRepo ? repoInfo?.repoFullName || '' : '',
      checkedFiles: hasLiveRepo ? (repoInfo?.files || []).map((f) => f.path) : [],
      usedFallback,
      auditedAt: new Date().toISOString(),
    };

    await prisma.resumeDocument.update({
      where: { id: doc.id },
      data: {
        ...(body.data ? { dataJson: JSON.stringify(body.data) } : {}),
        ...(effectiveGithub ? { githubUrl: effectiveGithub } : {}),
        healthCheckJson: JSON.stringify(healthPayload),
      },
    });

    return NextResponse.json({ healthCheck: healthPayload });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : '简历安检失败，请稍后重试' },
      { status: 400 }
    );
  }
}
