import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { getOrCreateSessionUser } from '@/lib/auth';
import { callLlmJson, callLlmText, extractLlmOverrideFromRequest } from '@/lib/llm';
import { checkDailyBudget, checkIpRateLimit, extractClientIp } from '@/lib/rate-limit';

export const maxDuration = 60;

const TutorRequestSchema = z.object({
  mode: z.enum(['chat', 'distill']).optional().default('chat'),
  focusQuestion: z.string().max(1500).optional().default(''),
  messages: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().min(1).max(3000),
      })
    )
    .min(1)
    .max(20),
});

const DistillDraftSchema = z.object({
  title: z.string().min(2).max(160),
  category: z.string().max(40).default('项目深挖与架构'),
  plainExplanation: z.string().min(10).max(1800),
  spokenScript: z.string().min(10).max(900),
  keyPoints: z.array(z.string()).min(1).max(6).default([]),
  followUpTraps: z.array(z.string()).max(4).default([]),
  tags: z.array(z.string()).max(6).default([]),
});

function inferCategoryFromRoleAndText(role: string, text: string): string {
  const hay = `${role} ${text}`.toLowerCase();
  if (/android|kotlin|handler|binder|anr|compose|retrofit|looper|epoll|messagequeue|apk/.test(hay)) {
    return 'Android / 客户端';
  }
  if (/agent|rag|llm|prompt|mcp|langchain|langgraph|向量|大模型|微调|eval/.test(hay)) {
    return 'AI Agent / 大模型';
  }
  if (/redis|mysql|sql|mq|kafka|并发|事务|锁|微服务|go|java|spring|索引/.test(hay)) {
    return '后端与数据库';
  }
  if (/tcp|http|https|进程|线程|协程|内存|gc|jvm|操作系统|计网/.test(hay)) {
    return '计算机基础八股';
  }
  if (/react|next|vue|typescript|css|浏览器|dom|前端/.test(hay)) {
    return '前端与全栈';
  }
  if (/dp|动态规划|二叉树|链表|回溯|算法|复杂度|快排|力扣/.test(hay)) {
    return '算法与数据结构';
  }
  return '项目深挖与架构';
}

/**
 * 模拟面试室「旁听 AI 辅导助教」：
 * - 独立于左侧面试官对话，绝不写入 InterviewSession.messagesJson，不影响面试官评分；
 * - mode='chat'：无限追问讲解原理、举生活类比、给 30 秒口述示范；
 * - mode='distill'：把刚才不懂的地方与助教对话浓缩成结构化面试学习笔记草稿，供一键存入云端笔记库。
 */
export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getOrCreateSessionUser();
    const override = extractLlmOverrideFromRequest(req);
    const ip = extractClientIp(req);

    if (!override) {
      const rate = checkIpRateLimit(`tutor:${ip}`, 45, 60_000);
      if (!rate.allowed) {
        return NextResponse.json(
          { error: `助教请求较频繁，请 ${rate.retryAfterSec} 秒后再试` },
          { status: 429 }
        );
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
    const session = await prisma.interviewSession.findFirst({
      where: { id, userId: user.id },
    });
    if (!session) {
      return NextResponse.json({ error: '面试会话不存在' }, { status: 404 });
    }

    const body = TutorRequestSchema.parse(await req.json());

    let companyName = '';
    try {
      const parsedCtx = session.repoContextJson ? JSON.parse(session.repoContextJson) : null;
      companyName = parsedCtx?.__sessionMeta?.companyName || '';
    } catch {
      // ignore
    }

    const sessionMsgs = (() => {
      try {
        return JSON.parse(session.messagesJson) as Array<{ role: string; content: string }>;
      } catch {
        return [];
      }
    })();

    const latestInterviewerQuestion =
      body.focusQuestion.trim() ||
      [...sessionMsgs].reverse().find((m) => m.role === 'assistant')?.content ||
      '请讲讲你项目里最核心的实现原理。';

    if (body.mode === 'distill') {
      const conversationText = body.messages
        .map((m) => `${m.role === 'user' ? '同学追问' : '旁听助教'}：${m.content}`)
        .join('\n\n')
        .slice(0, 4200);

      const distillSystem = `你是「OfferPilot 面试笔记提炼师」。
请把候选人在模拟面试中**被问住的知识点**以及**和旁听助教的答疑对话**，整理成一张考前 30 秒就能看懂背顺的高质量个人学习笔记。
要求：
1. title：用清晰简洁的问句或知识点名作标题（8-38字，如「Android MessageQueue 如何用 epoll 阻塞唤醒且不卡死主线程？」）；
2. category：从以下分类任选其一：「AI Agent / 大模型」「Android / 客户端」「后端与数据库」「计算机基础八股」「前端与全栈」「项目深挖与架构」「算法与数据结构」「其他面试笔记」；
3. plainExplanation：用通俗生活大白话把底层原理讲透（120-320字，零空话，小白看一遍就能真正懂）；
4. spokenScript：可直接对着面试官脱口而出的 **30 秒高分口述稿**（分「先说结论 → 再讲核心机制 → 补一个边界/项目结合点」，自然口语化，绝不帮用户编造没做过的假经历）；
5. keyPoints：3-5 条最关键记忆锚点（每条 15-35 字）；
6. followUpTraps：2-3 个面试官听完后最爱继续追问的坑；
7. tags：2-4 个简短技术关键词标签。
严格只输出纯 JSON，不要包含英文双引号 "。`;

      let draft: z.infer<typeof DistillDraftSchema>;
      try {
        const res = await callLlmJson({
          system: distillSystem,
          prompt: `目标公司与岗位：${companyName || '通用研发'} · ${session.targetRole}\n面试官刚问的原题：\n${latestInterviewerQuestion.slice(0, 800)}\n\n【同学与旁听助教的完整答疑】\n${conversationText}\n\n请输出纯 JSON：{"title":"...","category":"...","plainExplanation":"...","spokenScript":"...","keyPoints":["..."],"followUpTraps":["..."],"tags":["..."]}`,
          schema: DistillDraftSchema,
          temperature: 0.2,
          maxTokens: 1600,
          signal: AbortSignal.timeout(20_000),
          override,
        });
        draft = res.data;
      } catch {
        const lastAssistant =
          [...body.messages].reverse().find((m) => m.role === 'assistant')?.content || '';
        const cleanQ = latestInterviewerQuestion.replace(/\s+/g, ' ').trim();
        draft = {
          title: cleanQ.slice(0, 48) || '面试卡壳知识点笔记',
          category: inferCategoryFromRoleAndText(session.targetRole, `${cleanQ} ${conversationText}`),
          plainExplanation:
            lastAssistant.slice(0, 600) ||
            `针对「${cleanQ.slice(0, 80)}」，核心是先讲清它解决什么问题，再按步骤拆解执行流程，最后说明边界异常怎么兜底。`,
          spokenScript:
            '先讲核心结论，再按“触发条件 → 核心机制 → 异常兜底”三步口述；如果涉及更底层源码细节，如实说明已掌握主流程，并补充排查思路。',
          keyPoints: [
            '先用 1 句大白话交代背景与痛点，不直接背名词定义',
            '把核心执行链路拆成 2-3 个清晰步骤',
            '主动补充 1 个边界情况或线上排查手段',
          ],
          followUpTraps: [
            '如果并发量变大或出现超时/阻塞怎么处理？',
            '这个机制在你简历里的项目/实习中哪里实际用到过？',
          ],
          tags: [session.targetRole.slice(0, 14) || '面试复盘', '高频追问'],
        };
      }

      return NextResponse.json({
        draft: {
          ...draft,
          company: companyName ? `${companyName} · ${session.targetRole}`.slice(0, 60) : session.targetRole.slice(0, 60),
          sourceSessionId: session.id,
          sourceQuestion: latestInterviewerQuestion.slice(0, 380),
          origin: 'tutor' as const,
        },
      });
    }

    // mode === 'chat'：耐心、接地气、讲人话的旁听 AI 私教
    const tutorSystem = `你是坐在候选人旁边的「OfferPilot 旁听 AI 助教」（私下小声教他，面试官听不到，也绝不影响面试评分）。
你的受众主要是准备找实习/校招的计算机本科同学（可能是零基础小白，也可能遇到底层机制盲区）。

当前模拟面试背景：
- 目标公司与岗位：${companyName || '技术研发'} · ${session.targetRole}
- 面试官刚刚抛出的问题：${latestInterviewerQuestion.slice(0, 900)}
- 候选人简历摘要（严禁帮他捏造简历里没有的虚假经历）：
${session.resumeSnapshot.slice(0, 1400)}

回答准则：
1. **先讲人话，再讲专业词**：遇到底层概念（如 epoll、Handler、RAG、MCP、状态机、锁、事务等），先用 1 个生活场景类比让他瞬间听懂，再对应回技术名词；
2. **结构清爽易读**：用清晰的小标题或分点回答，单次回复控制在 250-450 字左右，不写冗长教科书长文；
3. **落到“面试怎么答”**：如果同学问原理，最后顺手附一段 2-3 句的「面试口述示范」，让他听完立刻敢开口答；
4. **鼓励追问**：如果同学追问某个细节，顺着他的困惑继续拆透，不敷衍、不说教。`;

    let replyText = '';
    try {
      const llmRes = await callLlmText({
        system: tutorSystem,
        messages: body.messages.slice(-12),
        temperature: 0.35,
        maxTokens: 1200,
        signal: AbortSignal.timeout(22_000),
        override,
      });
      replyText = llmRes.text;
    } catch {
      replyText = `先别慌！针对面试官刚问的这道题，咱们分三步把它彻底吃透：

1. **大白话理解本质**：先别背生僻名词，问自己两个问题——“没有这个机制之前会出什么问题？”和“它用什么办法省时间或防出错？”。
2. **拆成 3 步讲给面试官**：
   - 第一步（先给结论）：用 1 句话点明它的核心作用；
   - 第二步（讲过程）：按“收到请求/事件 → 怎么处理/等待 → 怎么唤醒/返回”顺下来；
   - 第三步（补边界）：提一句常见异常（超时、阻塞、内存泄漏或空值）怎么兜底。
3. **下一步建议**：你可以把你最卡壳的那个词直接发给我（比如“为什么不是死循环？”），我用生活例子给你拆开讲；聊懂后点下方「提炼存笔记」就能收进你的专属面试笔记本。`;
    }

    return NextResponse.json({
      reply: replyText,
      focusQuestion: latestInterviewerQuestion,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : '旁听助教暂时开小差了，请重试' },
      { status: 400 }
    );
  }
}
