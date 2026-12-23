import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { getOrCreateSessionUser } from '@/lib/auth';
import { callLlmJson, extractLlmOverrideFromRequest } from '@/lib/llm';
import { checkDailyBudget, checkIpRateLimit, extractClientIp } from '@/lib/rate-limit';
import type { StructuredResume } from '@/lib/resume-schema';
import type { InterviewReviewReport } from '@/lib/review-types';

export const maxDuration = 60;

const AnalyzeReqSchema = z.object({
  sessionId: z.string().optional(),
  transcript: z.string().max(18000).optional().default(''),
  company: z.string().max(80).optional().default('目标公司'),
  role: z.string().max(80).optional().default('软件开发实习生'),
  roundLabel: z.string().max(40).optional().default('业务一面'),
  documentId: z.string().optional(),
});

const LlmReviewSchema = z.object({
  overallVerdict: z.string(),
  topStrengths: z.array(z.string()).min(1).max(4),
  topIssues: z.array(z.string()).min(1).max(4),
  nextRoundPriorities: z.array(z.string()).min(1).max(4),
  questionReviews: z
    .array(
      z.object({
        id: z.string(),
        topic: z.string(),
        interviewerIntent: z.string(),
        rating: z.enum(['good', 'improve', 'critical']).default('improve'),
        originalAnswer: z.string(),
        highlightedPhrases: z
          .array(
            z.object({
              phrase: z.string(),
              reason: z.string(),
              severity: z.enum(['critical', 'warn']).default('warn'),
            })
          )
          .default([]),
        whatsGood: z.array(z.string()).default([]),
        whatsWrong: z.array(z.string()).default([]),
        improvedScript: z.string(),
        whatChanged: z.array(z.string()).default([]),
      })
    )
    .min(1)
    .max(8),
  writebackSuggestions: z
    .array(
      z.object({
        id: z.string(),
        sourceQuestionId: z.string().default('Q01'),
        section: z.string().default('项目经历'),
        expId: z.string().optional(),
        bulletIndex: z.number().int().optional(),
        changeType: z.enum(['soften_risk', 'add_detail', 'calibrate']).default('calibrate'),
        changeLabel: z.string().default('口径校准'),
        reason: z.string(),
        beforeText: z.string().default(''),
        afterText: z.string(),
      })
    )
    .default([]),
});

/**
 * Step 5 & 6 核心引擎：
 * 把「真实面试录音转文字（飞书妙记/通义听悟）」或「站内模拟面试记录」
 * 拆成左右对照标红逐题复盘报告，并生成 Step 6 可直接回写到母版简历的口径校准清单。
 */
export async function POST(req: Request) {
  try {
    const user = await getOrCreateSessionUser();
    const override = extractLlmOverrideFromRequest(req);
    const ip = extractClientIp(req);

    let allowLlm = true;
    if (!override) {
      const rate = checkIpRateLimit(`review:${ip}`, 20, 60_000);
      if (!rate.allowed) {
        return NextResponse.json(
          { error: `请求较频繁，请 ${rate.retryAfterSec} 秒后再试` },
          { status: 429 }
        );
      }
      const budget = await checkDailyBudget();
      if (!budget.allowed) allowLlm = false;
    }

    const body = AnalyzeReqSchema.parse(await req.json());

    let company = body.company.trim() || '目标公司';
    let role = body.role.trim() || '开发实习生';
    let roundLabel = body.roundLabel.trim() || '业务一面';
    let sourceType: 'transcript' | 'mock_session' = 'transcript';
    let conversationText = body.transcript.trim();

    if (body.sessionId) {
      const session = await prisma.interviewSession.findFirst({
        where: { id: body.sessionId, userId: user.id },
      });
      if (!session) {
        return NextResponse.json({ error: '未找到对应的模拟面试记录' }, { status: 404 });
      }
      sourceType = 'mock_session';
      role = session.targetRole || role;
      try {
        const repoCtx = session.repoContextJson ? JSON.parse(session.repoContextJson) : null;
        if (repoCtx?.__sessionMeta?.companyName) company = repoCtx.__sessionMeta.companyName;
        if (repoCtx?.__sessionMeta?.interviewStyleLabel) {
          roundLabel = repoCtx.__sessionMeta.interviewStyleLabel;
        }
      } catch {
        // ignore
      }
      const msgs = JSON.parse(session.messagesJson || '[]') as Array<{
        role: string;
        content: string;
      }>;
      conversationText = msgs
        .map((m) => `${m.role === 'user' ? '候选人' : '面试官'}：${m.content}`)
        .join('\n\n');
    }

    if (conversationText.length < 25) {
      return NextResponse.json(
        { error: '请先粘贴至少 25 字的真实面试文字稿（或选择一场已有对话的模拟面试）' },
        { status: 400 }
      );
    }

    // 加载用户最新母版简历，用于精准定位 Step 6 回写坐标（expId + bulletIndex）
    const masterDoc = body.documentId
      ? await prisma.resumeDocument.findFirst({
          where: { id: body.documentId, userId: user.id },
        })
      : await prisma.resumeDocument.findFirst({
          where: { userId: user.id },
          orderBy: { updatedAt: 'desc' },
        });

    let resumeContextStr = '（用户尚未在简历工坊建立母版简历）';
    let parsedMaster: StructuredResume | null = null;
    if (masterDoc) {
      try {
        parsedMaster = JSON.parse(masterDoc.dataJson) as StructuredResume;
        const lines: string[] = [];
        for (const exp of parsedMaster.experiences) {
          lines.push(`[expId=${exp.id}] ${exp.title}（${exp.role}）`);
          exp.bullets.forEach((b, idx) => {
            lines.push(`  bulletIndex=${idx}: ${b}`);
          });
        }
        resumeContextStr = lines.join('\n').slice(0, 2600);
      } catch {
        // ignore
      }
    }

    const buildFallback = (): InterviewReviewReport => {
      const sampleSnippet = conversationText.slice(0, 220);
      const firstExp = parsedMaster?.experiences?.[0];
      return {
        id: `rev-${Date.now()}`,
        sourceType,
        sessionId: body.sessionId,
        company,
        role,
        roundLabel,
        analyzedAt: new Date().toISOString(),
        overallVerdict:
          '整体沟通态度踏实，能说清项目背景，但在核心原理解释、量化口径和异常边界兜底上仍需收紧结构，建议先按逐题高分口述稿顺 2 遍再进下一轮。',
        goodCount: 1,
        improveCount: 1,
        criticalCount: 0,
        topStrengths: ['能结合真实做过的流程作答，没有空喊概念口号'],
        topIssues: ['回答偏流水账，缺少「先结论 → 再关键步骤 → 最后边界/验证」的三段式结构'],
        nextRoundPriorities: [
          '把每道核心项目题压缩到 60–90 秒，先抛结果再讲具体做法',
          '对简历里提到的技术名词与数据口径做一次统一校准，避免现场临场卡壳',
        ],
        questionReviews: [
          {
            id: 'Q01',
            topic: '核心项目经历与落地细节核验',
            interviewerIntent: '判断这个项目是不是你亲手跑通的，遇到报错或边界情况怎么排查解决。',
            rating: 'improve',
            originalAnswer: sampleSnippet,
            highlightedPhrases: [],
            whatsGood: ['交代了项目背景和主要功能，方向贴合岗位需求'],
            whatsWrong: ['缺少具体的异常边界处理案例和实测验证口径，容易被继续追问问住'],
            improvedScript:
              '我先说结论：这个项目主要解决 XX 场景里人工处理慢/容易出错的痛点。具体做法分三步：第一步搭通核心流程，第二步针对超时/异常输入加了兜底校验，第三步我用真实样本本地验证了主流程与异常场景都能稳定通过。',
            whatChanged: ['把铺垫压缩到 1 句话先抛结论', '补上了异常兜底与真实本地验证口径'],
          },
        ],
        writebackSuggestions:
          firstExp && firstExp.bullets[0]
            ? [
                {
                  id: 'wb-1',
                  sourceQuestionId: 'Q01',
                  section: firstExp.title || '项目经历',
                  expId: firstExp.id,
                  bulletIndex: 0,
                  changeType: 'calibrate',
                  changeLabel: '口径校准',
                  reason: '让简历表述与面试时你能自然讲透的实测边界保持一致，避免下场面试被追问穿帮。',
                  beforeText: firstExp.bullets[0],
                  afterText: `${firstExp.bullets[0].replace(/[。；;]+$/, '')}，并针对空输入与异常超时完成本地边界用例验证。`,
                },
              ]
            : [],
      };
    };

    if (!allowLlm) {
      return NextResponse.json({ report: buildFallback(), usedFallback: true });
    }

    const system = `你是顶级计算机校招/实习面试复盘教练。你的任务是把一段真实面试录音文字稿（或模拟面试对话），拆解成一份极其直观、接地气的【左右对照逐题复盘报告】+【面试反哺回写简历建议】。

严格铁律：
1. 绝不替候选人编造虚假数据或没做过的经历！所有「改进后的高分口述稿」和「回写简历建议」必须基于对话和原简历里的真实事实，只优化结构、删去啰嗦和空话、补齐诚实边界；
2. 每道题的 highlightedPhrases 必须是 originalAnswer 中【逐字原样出现】的子串（8–30 字），专门标出原话里“啰嗦、空泛、说虚、数据口径前后矛盾”的句子，并说明原因；
3. writebackSuggestions（2–4 条）要精准对照【用户母版简历坐标 expId + bulletIndex】给出：
   - changeType="soften_risk"（面试被问倒的高危/夸大词，建议降级成讲得顺的踏实表述）
   - changeType="add_detail"（面试里答得很好但简历没写出来的真实亮点，建议补进简历）
   - changeType="calibrate"（统一简历与口述的数据/范围口径，防止下次再踩坑）
4. 严格输出纯 JSON，字符串内禁止出现英文双引号 "，一律改用中文书名号或「」。`;

    const prompt = `目标公司：${company}
目标岗位：${role}
面试轮次：${roundLabel}

【用户当前母版简历条目（供回写定位 expId 与 bulletIndex）】
${resumeContextStr}

【本场面试完整对话 / 录音转文字稿】
${conversationText.slice(0, 9500)}

请提炼出 2–6 道核心考察题并严格输出以下 JSON 结构：
{
  "overallVerdict": "2-3 句一针见血的总评（先说整体达不达标、最大亮点与最致命失分点）",
  "topStrengths": ["亮点1", "亮点2"],
  "topIssues": ["致命/高频问题1", "问题2"],
  "nextRoundPriorities": ["下一轮前最先补齐的动作1", "动作2"],
  "questionReviews": [
    {
      "id": "Q01",
      "topic": "本题核心考题概括",
      "interviewerIntent": "面试官真正想考察什么",
      "rating": "good | improve | critical",
      "originalAnswer": "摘录或整理候选人本题的原话（保留口语，便于标红对照）",
      "highlightedPhrases": [
        {"phrase": "原话中逐字出现的啰嗦/空话片段", "reason": "为什么这句话会扣分", "severity": "critical | warn"}
      ],
      "whatsGood": ["答得好的地方"],
      "whatsWrong": ["失分点或被问住的漏洞"],
      "improvedScript": "用自然大白话重写的高分口述稿（60-150字，三段式结构，绝不瞎编数据）",
      "whatChanged": ["改动说明1：删去了什么啰嗦铺垫", "改动说明2：补上了什么边界与口径"]
    }
  ],
  "writebackSuggestions": [
    {
      "id": "wb-1",
      "sourceQuestionId": "Q01",
      "section": "对应项目或实习名称",
      "expId": "从上方简历坐标复制（若无则省略）",
      "bulletIndex": 0,
      "changeType": "soften_risk | add_detail | calibrate",
      "changeLabel": "降级防穿帮 | 补充真亮点 | 口径校准",
      "reason": "为什么要这样回写进简历",
      "beforeText": "原简历对应句（若新增可为空）",
      "afterText": "校准后的扎实简历句（绝不造假）"
    }
  ]
}`;

    try {
      const llmRes = await callLlmJson({
        system,
        prompt,
        schema: LlmReviewSchema,
        temperature: 0.25,
        maxTokens: 3600,
        signal: AbortSignal.timeout(28_000),
        override,
      });

      const d = llmRes.data;
      const goodCount = d.questionReviews.filter((q) => q.rating === 'good').length;
      const improveCount = d.questionReviews.filter((q) => q.rating === 'improve').length;
      const criticalCount = d.questionReviews.filter((q) => q.rating === 'critical').length;

      const report: InterviewReviewReport = {
        id: `rev-${Date.now()}`,
        sourceType,
        sessionId: body.sessionId,
        company,
        role,
        roundLabel,
        analyzedAt: new Date().toISOString(),
        overallVerdict: d.overallVerdict,
        goodCount,
        improveCount,
        criticalCount,
        topStrengths: d.topStrengths,
        topIssues: d.topIssues,
        nextRoundPriorities: d.nextRoundPriorities,
        questionReviews: d.questionReviews,
        writebackSuggestions: d.writebackSuggestions,
      };

      return NextResponse.json({ report, usedFallback: false });
    } catch {
      return NextResponse.json({ report: buildFallback(), usedFallback: true });
    }
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : '生成面试复盘失败，请稍后重试' },
      { status: 400 }
    );
  }
}
