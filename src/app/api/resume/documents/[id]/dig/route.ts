import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { getOrCreateSessionUser } from '@/lib/auth';
import { callLlmJson, extractLlmOverrideFromRequest } from '@/lib/llm';
import { checkDailyBudget, checkIpRateLimit, extractClientIp } from '@/lib/rate-limit';

export const maxDuration = 60;

const DigReqSchema = z.object({
  stage: z.enum(['questions', 'rewrite']),
  projectTitle: z.string().min(1).max(160),
  bulletText: z.string().min(5).max(800),
  targetRole: z.string().max(80).optional().default('软件开发实习生'),
  userLevel: z.enum(['beginner', 'advanced']).optional().default('beginner'),
  answers: z
    .array(
      z.object({
        question: z.string(),
        answer: z.string(),
      })
    )
    .optional(),
});

const DigQuestionsSchema = z.object({
  questions: z
    .array(
      z.object({
        id: z.string(),
        question: z.string(),
        plainHint: z.string().default(''),
        quickOptions: z.array(z.string()).min(2).max(4),
      })
    )
    .min(2)
    .max(3),
});

const DigRewriteSchema = z.object({
  honestBullet: z.string(),
  plainTalkScript: z.string(),
  evidenceLab30Min: z.object({
    needed: z.boolean(),
    title: z.string().default(''),
    steps: z.array(z.string()).default([]),
    expectedMetricPlaceholder: z.string().default(''),
  }),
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
      const rate = checkIpRateLimit(`dig:${ip}`, 35, 60_000);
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

    const body = DigReqSchema.parse(await req.json());
    const isAndroidContext = /(Android|安卓|客户端|Kotlin|Activity|Fragment|WebView|RecyclerView|Handler|OkHttp|Compose|Jetpack)/i.test(
      `${body.targetRole}\n${body.projectTitle}\n${body.bulletText}`
    );

    if (body.stage === 'questions') {
      const domainGuide = isAndroidContext
        ? '【Android 客户端专家师兄模式】：对方正在准备 Android 客户端求职/实习跳槽！你的 3 个提问必须极其懂客户端工程：优先挖她/他有没有用过 Android Studio Profiler / LeakCanary / Perfetto / adb shell am start -W 测过性能、有没有修过 Crash/ANR/内存泄漏/列表滑动卡顿/弱网重复提交/WebView 释放问题，帮助把“日常写业务页面、修 Bug”升级成高含金量稳定性或性能优化亮点！每个问题都要配 3 个接地气的快捷选项（含“目前还没测过，教我 30 分钟用 Android Studio 补测”保底项）。'
        : body.userLevel === 'beginner'
        ? '【极其重要：对方是零基础小白！】提问严禁扔生僻黑话！每个问题都必须说人话（如：你当时有没有测过同时点两次会咋样？页面或者接口报错时你怎么修的？），并给 3 个带“我还没做过/不太确定”保底项的快捷选项，让他 30 秒点选就能答完！'
        : '对方有一定基础，问题聚焦于真实技术选型取舍、异常边界与可复现验证手段，给出 3 个高信息量快捷选项。';

      const system = `你是耐心的计算机大厂直系师兄，正在帮学弟/学妹把简历上一句平淡或像水课设/实习打杂的描述，通过「3 个极其接地气的白话问题」挖出真实能写进简历的工程细节。
${domainGuide}
严格输出纯 JSON，不要包含英文双引号 "。`;

      const prompt = `目标岗位：${body.targetRole}
项目名称：${body.projectTitle}
待深挖的简历原句：${body.bulletText}

请输出 3 个师兄追问 JSON：
{
  "questions": [
    {
      "id": "q1",
      "question": "一句接地气的白话问题",
      "plainHint": "用一句话解释为什么面试官关心这个点",
      "quickOptions": ["真实情况选项A", "真实情况选项B", "目前还没测过/不太清楚，想让我教我30分钟补一个"]
    }
  ]
}`;

      try {
        const res = await callLlmJson({
          system,
          prompt,
          schema: DigQuestionsSchema,
          temperature: 0.3,
          maxTokens: 1200,
          signal: AbortSignal.timeout(18_000),
          override,
        });
        return NextResponse.json(res.data);
      } catch {
        return NextResponse.json({
          questions: [
            {
              id: 'q1',
              question: '这个功能里，你自己亲手改过或调通最费劲的一个小 Bug 是什么？',
              plainHint: '哪怕只是一个很小的报错排查，也比空喊「运行稳定」真实十倍',
              quickOptions: [
                '前后端传数据格式对不上 / 跨域或接口报错，排查后修通了',
                '输入为空、重复点击或超长文本时出异常，加了校验兜底',
                '目前主要照着跑通基础功能，还没专门测过边界情况',
              ],
            },
            {
              id: 'q2',
              question: '这个功能现在怎么证明它是好用的？（怎么测试或演示的？）',
              plainHint: '面试官最怕你只说「感觉挺快」，有实际验证动作就会立刻加分',
              quickOptions: [
                '用浏览器 F12 / Postman 手动测过全部核心接口并截过耗时',
                '写过单元测试或自动化脚本跑通核心逻辑',
                '还没测过具体数据，想让我给你一个 30 分钟本地实测步骤',
              ],
            },
            {
              id: 'q3',
              question: '如果面试官让你 1 分钟讲清这块代码是怎么流转的，你最有把握讲哪一部分？',
              plainHint: '我们只把你真正讲得清的部分写进简历，绝不给你挖坑',
              quickOptions: [
                '页面点击到发请求、后端存数据库再返回界面的完整流程',
                '某一个具体核心函数或算法逻辑（比如校验、过滤、超时控制）',
                '现在还比较模糊，希望先用大白话教我怎么讲',
              ],
            },
          ],
        });
      }
    }

    // stage === 'rewrite'
    const qaText = (body.answers || [])
      .map((a, i) => `Q${i + 1}: ${a.question}\n候选人真实回答：${a.answer}`)
      .join('\n\n');

    const system = `你是「OfferPilot 零造假简历改写师兄」。
根据候选人对 3 个问题的真实回答，帮他把原句改写成一段**完全真实、零 AI 味、绝不瞎编数字、且面试官追问时他能张嘴讲顺**的简历要点！
${
  isAndroidContext
    ? '【Android 简历专项】善于把日常业务开发/修 Bug 提炼为「稳定性治理、内存/卡顿/弱网/冷启动优化、架构解耦（MVVM/协程/组件化）」等客户端 Tech Lead 最买账的表述；若缺少实测指标，evidenceLab30Min 给出用 Android Studio Profiler / LeakCanary / adb shell am start -W 20 分钟实测真实数据的步骤，绝不造假！'
    : ''
}
同时：
1. 生成 plainTalkScript（3 句大白话，直接教他在面试现场怎么自然讲出这句改写，零黑话！）。
2. 如果候选人回答中透露「还没做过测试/压测/边界验证」，把 evidenceLab30Min.needed 设为 true，并给出一个他在自己电脑 30 分钟内真能跑完的极简实测步骤，绝不帮他造假数据！
严格输出纯 JSON，不要包含英文双引号 "。`;

    const prompt = `目标岗位：${body.targetRole}
项目名称：${body.projectTitle}
原句：${body.bulletText}

【候选人的真实回答】
${qaText}

请输出 JSON：
{
  "honestBullet": "改写后的单条简历要点（60-115字，真实扎实，绝不造假）",
  "plainTalkScript": "面试官问到这一条时，直接能脱口而出的 3 句大白话讲法",
  "evidenceLab30Min": {
    "needed": true,
    "title": "30 分钟本地补齐真实证据小实验（如：用 Chrome F12 实测核心接口耗时与边界拦截）",
    "steps": ["第1步：...", "第2步：...", "第3步：把测到的真实数字替换进简历"],
    "expectedMetricPlaceholder": "测完可真实写进简历的数字示例（如：实测本地接口平均响应 45ms）"
  }
}`;

    try {
      const res = await callLlmJson({
        system,
        prompt,
        schema: DigRewriteSchema,
        temperature: 0.25,
        maxTokens: 1600,
        signal: AbortSignal.timeout(19_000),
        override,
      });
      return NextResponse.json(res.data);
    } catch {
      const ansSummary = (body.answers || []).map((a) => a.answer).filter(Boolean).join('；');
      return NextResponse.json({
        honestBullet: `${body.bulletText.replace(/[。！!]+$/, '')}；围绕「${ansSummary.slice(0, 50) || '核心业务流程'}」完成了边界异常校验与前后端联调验证，保证主流程稳定可演示。`,
        plainTalkScript: `面试时直接这样讲：第一，这块主要是为了解决用户操作时容易出错的问题；第二，我具体核对了前后端数据格式和空值/重复提交边界；第三，我用浏览器 F12 和接口工具逐个测通了主流程，目前都能稳定演示。`,
        evidenceLab30Min: {
          needed: true,
          title: '20 分钟本地补齐真实可讲证据',
          steps: [
            '启动本地项目，按 F12 打开 Chrome Network 面板，触发一次该核心功能并记录真实接口状态码与耗时（ms）。',
            '故意输入空内容或快速连续点击两次按钮，观察页面和后端是否报错，顺手加一行判空或按钮禁用防抖。',
            '把你亲眼测到的耗时和修掉的边界现象写成一句话替换进简历。',
          ],
          expectedMetricPlaceholder: '实测核心接口响应约 XX ms，覆盖空值与重复提交边界',
        },
      });
    }
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : '深度挖掘失败，请稍后重试' },
      { status: 400 }
    );
  }
}
