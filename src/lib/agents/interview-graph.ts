import { Annotation, END, START, StateGraph } from '@langchain/langgraph';
import { z } from 'zod';
import { callLlmJson, callLlmText, streamLlmText, type ChatMessage } from '@/lib/llm';
import type { RepoInspectionResult } from '@/lib/mcp/github-mcp';

// ==========================================
// 1. Zod 强类型契约（确保所有智能体输出绝不破坏前端与数据库）
// ==========================================

export const ResumeSuggestionSchema = z.object({
  section: z.string().min(1),
  issue: z.string().min(1),
  severity: z.enum(['high', 'medium', 'low']).default('medium'),
  improvementTag: z.string().default('STAR 工程深化'),
  expectedScoreGain: z.string().default('+3 分'),
  originalText: z.string().min(1),
  improvedText: z.string().min(1),
  rationale: z.string().min(1),
  interviewTrap: z.string().default('面试官会追问该技术点的具体实现细节与边界异常处理'),
});

export const OutlineQuestionSchema = z.object({
  id: z.string(),
  category: z.string(),
  question: z.string(),
  sourceBasis: z.string(), // 标明来自简历哪段或 GitHub 哪个源码文件
  followUpFocus: z.string(),
});

export const ScoreBreakdownSchema = z.object({
  jdMatch: z.number().min(0).max(100).default(75),
  engineeringDepth: z.number().min(0).max(100).default(75),
  quantification: z.number().min(0).max(100).default(65),
  interviewDefensibility: z.number().min(0).max(100).default(75),
});

export const OutlineDiagnosisSchema = z.object({
  overallScore: z.number().min(0).max(100),
  scoreBreakdown: ScoreBreakdownSchema.default({
    jdMatch: 75,
    engineeringDepth: 75,
    quantification: 65,
    interviewDefensibility: 75,
  }),
  matchedKeywords: z.array(z.string()).default([]),
  missingKeywords: z.array(z.string()).default([]),
  keepAsIs: z.array(z.string()).default([]),
  strengths: z.array(z.string()).min(1).max(6),
  gaps: z.array(z.string()).min(1).max(6),
  suggestions: z.array(ResumeSuggestionSchema).min(1).max(5),
  outline: z.array(OutlineQuestionSchema).min(3).max(6),
  recommendedProblemSlug: z.string().default('two-sum'),
});

export type OutlineDiagnosis = z.infer<typeof OutlineDiagnosisSchema>;

export const RadarScoreSchema = z.object({
  depth: z.number().min(0).max(100),     // 技术深度
  principle: z.number().min(0).max(100), // 原理理解
  edgeCase: z.number().min(0).max(100),  // 边界意识
  clarity: z.number().min(0).max(100),   // 表达清晰度
});

export type RadarScore = z.infer<typeof RadarScoreSchema>;

export const CriticEvalSchema = z.object({
  scores: RadarScoreSchema,
  summary: z.string(),
  weakPoints: z.array(z.string()).default([]),
  routingAdvice: z.enum(['continue', 'switch_to_coding', 'finish']).default('continue'),
});

export type CriticEval = z.infer<typeof CriticEvalSchema>;

export const DebriefReportSchema = z.object({
  overallScore: z.number().min(0).max(100),
  verdict: z.string(),
  strengths: z.array(z.string()),
  weaknesses: z.array(z.string()),
  questionReviews: z.array(
    z.object({
      topic: z.string(),
      candidatePerformance: z.string(),
      idealAnswer: z.string(),
    })
  ),
  studyPlan7Days: z.array(z.string()),
});

export type DebriefReport = z.infer<typeof DebriefReportSchema>;

export interface AgentTraceStep {
  node: string;
  roleLabel: string;
  status: 'ok' | 'fallback';
  durationMs: number;
  detail: string;
  timestamp: string;
}

// ==========================================
// 2. 角色一：出题官 Agent（简历逐条诊断改写 + MCP 源码出考纲）
// ==========================================

export const InferredJdSchema = z.object({
  inferredRole: z.string().min(2).max(60),
  inferredJd: z.string().min(40).max(1600),
});

/**
 * 当用户留空目标 JD 时，根据简历真实技术栈与项目背景自动推演最贴合的目标岗位与校招 JD
 */
export async function inferTargetJdFromResume(params: {
  rawResume: string;
  hintRole?: string;
}): Promise<{
  inferredRole: string;
  inferredJd: string;
  tokensUsed: number;
  latencyMs: number;
}> {
  const started = Date.now();
  const system = `你是资深互联网技术招聘顾问。请严格根据候选人简历中的真实技术栈、专业背景与项目方向，自动推演一份最贴合其自身方向的一线城市（沪杭深）应届生/实习目标岗位描述（JD）。
注意：不要强行把 Java/C++/Python 简历硬往前端或 AI 全栈上套，必须完全尊重简历本身的真实方向！
严格输出纯 JSON：{ "inferredRole": "岗位名称", "inferredJd": "包含岗位职责与任职要求的完整 JD 文本（用 \\n 换行）" }，字符串内部不要使用英文双引号 "。`;

  const prompt = `用户填写的目标岗位参考（如为空或与简历偏差大请以简历为准）：${params.hintRole || '未填写'}

【候选人简历】
${params.rawResume.slice(0, 2600)}`;

  try {
    const res = await callLlmJson({
      system,
      prompt,
      schema: InferredJdSchema,
      temperature: 0.2,
      maxTokens: 1200,
    });
    return {
      inferredRole: res.data.inferredRole,
      inferredJd: res.data.inferredJd,
      tokensUsed: res.tokensUsed,
      latencyMs: res.latencyMs,
    };
  } catch {
    // 离线关键词兜底：按简历中出现的主流语言/框架自动匹配岗位 JD，绝不硬套单一模板
    const text = params.rawResume;
    if (/(Spring\s*Boot|Java|MyBatis|JVM|SpringCloud)/i.test(text)) {
      return {
        inferredRole: 'Java 后端开发工程师（校招 / 实习）',
        inferredJd:
          '岗位职责：\n1. 参与核心后端业务服务设计与开发（Java / Spring Boot / MySQL / Redis）；\n2. 负责接口性能优化、数据库索引调优与异常容错保障；\n3. 编写单元测试并参与代码评审。\n任职要求：\n1. 计算机相关专业本科及以上，扎实的 Java 基础与数据结构算法能力；\n2. 熟悉常见 Web 后端安全、事务一致性与缓存机制，有独立完整项目经验。',
        tokensUsed: 0,
        latencyMs: Date.now() - started,
      };
    }
    if (/(C\+\+|Linux|嵌入式|RTOS|单片机|CUDA)/i.test(text)) {
      return {
        inferredRole: 'C++ / 系统开发工程师（校招 / 实习）',
        inferredJd:
          '岗位职责：\n1. 参与高性能服务或底层模块开发（C/C++ / Linux / 网络编程）；\n2. 定位内存泄漏、并发竞争与性能瓶颈，保障系统稳定性。\n任职要求：\n1. 计算机/软件工程相关专业，扎实的操作系统、计算机网络与 C++ 基础；\n2. 具备多线程编程、内存管理及调试排查经验。',
        tokensUsed: 0,
        latencyMs: Date.now() - started,
      };
    }
    if (/(Python|PyTorch|FastAPI|Django|机器学习|深度学习|数据分析)/i.test(text) && !/(React|Next\.js|Vue)/i.test(text)) {
      return {
        inferredRole: 'Python / AI 应用后端工程师（校招 / 实习）',
        inferredJd:
          '岗位职责：\n1. 基于 Python（FastAPI / Flask）开发数据处理与 AI 模型服务接口；\n2. 参与 RAG 检索、Agent 编排或模型效果定量评测与迭代优化。\n任职要求：\n1. 计算机相关专业，扎实的 Python 与数据结构基础；\n2. 有完整可复现的工程项目或评测实验经历，熟悉数据库与接口稳定性设计。',
        tokensUsed: 0,
        latencyMs: Date.now() - started,
      };
    }
    return {
      inferredRole: params.hintRole?.trim() || '前端 / 全栈开发工程师（校招 / 实习）',
      inferredJd:
        '岗位职责：\n1. 负责 Web 核心界面与前后端业务功能开发（TypeScript / React / Next.js 或 Vue）；\n2. 参与服务端接口设计、数据库建模与性能优化，保障交互流畅与数据安全；\n3. 配合自动化测试与真实用户反馈持续迭代产品体验。\n任职要求：\n1. 计算机相关专业本科及以上，扎实的 JS/TS 基础与常见算法能力；\n2. 有独立可运行的完整全栈或前端项目，能讲清架构设计、边界兜底与量化指标。',
      tokensUsed: 0,
      latencyMs: Date.now() - started,
    };
  }
}

export async function runOutlineAgent(params: {
  targetRole: string;
  targetJd: string;
  rawResume: string;
  repoInfo: RepoInspectionResult | null;
}): Promise<{
  diagnosis: OutlineDiagnosis;
  tokensUsed: number;
  latencyMs: number;
  trace: AgentTraceStep;
}> {
  const started = Date.now();
  const repoContextText = params.repoInfo
    ? [
        `仓库：${params.repoInfo.repoFullName}（分支：${params.repoInfo.defaultBranch}）`,
        `简介：${params.repoInfo.description}`,
        `部分文件目录：${params.repoInfo.treePaths.slice(0, 25).join(', ')}`,
        ...params.repoInfo.files.map(
          (f) => `\n--- 源码文件 ${f.path} ---\n${f.content.slice(0, 1400)}`
        ),
      ].join('\n')
    : '（未提供公开 GitHub 仓库，仅基于简历与岗位 JD 生成诊断与考纲）';

  const system = `你是「OfferPilot 出题官与简历诊断专家 Agent」，专注沪杭深互联网大厂与 AI 创业公司的前端/全栈/AI 应用开发校招面试。
请以极其客观、克制、让候选人信服的资深技术面试官标准完成诊断，并严格遵守以下 5 条可信度铁律：
1. 【严禁为了改而改】先客观识别简历里已经写得扎实、无需改动的内容放进 keepAsIs；如果某段已经写得很具体，绝不强行换词！
2. 【严禁乱改基本信息与教育背景】绝对不要把候选人的姓名、学校、专业、英语四级等个人信息划掉或替换成项目代码！如果发现手机号/邮箱/GitHub 是占位符或缺失，只放进 gaps 里提醒即可。
3. 【精准拆解可信评分】必须给出 4 维分项评分（jdMatch、engineeringDepth、quantification、interviewDefensibility），以及明确的 matchedKeywords（简历已命中的 JD 关键词）和 missingKeywords（JD 要求但简历欠缺或未体现的词），让总分有理有据。
4. 【每条改写必须有可验证依据与防翻车提醒】只挑选 2-3 条真正能明显提升初筛通过率的项目/技能短句（originalText 必须是简历中真实存在的 20-130 字短句，绝不把整段或个人信息塞进去）；每条写清 improvementTag、expectedScoreGain（如 +4 分）、rationale（具体补齐了什么 JD 要求或面试官痛点）以及 interviewTrap（写上这句话后，面试官一定会追问的 1 个具体问题，防止候选人改完被问懵！）。
5. 【严格纯 JSON】字符串内绝对不要出现英文半角双引号 "，一律改用「」。

可用手撕编程题 slug 备选：two-sum, valid-parentheses, merge-sorted-arrays, max-subarray, longest-unique-substring, flat-to-tree, deep-clone, debounce, lru-cache, promise-all, concurrency-pool, flatten-array, group-by, binary-search, retry-async。`;

  const prompt = `目标岗位：${params.targetRole}

【目标岗位 JD】
${params.targetJd.slice(0, 1800)}

【候选人简历】
${params.rawResume.slice(0, 3500)}

【MCP 读取到的 GitHub 源码上下文】
${repoContextText.slice(0, 4500)}

请严格输出如下 JSON 结构：
{
  "overallScore": 80,
  "scoreBreakdown": {
    "jdMatch": 85,
    "engineeringDepth": 82,
    "quantification": 68,
    "interviewDefensibility": 78
  },
  "matchedKeywords": ["Next.js", "TypeScript", "LangGraph", "MCP"],
  "missingKeywords": ["线上 Live Demo 链接", "真实并发/P95 延迟实测数据"],
  "keepAsIs": ["已经写得很扎实的某条具体亮点，说明为何建议保留不改"],
  "strengths": ["优势1", "优势2"],
  "gaps": ["短板1（如有占位符联系方式或缺少线上演示链接请明确指出）", "短板2"],
  "suggestions": [
    {
      "section": "核心项目经历 / 专业技能",
      "issue": "一句话指出具体可提升点",
      "severity": "high",
      "improvementTag": "补齐量化指标 / 对齐 JD 关键词 / 增强架构取舍",
      "expectedScoreGain": "+4 分",
      "originalText": "简历中真实存在的 20-130 字原句（严禁放姓名/学校）",
      "improvedText": "基于原句升级后的务实 STAR 版本（严禁凭空编造假数据，未测数字用 [待实测] 标注）",
      "rationale": "为什么改后更打动技术面试官",
      "interviewTrap": "改写后，面试官大概率顺着这句话追问：……"
    }
  ],
  "outline": [
    {
      "id": "q1",
      "category": "项目架构 / 源码深挖 / 前端原理 / 工程兜底 / 代码考核",
      "question": "具体面试追问题",
      "sourceBasis": "简历具体某段 或 GitHub源码路径",
      "followUpFocus": "面试官要重点追问的底层原理与边界点"
    }
  ],
  "recommendedProblemSlug": "flat-to-tree"
}`;

  try {
    const res = await callLlmJson({
      system,
      prompt,
      schema: OutlineDiagnosisSchema,
      temperature: 0.2,
      maxTokens: 4500,
    });
    return {
      diagnosis: res.data,
      tokensUsed: res.tokensUsed,
      latencyMs: res.latencyMs,
      trace: {
        node: 'outline_agent',
        roleLabel: '出题官 Agent',
        status: 'ok',
        durationMs: res.latencyMs,
        detail: `生成 ${res.data.suggestions.length} 条 STAR 改写与 ${res.data.outline.length} 题专属考纲（${res.provider}）`,
        timestamp: new Date().toISOString(),
      },
    };
  } catch (err) {
    // 优雅兜底：确保离线或密钥异常时仍能产出贴合用户输入的诊断与考纲
    const fallback = buildFallbackDiagnosis(params.rawResume, params.targetRole, params.repoInfo);
    return {
      diagnosis: fallback,
      tokensUsed: 0,
      latencyMs: Date.now() - started,
      trace: {
        node: 'outline_agent',
        roleLabel: '出题官 Agent',
        status: 'fallback',
        durationMs: Date.now() - started,
        detail: `模型暂不可用（${String(err).slice(0, 50)}），已启用本地诊断规则兜底`,
        timestamp: new Date().toISOString(),
      },
    };
  }
}

function buildFallbackDiagnosis(
  rawResume: string,
  targetRole: string,
  repoInfo: RepoInspectionResult | null
): OutlineDiagnosis {
  // 严格过滤掉个人信息、教育背景行，绝不误伤姓名/学校/联系方式
  const projectOnlyText = rawResume.includes('项目经历')
    ? rawResume.slice(rawResume.indexOf('项目经历'))
    : rawResume;
  const sentences = projectOnlyText
    .split(/[\n。；]+/)
    .map((l) => l.trim().replace(/^[-•*\d.、\s]+/, ''))
    .filter(
      (l) =>
        l.length >= 22 &&
        l.length <= 150 &&
        !/(姓名|手机|邮箱|意向城市|教育背景|主修课程|英语四级|CET-4)/.test(l)
    );

  const line1 =
    sentences[0] ||
    '使用 React 和 Node.js 开发了一个全栈 Web 项目，实现了用户登录与业务数据管理功能。';
  const line2 =
    sentences[1] ||
    '调用大模型 API 实现了对话问答与流式输出，支持基本交互功能。';

  const repoFile = repoInfo?.files[0]?.path || 'src/app/api/route.ts';

  return {
    overallScore: 74,
    scoreBreakdown: {
      jdMatch: 78,
      engineeringDepth: 76,
      quantification: 64,
      interviewDefensibility: 75,
    },
    matchedKeywords: ['TypeScript', 'React', 'Next.js', 'PostgreSQL', 'AI 应用'],
    missingKeywords: ['公网可访问 Live Demo 链接', '真实接口耗时/压测实测数字'],
    keepAsIs: [
      '基本信息、教育背景（河北师范大学软件工程）与英语四级（CET-4）表述清晰规范，建议保持原貌，仅补全真实联系方式即可。',
    ],
    strengths: [
      `技术栈与「${targetRole}」主流 React / TypeScript 全栈方向匹配`,
      '具备前后端联调、状态流转与大模型接口工程化意识',
    ],
    gaps: [
      '当前触发了本地兜底诊断（未命中实时 DeepSeek 返回），建议重试获取针对每句原文的深度评估',
      '简历缺少公网可点击体验的 Live Demo 链接与真实用户实测数据',
    ],
    suggestions: [
      {
        section: '核心项目经历',
        issue: '可进一步补充“为什么做该架构取舍”及可量化的实测性能指标',
        severity: 'high',
        improvementTag: '补齐量化与架构取舍',
        expectedScoreGain: '+5 分',
        originalText: line1,
        improvedText: `${line1}；并通过自动化测试与对比评测验证核心链路稳定性，实测端到端响应延迟控制在 [待实测 ms] 以内。`,
        rationale: '面试官初筛时最看重“可验证的量化结果 + 明确的工程取舍”，比单纯罗列做了什么更有说服力。',
        interviewTrap: '面试官一定会追问：这个延迟是怎么测出来的？遇到上游模型超时或限流你如何兜底？',
      },
      {
        section: '项目工程稳定性',
        issue: '可显式点出异常边界处理与可复现验证方式',
        severity: 'medium',
        improvementTag: '增强面试可讲清度',
        expectedScoreGain: '+3 分',
        originalText: line2,
        improvedText: `${line2}，配合结构化 Schema 校验与异常自动重试机制，并在核心边界用例下保持 100% 确定性通过。`,
        rationale: '突出“确定性护栏 + 容错设计”，区别于普通调用 API 的演示壳子。',
        interviewTrap: '面试官会追问：Schema 校验失败后你的降级重试最多跑几次，会不会引起死循环？',
      },
    ],
    outline: [
      {
        id: 'q1',
        category: '架构与选型',
        question: '请先用 2 分钟介绍你最有代表性的全栈项目：从用户在浏览器点击提交，到数据库落盘和界面刷新，完整请求链路经过了哪些层？',
        sourceBasis: '简历核心项目经历',
        followUpFocus: '前后端分层职责、鉴权校验位置、异常错误如何向前端兜底',
      },
      {
        id: 'q2',
        category: '源码深挖（MCP）',
        question: repoInfo
          ? `我通过 MCP 工具查看了你的仓库 ${repoInfo.repoFullName}（含 ${repoFile}）：你是如何组织项目模块与数据流边界的？如果某个核心接口超时或返回异常结构，代码里怎么容错？`
          : '在你的项目代码中，如果大模型接口返回了不合法的 JSON 或发生超时，你在代码层面是如何拦截并做降级重试的？',
        sourceBasis: repoInfo ? `GitHub 源码：${repoFile}` : '简历 AI 项目描述',
        followUpFocus: 'Zod 校验、超时中断、重试退避策略',
      },
      {
        id: 'q3',
        category: '流式交互与性能',
        question: '你项目里用到了 SSE 流式输出：SSE 和 WebSocket 有什么区别？当用户回答看到一半点“停止生成”时，前端和后端分别怎么联动终止上游扣费？',
        sourceBasis: '简历流式输出亮点',
        followUpFocus: 'AbortController、req.signal、React 频繁状态更新渲染优化',
      },
      {
        id: 'q4',
        category: '鉴权与数据库安全',
        question: '如果普通用户抓包修改了请求参数里的记录 ID，试图查看别人的历史数据，你的后端接口如何防止越权访问（IDOR）？',
        sourceBasis: '全栈安全必考点',
        followUpFocus: 'Session 签名、userId 强制绑定查询条件、SQL 注入防护',
      },
      {
        id: 'q5',
        category: '现场代码手撕',
        question: '接下来我们切到右侧代码考场：请你手写实现指定函数并通过全部隐藏边界用例，完成后我们再讨论时间与空间复杂度优化。',
        sourceBasis: '代码判题沙箱考核',
        followUpFocus: '边界条件、复杂度分析、代码可读性',
      },
    ],
    recommendedProblemSlug: 'flat-to-tree',
  };
}

// ==========================================
// 3. LangGraph 有向状态图定义：编排「主面试官 ⇄ 异步评分官 Critic → 路由决策」
// ==========================================

const InterviewGraphState = Annotation.Root({
  targetRole: Annotation<string>(),
  stage: Annotation<'project_deep_dive' | 'coding' | 'completed'>(),
  roundCount: Annotation<number>(),
  maxRounds: Annotation<number>(),
  outlineSummary: Annotation<string>(),
  repoSummary: Annotation<string>(),
  resumeSnapshot: Annotation<string>(),
  history: Annotation<ChatMessage[]>(),
  latestUserMessage: Annotation<string>(),
  codeContext: Annotation<string>(),
  criticEval: Annotation<CriticEval | null>(),
  nextStage: Annotation<'project_deep_dive' | 'coding' | 'completed'>(),
  interviewerPromptSystem: Annotation<string>(),
  tokensUsed: Annotation<number>(),
  traces: Annotation<AgentTraceStep[]>({
    reducer: (prev, next) => [...prev, ...next],
    default: () => [],
  }),
});

/**
 * 节点 A：独立后台评分官（Critic Agent）—— 不参与闲聊，客观评估上一轮候选人作答并给出路由建议
 */
async function criticNode(
  state: typeof InterviewGraphState.State
): Promise<Partial<typeof InterviewGraphState.State>> {
  const started = Date.now();
  const lastAssistantMsg =
    [...state.history].reverse().find((m) => m.role === 'assistant')?.content || '开场自我介绍与项目概述';

  const system = `你是「OfferPilot 后台独立评分官 Critic Agent」。你不参与与候选人的闲聊，只负责依据计算机校招面试标准，客观评估候选人刚才的回答。
请输出严格 JSON：
{
  "scores": { "depth": 0-100, "principle": 0-100, "edgeCase": 0-100, "clarity": 0-100 },
  "summary": "一句简洁客观的评语（30字以内）",
  "weakPoints": ["暴露出的薄弱点1"],
  "routingAdvice": "continue | switch_to_coding | finish"
}
打分务必拉开差距：回答空洞/敷衍给 45-62；答出核心流程给 65-78；讲清底层原理与边界兜底给 80-92。`;

  const prompt = `目标岗位：${state.targetRole}
当前阶段：${state.stage}（第 ${state.roundCount + 1} / ${state.maxRounds} 轮）
面试官上一题：${lastAssistantMsg.slice(0, 600)}
候选人本次作答：${state.latestUserMessage.slice(0, 1500)}
${state.codeContext ? `代码沙箱实测结果：\n${state.codeContext}` : ''}`;

  try {
    const res = await callLlmJson({
      system,
      prompt,
      schema: CriticEvalSchema,
      temperature: 0.15,
      maxTokens: 500,
    });
    return {
      criticEval: res.data,
      tokensUsed: state.tokensUsed + res.tokensUsed,
      traces: [
        {
          node: 'critic_agent',
          roleLabel: '后台评分官 Critic',
          status: 'ok',
          durationMs: res.latencyMs,
          detail: `4维评分: 深度${res.data.scores.depth}/原理${res.data.scores.principle}/边界${res.data.scores.edgeCase}/表达${res.data.scores.clarity} · 建议:${res.data.routingAdvice}`,
          timestamp: new Date().toISOString(),
        },
      ],
    };
  } catch (err) {
    // 启发式兜底打分
    const len = state.latestUserMessage.trim().length;
    const base = Math.min(86, Math.max(52, 52 + Math.floor(len / 12)));
    const hasEdge = /(边界|超时|异常|限流|复杂度|报错|兜底|越权|并发|锁)/.test(
      state.latestUserMessage
    );
    const fallback: CriticEval = {
      scores: {
        depth: base,
        principle: Math.min(90, base + (hasEdge ? 6 : -3)),
        edgeCase: hasEdge ? Math.min(92, base + 10) : Math.max(45, base - 8),
        clarity: Math.min(88, base + 2),
      },
      summary: hasEdge ? '有工程边界意识，可继续深入追问实现细节' : '回答偏概括，需补充底层原理与异常边界处理',
      weakPoints: hasEdge ? [] : ['缺少对异常边界或时间/空间复杂度的定量分析'],
      routingAdvice: state.roundCount + 1 >= state.maxRounds ? 'switch_to_coding' : 'continue',
    };
    return {
      criticEval: fallback,
      traces: [
        {
          node: 'critic_agent',
          roleLabel: '后台评分官 Critic',
          status: 'fallback',
          durationMs: Date.now() - started,
          detail: `降级评分（${String(err).slice(0, 40)}）：均分 ${Math.round(
            (fallback.scores.depth + fallback.scores.principle + fallback.scores.edgeCase + fallback.scores.clarity) / 4
          )}`,
          timestamp: new Date().toISOString(),
        },
      ],
    };
  }
}

/**
 * 节点 B：状态图条件路由节点（严格执行最大轮次保护，防止多智能体死循环）
 */
async function stageRouterNode(
  state: typeof InterviewGraphState.State
): Promise<Partial<typeof InterviewGraphState.State>> {
  const started = Date.now();
  const nextRound = state.roundCount + 1;
  let nextStage = state.stage;

  if (state.stage === 'project_deep_dive') {
    if (
      nextRound >= state.maxRounds ||
      (nextRound >= 3 && state.criticEval?.routingAdvice === 'switch_to_coding')
    ) {
      nextStage = 'coding';
    }
  }

  const criticHint = state.criticEval
    ? `后台评分官刚给出评语：「${state.criticEval.summary}」，薄弱点：${state.criticEval.weakPoints.join('、') || '无明显硬伤'}。`
    : '';

  const stageInstruction =
    nextStage === 'coding'
      ? `【当前已切入代码手撕考核阶段】
- 如果下方提供了代码沙箱的真实测试结果：请精准引用未通过/超时的具体用例与报错信息，追问候选人如何修复边界条件以及如何优化时间/空间复杂度；如果全部通过，追问更优复杂度或工程扩展场景。
- 如果候选人还没提交代码：请先简短点评他上一轮回答，然后明确引导他在右侧 Monaco 代码编辑器完成当前手撕题并点击“在沙箱中运行隐藏测试”。`
      : `【当前处于项目深挖与原理追问阶段（第 ${nextRound}/${state.maxRounds} 轮）】
- 每次只提 1 个聚焦、犀利、具体的技术追问题（不要一次抛 4 个问题吓住候选人）；
- 如果候选人答得浅或背套话，礼貌但直接地顺着源码/原理往深挖一层；如果答卡壳了，给一个小提示再引导；
- 全程保持专业、真实互联网一线技术面试官口吻，回复精炼在 140-260 字内。`;

  const interviewerPromptSystem = `你是「OfferPilot 主面试官 Agent」，正在面试一位应聘「${state.targetRole}」的计算机应届生。
${stageInstruction}

${criticHint}

【本场专属考纲】
${state.outlineSummary}

【候选人 GitHub 源码摘要】
${state.repoSummary || '（无仓库信息，聚焦简历项目）'}

${state.codeContext ? `【最新浏览器代码沙箱真实执行结果】\n${state.codeContext}` : ''}`;

  return {
    nextStage,
    interviewerPromptSystem,
    traces: [
      {
        node: 'stage_router',
        roleLabel: 'LangGraph 路由节点',
        status: 'ok',
        durationMs: Date.now() - started,
        detail: `第 ${nextRound}/${state.maxRounds} 轮路由判定：${state.stage} -> ${nextStage}`,
        timestamp: new Date().toISOString(),
      },
    ],
  };
}

// 构建并编译真实的 LangGraph StateGraph
const turnPreparationGraph = new StateGraph(InterviewGraphState)
  .addNode('critic_agent', criticNode)
  .addNode('stage_router', stageRouterNode)
  .addEdge(START, 'critic_agent')
  .addEdge('critic_agent', 'stage_router')
  .addEdge('stage_router', END)
  .compile();

/**
 * 执行一轮 LangGraph 前置状态流转（Critic 评分 + 阶段路由），并交由主面试官 SSE 流式输出
 */
export async function prepareInterviewTurnWithLangGraph(input: {
  targetRole: string;
  stage: 'project_deep_dive' | 'coding' | 'completed';
  roundCount: number;
  maxRounds: number;
  outlineSummary: string;
  repoSummary: string;
  resumeSnapshot: string;
  history: ChatMessage[];
  latestUserMessage: string;
  codeContext?: string;
}) {
  const result = await turnPreparationGraph.invoke({
    targetRole: input.targetRole,
    stage: input.stage,
    roundCount: input.roundCount,
    maxRounds: input.maxRounds,
    outlineSummary: input.outlineSummary,
    repoSummary: input.repoSummary,
    resumeSnapshot: input.resumeSnapshot,
    history: input.history,
    latestUserMessage: input.latestUserMessage,
    codeContext: input.codeContext || '',
    criticEval: null,
    nextStage: input.stage,
    interviewerPromptSystem: '',
    tokensUsed: 0,
    traces: [],
  });

  return result;
}

/**
 * 角色二：主面试官流式回复（支持前端 AbortController 实时中断）
 */
export async function streamInterviewerReply(options: {
  system: string;
  messages: ChatMessage[];
  signal?: AbortSignal;
  onToken: (token: string) => void;
}): Promise<{
  text: string;
  tokensUsed: number;
  latencyMs: number;
  trace: AgentTraceStep;
}> {
  const started = Date.now();
  try {
    const res = await streamLlmText({
      system: options.system,
      messages: options.messages,
      temperature: 0.55,
      maxTokens: 700,
      signal: options.signal,
      onToken: options.onToken,
    });
    return {
      text: res.text,
      tokensUsed: res.tokensUsed,
      latencyMs: res.latencyMs,
      trace: {
        node: 'interviewer_agent',
        roleLabel: '主面试官 Agent',
        status: 'ok',
        durationMs: res.latencyMs,
        detail: `SSE 流式输出完成（${res.text.length} 字，${res.provider}）`,
        timestamp: new Date().toISOString(),
      },
    };
  } catch (err) {
    if (options.signal?.aborted) {
      throw err;
    }
    const fallbackText =
      '收到你的思路了。不过这里我想顺着工程落地再深挖一步：如果线上并发突然翻倍，或者上游大模型接口返回了超时/畸形 JSON，你的代码里具体在哪一层拦截？用户的界面和扣费怎么兜底？（提示：你也可以直接点击右侧代码考场，写完手撕函数运行隐藏测试让我来看结果。）';
    for (const ch of fallbackText) {
      options.onToken(ch);
    }
    return {
      text: fallbackText,
      tokensUsed: 0,
      latencyMs: Date.now() - started,
      trace: {
        node: 'interviewer_agent',
        roleLabel: '主面试官 Agent',
        status: 'fallback',
        durationMs: Date.now() - started,
        detail: `流式降级输出（${String(err).slice(0, 50)}）`,
        timestamp: new Date().toISOString(),
      },
    };
  }
}

// ==========================================
// 4. 角色四：复盘教练 Agent（面后全维度总结与逐题改进建议）
// ==========================================

export async function runCoachAgent(params: {
  targetRole: string;
  messages: ChatMessage[];
  radarHistory: Array<{ round: number; scores: RadarScore; summary: string }>;
  submissions: Array<{
    problemSlug: string;
    status: string;
    passedCount: number;
    totalCount: number;
    durationMs: number;
  }>;
}): Promise<{
  report: DebriefReport;
  tokensUsed: number;
  latencyMs: number;
  trace: AgentTraceStep;
}> {
  const started = Date.now();
  const transcript = params.messages
    .slice(-16)
    .map((m) => `${m.role === 'user' ? '候选人' : '面试官'}：${m.content}`)
    .join('\n\n');

  const subText =
    params.submissions.length > 0
      ? params.submissions
          .map(
            (s) =>
              `- 题目 ${s.problemSlug}：状态 ${s.status}，通过 ${s.passedCount}/${s.totalCount}，耗时 ${s.durationMs}ms`
          )
          .join('\n')
      : '（本场尚未提交代码沙箱测试）';

  const system = `你是「OfferPilot 复盘教练 Agent」。请基于整场模拟面试记录、后台评分官历次打分及代码沙箱判题结果，输出一份极其具体、能直接指导应届生提分的复盘 JSON：
{
  "overallScore": 75,
  "verdict": "一句话综合录用评估结论（如：基本达到初级全栈门槛，需补强算法边界与并发原理）",
  "strengths": ["亮点1", "亮点2"],
  "weaknesses": ["薄弱项1", "薄弱项2"],
  "questionReviews": [
    {
      "topic": "考察主题",
      "candidatePerformance": "候选人实际表现与问题",
      "idealAnswer": "面试官真正想听到的高分结构化答法"
    }
  ],
  "studyPlan7Days": ["Day1-2 具体补强动作", "Day3-4 具体动作", "Day5-7 具体动作"]
}`;

  const prompt = `目标岗位：${params.targetRole}
【历次雷达评分】
${JSON.stringify(params.radarHistory)}

【代码沙箱实测提交记录】
${subText}

【完整对话记录】
${transcript.slice(0, 5000)}`;

  try {
    const res = await callLlmJson({
      system,
      prompt,
      schema: DebriefReportSchema,
      temperature: 0.25,
      maxTokens: 2000,
    });
    return {
      report: res.data,
      tokensUsed: res.tokensUsed,
      latencyMs: res.latencyMs,
      trace: {
        node: 'coach_agent',
        roleLabel: '复盘教练 Agent',
        status: 'ok',
        durationMs: res.latencyMs,
        detail: `复盘报告生成完毕，综合评分 ${res.data.overallScore}（${res.provider}）`,
        timestamp: new Date().toISOString(),
      },
    };
  } catch (err) {
    const avg =
      params.radarHistory.length > 0
        ? Math.round(
            params.radarHistory.reduce(
              (acc, r) =>
                acc +
                (r.scores.depth + r.scores.principle + r.scores.edgeCase + r.scores.clarity) / 4,
              0
            ) / params.radarHistory.length
          )
        : 70;

    const fallback: DebriefReport = {
      overallScore: avg,
      verdict: `当前综合得分 ${avg} 分：具备基础全栈表达能力，建议重点强化代码边界自测与底层原理追问应对。`,
      strengths: ['能够按流程完成项目陈述与技术互动', '已体验真实沙箱判题与多维评分反馈'],
      weaknesses: ['对异常兜底、时间复杂度优化与系统安全细节还可进一步量化拆解'],
      questionReviews: [
        {
          topic: '项目架构与容错追问',
          candidatePerformance: '说明了基本功能链路，但对异常超时与数据校验细节提及较少',
          idealAnswer:
            '按“前端交互与中止 → 后端鉴权与限流 → 模型 Zod 强校验与重试 → 数据库事务落盘”四段结构化作答，并举出 1 个真实踩坑排查案例。',
        },
      ],
      studyPlan7Days: [
        'Day 1-2：复盘本场暴露出的薄弱知识点，关掉 AI 自己手画系统三层数据流图',
        'Day 3-5：在 OfferPilot 代码考场独立刷通 6 道高频 JS/TS 手撕题并做到全隐藏用例通过',
        'Day 6-7：采纳简历高优先级改写建议，再开一场全真模拟面验证提分效果',
      ],
    };

    return {
      report: fallback,
      tokensUsed: 0,
      latencyMs: Date.now() - started,
      trace: {
        node: 'coach_agent',
        roleLabel: '复盘教练 Agent',
        status: 'fallback',
        durationMs: Date.now() - started,
        detail: `本地复盘模板兜底（${String(err).slice(0, 40)}）`,
        timestamp: new Date().toISOString(),
      },
    };
  }
}

export async function runQuickBlindJudgeBaseline(code: string, problemTitle: string) {
  const res = await callLlmText({
    system: '请仅凭肉眼判断下面这段代码是否正确解决了题目，只回复 PASS 或 FAIL 及一句理由。',
    messages: [{ role: 'user', content: `题目：${problemTitle}\n代码：\n${code}` }],
    temperature: 0,
    maxTokens: 120,
  });
  return res;
}
