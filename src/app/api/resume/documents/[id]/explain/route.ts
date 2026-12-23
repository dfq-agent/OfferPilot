import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { getOrCreateSessionUser } from '@/lib/auth';
import { callLlmJson, extractLlmOverrideFromRequest } from '@/lib/llm';
import { checkDailyBudget, checkIpRateLimit, extractClientIp } from '@/lib/rate-limit';

export const maxDuration = 60;

const ExplainReqSchema = z.object({
  projectTitle: z.string().max(160).optional().default('我的项目'),
  bulletText: z.string().min(4).max(1000),
  targetRole: z.string().max(80).optional().default('软件开发实习生'),
});

const ExplainResultSchema = z.object({
  plainTranslation: z.string(),
  verdict: z.enum(['keep', 'simplify', 'remove']).default('keep'),
  verdictLabel: z.string(),
  verdictReason: z.string(),
  saferRewrite: z.string(),
  top2Questions: z.array(z.string()).min(2).max(3),
  plain3Sentences: z.string(),
  keyTerms: z
    .array(
      z.object({
        term: z.string(),
        plainMeaning: z.string(),
      })
    )
    .default([])
    .transform((a) => a.slice(0, 5)),
});

/**
 * 「简历逐句大白话吃透器」：
 * 专治“简历是 AI 帮写的，我自己看着都发懵、怕面试一问就穿帮”！
 * 把任意一句简历原句翻译成 30 秒生活人话 + 给出保留/降级/删掉建议 + 预测面试官最爱问的 2 句话 + 3 句大白话答法。
 */
export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getOrCreateSessionUser();
    const override = extractLlmOverrideFromRequest(req);
    const ip = extractClientIp(req);

    let allowLlm = true;
    if (!override) {
      const rate = checkIpRateLimit(`explain:${ip}`, 40, 60_000);
      if (!rate.allowed) {
        return NextResponse.json(
          { error: `请求较频繁，请 ${rate.retryAfterSec} 秒后再试` },
          { status: 429 }
        );
      }
      const budget = await checkDailyBudget();
      if (!budget.allowed) allowLlm = false;
    }

    const { id } = await context.params;
    const doc = await prisma.resumeDocument.findFirst({
      where: { id, userId: user.id },
      select: { id: true },
    });
    if (!doc) {
      return NextResponse.json({ error: '简历文档不存在' }, { status: 404 });
    }

    const body = ExplainReqSchema.parse(await req.json());

    const fallback = (): z.infer<typeof ExplainResultSchema> => {
      const hasBuzzword = /(赋能|闭环|百万|300%|高并发架构|主导重构|极致)/.test(body.bulletText);
      return {
        plainTranslation: `用大白话来说，你这句话是在告诉面试官：在「${body.projectTitle}」里，你动手把一个具体流程做通了，并且考虑了出错怎么兜底。`,
        verdict: hasBuzzword ? 'simplify' : 'keep',
        verdictLabel: hasBuzzword ? '建议换成更踏实的白话版（防穿帮）' : '听懂后可以放心保留',
        verdictReason: hasBuzzword
          ? '里面有容易招来面试官高压拷打的空泛大词，零基础或没压测过的情况下建议降级成你真讲得顺的表述。'
          : '这句话内容比较务实，只要按下面 3 句大白话练熟主流程和边界处理，一面完全接得住。',
        saferRewrite: body.bulletText
          .replace(/(赋能业务|架构重构|显著提升|极大提高|高可用高并发)/g, '完成核心功能实现与边界异常处理')
          .trim(),
        top2Questions: [
          '面试官大概率第 1 句问：这块功能具体是怎么跑起来的？你能按「点按钮 → 后台处理 → 返回结果」讲一遍吗？',
          '面试官大概率第 2 句问：你做这块时遇到过什么报错或边界情况，最后怎么排查修好的？',
        ],
        plain3Sentences:
          '第一，做这一块主要是为了解决实际用起来容易出错的卡点；第二，我的具体做法是把流程拆清楚、加上输入校验和异常兜底；第三，我自己在本地通过真实操作和接口抓包验证过主流程和异常情况都能跑通。',
        keyTerms: [],
      };
    };

    if (!allowLlm) {
      return NextResponse.json({ explanation: fallback() });
    }

    const system = `你是极其耐心、接地气的计算机直系师兄。用户可能完全零基础，且简历上很多句子是 AI 帮他润色出来的，他自己看了都发懵、生怕面试一问就死。
你的任务是帮他【30 秒彻底吃透简历上的这一句话】，严禁再甩新黑话，必须像跟室友聊天一样讲人话！

严格输出纯 JSON（字符串内禁止英文双引号 "，一律改用「」）：
1. plainTranslation：用 2–3 句最通俗的生活大白话解释这句简历到底在干嘛，零基础也能秒懂；
2. verdict：判断这句话该不该留：
   - "keep"（写得实在，听懂后放心保留）
   - "simplify"（词太装/太虚，容易被问穿帮，建议换成更安全踏实的 saferRewrite）
   - "remove"（明显瞎编吹牛/完全超出应届生能力，强烈建议直接删掉免得给自己挖坑）
3. verdictLabel（简短结论）与 verdictReason（一句大白话原因）；
4. saferRewrite：去掉装腔作势的大词后、更踏实零造假的替代表述（60–110 字）；
5. top2Questions：面试官看到这句话最有可能脱口而出的 2 个真实追问；
6. plain3Sentences：教用户直接背顺的 3 句大白话答法（绝不编造假数据，万一不懂底层也能体面收口）；
7. keyTerms：把原句里 2–4 个可能看不懂的专业词挑出来，每个词用 1 句生活大白话解释清楚！`;

    try {
      const res = await callLlmJson({
        system,
        prompt: `目标岗位：${body.targetRole}\n所属项目/实习：${body.projectTitle}\n简历原句：${body.bulletText}\n\n请输出 JSON：
{
  "plainTranslation": "...",
  "verdict": "keep | simplify | remove",
  "verdictLabel": "...",
  "verdictReason": "...",
  "saferRewrite": "...",
  "top2Questions": ["追问1", "追问2"],
  "plain3Sentences": "第一，...；第二，...；第三，...",
  "keyTerms": [{"term": "专业词", "plainMeaning": "1句生活大白话解释"}]
}`,
        schema: ExplainResultSchema,
        temperature: 0.25,
        maxTokens: 1400,
        signal: AbortSignal.timeout(16_000),
        override,
      });
      return NextResponse.json({ explanation: res.data });
    } catch {
      return NextResponse.json({ explanation: fallback() });
    }
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : '逐句拆解失败，请稍后重试' },
      { status: 400 }
    );
  }
}
