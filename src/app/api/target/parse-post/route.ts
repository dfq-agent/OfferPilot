import { NextResponse } from 'next/server';
import { z } from 'zod';
import { callLlmJson, extractLlmOverrideFromRequest } from '@/lib/llm';
import { checkDailyBudget, checkIpRateLimit, extractClientIp } from '@/lib/rate-limit';

export const maxDuration = 60;

const ParsePostReqSchema = z.object({
  company: z.string().max(80).optional().default('目标公司'),
  role: z.string().max(80).optional().default('开发岗'),
  sourceHint: z.string().max(40).optional().default('牛客 / 小红书'),
  rawText: z.string().min(20).max(8000),
});

const ParsePostLlmSchema = z.object({
  authenticityLevel: z.enum(['high', 'medium', 'low']).default('medium'),
  authenticityBadge: z.string(),
  authenticityReason: z.string(),
  freshnessAssessment: z.string(),
  extractedQuestions: z.array(z.string()).min(1).max(8),
  actionableTakeaways: z.array(z.string()).min(1).max(4),
});

function buildRuleFallback(rawText: string) {
  const isSuspiciousAd = /(扫码|加微信|免费领|培训班|包就业|卖课|公众号回复|私信领)/.test(rawText);
  const hasOldTech = /(2018|2019|2020|2021|jquery|struts|ssh框架)/i.test(rawText);
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.replace(/^[\d一二三四五六七八九十]+[、.．)\s-]+/, '').trim())
    .filter((l) => l.length >= 6 && l.length <= 160 && /[?？]|(怎么|为什么|讲讲|手撕|原理|区别|实现|优化|排查)/.test(l))
    .slice(0, 6);

  return {
    authenticityLevel: isSuspiciousAd ? ('low' as const) : lines.length >= 2 ? ('high' as const) : ('medium' as const),
    authenticityBadge: isSuspiciousAd
      ? '疑似引流或注水帖'
      : lines.length >= 2
      ? '高可信一手面经'
      : '综合参考面经',
    authenticityReason: isSuspiciousAd
      ? '文中包含明显引导加微信/领资料/卖课话术，建议谨慎甄别，切勿轻信焦虑营销。'
      : '包含具体技术追问或面试环节细节，具备直接练手参考价值。',
    freshnessAssessment: hasOldTech
      ? '文中出现较早年份或老旧技术栈迹象，建议优先参考其中的通用底层考点，跳过已过时框架题。'
      : '未发现明显过时年份或陈旧技术栈，适合结合你当前的岗位 JD 针对性准备。',
    extractedQuestions:
      lines.length > 0
        ? lines
        : ['请结合这篇面经提到的核心项目场景，讲清楚你的架构设计与异常兜底方案。'],
    actionableTakeaways: [
      '把下方提炼出的真实考题直接带入模拟面试练一遍，提前暴露卡壳点。',
      '遇到不懂的底层名词，先用本站「扫盲与八股」15 秒大白话看懂再开口复述。',
    ],
  };
}

/**
 * 粘贴你在牛客 / 小红书刚看到的最新面经 → 1 秒辨真伪 + 判时效 + 去水拆出真实考题（可直接注入模拟面试官！）
 */
export async function POST(req: Request) {
  try {
    const body = ParsePostReqSchema.parse(await req.json());
    const override = extractLlmOverrideFromRequest(req);
    const ip = extractClientIp(req);

    let allowLlm = true;
    if (!override) {
      const rate = checkIpRateLimit(`parse-post:${ip}`, 30, 60_000);
      if (!rate.allowed) {
        return NextResponse.json(
          { error: `请求较频繁，请 ${rate.retryAfterSec} 秒后再试` },
          { status: 429 }
        );
      }
      const budget = await checkDailyBudget();
      if (!budget.allowed) allowLlm = false;
    }

    const currentYear = new Date().getFullYear();
    let parsedData: z.infer<typeof ParsePostLlmSchema>;

    if (!allowLlm) {
      parsedData = buildRuleFallback(body.rawText);
    } else {
      const system = `你是「OfferPilot 面经真伪鉴定与考题提炼官」（当前年份：${currentYear} 年）。
用户刚刚从牛客网 / 小红书 / 微信群复制了一篇面经贴给你，请你帮他把关，绝不让他被假面经、培训引流帖或 5 年前的过期面经误导！

请严格评估并输出纯 JSON（字符串内禁止英文双引号 "）：
1. authenticityLevel（high / medium / low）与 authenticityBadge（如「高可信一手面经」「综合整理参考」「疑似引流或注水帖」）：
   - 真实一手面经特征：有清晰轮次、具体技术追问链、手撕题细节、踩坑复盘或具体反问；
   - 疑似水帖/引流特征：通篇情绪焦虑或夸大薪资、只有泛泛标题没有技术追问、包含扫码/加微信/领资料/卖课/内推广告。
2. authenticityReason：1–2 句一针见血解释你的真伪判断依据。
3. freshnessAssessment：根据文中提及的年份、技术栈演进（如 ${currentYear} 热门 Agent/MCP/Kotlin 协程 vs 过时的旧框架）判断时效是否还适合当下参考。
4. extractedQuestions：去掉情绪废话和广告，提炼出 3–8 道最值得直接用来模拟面试的干净原题（如果是纯广告无干货，也只提炼 1 条提醒）。
5. actionableTakeaways：2–3 条立刻能落地的备战建议。`;

      try {
        const res = await callLlmJson({
          system,
          prompt: `目标公司与岗位：${body.company} · ${body.role}\n来源渠道：${body.sourceHint}\n\n【用户粘贴的原始面经正文】\n${body.rawText.slice(0, 4500)}\n\n请输出 JSON：
{
  "authenticityLevel": "high | medium | low",
  "authenticityBadge": "高可信一手面经",
  "authenticityReason": "...",
  "freshnessAssessment": "...",
  "extractedQuestions": ["问题1", "问题2", "问题3"],
  "actionableTakeaways": ["行动建议1", "行动建议2"]
}`,
          schema: ParsePostLlmSchema,
          temperature: 0.2,
          maxTokens: 1400,
          signal: AbortSignal.timeout(16_000),
          override,
        });
        parsedData = res.data;
      } catch {
        parsedData = buildRuleFallback(body.rawText);
      }
    }

    return NextResponse.json({
      post: {
        id: `ext-${Date.now()}`,
        sourceHint: body.sourceHint,
        ...parsedData,
        parsedAt: new Date().toISOString(),
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : '面经解析失败，请检查输入内容不少于 20 字' },
      { status: 400 }
    );
  }
}
