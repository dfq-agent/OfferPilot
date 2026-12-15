import { Annotation, END, START, StateGraph } from '@langchain/langgraph';
import { z } from 'zod';
import { callLlmJson, callLlmText, streamLlmText, type ChatMessage } from '@/lib/llm';
import type { RepoInspectionResult } from '@/lib/mcp/github-mcp';
import {
  CODING_UNLOCK_MIN_ROUND,
  CODING_UNLOCK_MIN_SCORE,
  computeRadarAverage,
  evaluateCodingGate,
  type AgentHandoffMessage,
  type AgentTraceStep,
  type AvatarEmotion,
  type CodingGateStatus,
  type DebriefReport,
  type RadarScore,
  type RouteBranch,
} from '@/lib/agents/interview-shared';

export {
  CODING_UNLOCK_MIN_ROUND,
  CODING_UNLOCK_MIN_SCORE,
  computeRadarAverage,
  evaluateCodingGate,
  type AgentHandoffMessage,
  type AgentTraceStep,
  type AvatarEmotion,
  type CodingGateStatus,
  type DebriefReport,
  type RadarScore,
  type RouteBranch,
};

// ==========================================
// 1. Zod 强类型契约（确保所有智能体输出绝不破坏前端与数据库）
// ==========================================

export const ResumeSuggestionSchema = z.object({
  section: z.string().min(1),
  issue: z.string().min(1),
  severity: z.enum(['high', 'medium', 'low']).default('medium'),
  improvementTag: z.string().default('STAR 工程深化'),
  expectedScoreGain: z.string().default('+3 分'),
  beforeImpression: z.string().default(''),
  afterImpression: z.string().default(''),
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

const ClampedScore = z
  .number()
  .transform((n) => Math.max(0, Math.min(100, Math.round(n))));

export const ScoreBreakdownSchema = z.object({
  jdMatch: ClampedScore.default(75),
  engineeringDepth: ClampedScore.default(75),
  quantification: ClampedScore.default(65),
  interviewDefensibility: ClampedScore.default(75),
});

export const OutlineDiagnosisSchema = z.object({
  detectedTrack: z.string().default('软件工程通用'),
  overallScore: ClampedScore,
  scoreBreakdown: ScoreBreakdownSchema.default({
    jdMatch: 75,
    engineeringDepth: 75,
    quantification: 65,
    interviewDefensibility: 75,
  }),
  matchedKeywords: z.array(z.string()).default([]).transform((a) => a.slice(0, 12)),
  missingKeywords: z.array(z.string()).default([]).transform((a) => a.slice(0, 10)),
  keepAsIs: z.array(z.string()).default([]).transform((a) => a.slice(0, 6)),
  repoFactCheck: z.array(z.string()).default([]).transform((a) => a.slice(0, 6)),
  strengths: z.array(z.string()).min(1).transform((a) => a.slice(0, 6)),
  gaps: z.array(z.string()).min(1).transform((a) => a.slice(0, 6)),
  suggestions: z.array(ResumeSuggestionSchema).min(1).transform((a) => a.slice(0, 5)),
  outline: z.array(OutlineQuestionSchema).min(3).transform((a) => a.slice(0, 6)),
  recommendedProblemSlug: z.string().default('two-sum'),
});

export type OutlineDiagnosis = z.infer<typeof OutlineDiagnosisSchema>;

export const RadarScoreSchema = z.object({
  depth: z.number().min(0).max(100), // 技术深度
  principle: z.number().min(0).max(100), // 原理理解
  edgeCase: z.number().min(0).max(100), // 边界意识
  clarity: z.number().min(0).max(100), // 表达清晰度
});

export const CriticEvalSchema = z.object({
  scores: RadarScoreSchema,
  summary: z.string(),
  weakPoints: z.array(z.string()).default([]).transform((a) => a.slice(0, 4)),
  nextDirective: z
    .string()
    .default('顺着候选人回答中的薄弱点深挖底层实现原理与极端边界兜底'),
  evidenceReference: z.string().default(''),
  avatarEmotion: z.enum(['neutral', 'approving', 'probing', 'strict']).default('probing'),
  routingAdvice: z
    .enum(['continue', 'switch_to_coding', 'finish', 'deep_dive_probe', 'remedial_probe'])
    .default('continue'),
});

export type CriticEval = z.infer<typeof CriticEvalSchema>;

export const DebriefReportSchema = z.object({
  overallScore: ClampedScore,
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
  resumePatchTips: z.array(z.string()).default([]),
  studyPlan7Days: z.array(z.string()),
});

const PURE_CS_ALGO_SLUGS = new Set([
  'two-sum',
  'valid-parentheses',
  'merge-sorted-arrays',
  'max-subarray',
  'longest-unique-substring',
  'lru-cache',
  'binary-search',
]);

function isJsOrFrontendTrack(roleOrTrack: string): boolean {
  return /(前端|全栈|JavaScript|TypeScript|React|Vue|Next\.js|Node\.js|Web\s*开发)/i.test(
    roleOrTrack
  );
}

function detectTrackHeuristic(text: string): {
  track: string;
  role: string;
  jd: string;
  defaultSlug: string;
} {
  if (/(测试开发|SDET|Pytest|Playwright|Selenium|JMeter|黑盒|白盒|用例设计)/i.test(text)) {
    return {
      track: '测试开发 (SDET)',
      role: '测试开发工程师（校招 / 实习）',
      jd:
        '岗位职责：\n1. 负责核心 Web 与后端系统的测试方案设计、接口自动化与 UI 自动化测试框架建设；\n2. 开展高并发性能压测、稳定性与安全边界测试（越权、限流、异常注入），推动缺陷定位与闭环；\n3. 将自动化回归接入 CI/CD 流水线，建设质量指标看板。\n任职要求：\n1. 计算机相关专业本科及以上，熟练掌握至少一门语言（Python / Java / JS）；\n2. 熟悉 HTTP 协议、抓包分析、SQL 数据校验及 Pytest / Playwright / JMeter 等工具，具备严谨的边界思维。',
      defaultSlug: 'valid-parentheses',
    };
  }
  if (/(Spring\s*Boot|MyBatis|JVM|SpringCloud|Java\s*SE|Java\s*后端)/i.test(text)) {
    return {
      track: 'Java 后端开发',
      role: 'Java 后端开发工程师（校招 / 实习）',
      jd:
        '岗位职责：\n1. 参与高可用后端核心服务的设计与研发（Java / Spring Boot / MySQL / Redis）；\n2. 负责高并发场景下的数据一致性保障、SQL 慢查询优化、缓存治理与消息队列异步解耦；\n3. 编写高质量单元测试，参与线上故障排查与性能压测调优。\n任职要求：\n1. 计算机相关专业本科及以上，扎实的 Java 基础（集合框架、JUC 并发编程、JVM 内存与 GC）；\n2. 深入理解 MySQL 索引与事务隔离级别、Redis 缓存穿透/击穿/雪崩防护方案及常见分布式锁实现；\n3. 具备扎实的数据结构算法功底与完整独立项目实战经历。',
      defaultSlug: 'lru-cache',
    };
  }
  if (/(C\+\+|epoll|Linux|嵌入式|RTOS|单片机|CUDA|Valgrind|GDB)/i.test(text)) {
    return {
      track: 'C++ / 系统与基础架构',
      role: 'C++ 后台 / 系统开发工程师（校招 / 实习）',
      jd:
        '岗位职责：\n1. 负责高性能后台服务、网络通信框架或底层存储引擎模块的设计与 C++ 实现；\n2. 定位并优化高并发场景下的内存泄漏、锁竞争、CPU 热点与网络 I/O 延迟问题。\n任职要求：\n1. 计算机相关专业本科及以上，扎实的 C++11/17 基础（内存模型、RAII、智能指针、移动语义、STL 源码）；\n2. 熟悉 Linux 多线程编程、I/O 多路复用（epoll ET/LT）、TCP/IP 协议栈与操作系统原理；\n3. 熟悉 GDB、Valgrind / AddressSanitizer 或 perf 等常见性能与内存诊断工具。',
      defaultSlug: 'lru-cache',
    };
  }
  if (/(Golang|Go\s*语言|Gin|gRPC|Goroutine|Go\s*后端)/i.test(text)) {
    return {
      track: 'Go 后端与云原生',
      role: 'Go 后端开发工程师（校招 / 实习）',
      jd:
        '岗位职责：\n1. 负责高并发微服务与云原生后端组件的设计与开发（Go / Gin / gRPC / MySQL / Redis）；\n2. 负责服务稳定性治理、超时熔断、并发安全优化与可观测性监控建设。\n任职要求：\n1. 计算机相关专业本科及以上，熟悉 Go 语言并发模型（GMP 调度、Channel、Context、内存逃逸）；\n2. 熟悉数据库索引事务、缓存架构及 Docker/Kubernetes 基础，具备扎实算法基础。',
      defaultSlug: 'lru-cache',
    };
  }
  if (
    /(PyTorch|TensorFlow|Scikit-learn|Pandas|机器学习|深度学习|NLP|CV|推荐系统|算法工程|FastAPI|数据科学)/i.test(
      text
    ) &&
    !/(React|Next\.js|Vue)/i.test(text)
  ) {
    return {
      track: 'Python 算法与数据工程',
      role: 'Python AI 应用 / 算法工程实习生',
      jd:
        '岗位职责：\n1. 基于 Python 构建数据处理管线、机器学习/深度学习模型训练或 RAG/Agent 推理服务；\n2. 设计严谨的离线评测集与消融实验，针对召回率、准确率、Bad Case 与推理延迟（P95/TTFT）持续迭代；\n3. 参与模型服务化部署（FastAPI）、异常兜底与线上效果监控。\n任职要求：\n1. 计算机/数据科学/数学相关专业本科及以上，扎实的 Python 编程与数据结构算法能力；\n2. 具备科学实验思维（防数据泄露、基线对比、定量归因），有完整可复现项目或竞赛经历。',
      defaultSlug: 'longest-unique-substring',
    };
  }
  if (/(LangGraph|LLM|大模型|RAG|MCP|Agent|AI\s*应用|AI\s*全栈)/i.test(text)) {
    return {
      track: 'AI 全栈与大模型应用',
      role: 'AI 全栈 / 前端开发工程师（校招 / 实习）',
      jd:
        '岗位职责：\n1. 负责 Web 核心产品与 AI 交互界面研发（TypeScript / React / Next.js），保障复杂状态交互与首屏性能；\n2. 参与 Node.js 服务端接口设计、数据库建模、鉴权安全（防越权/限流）与接口稳定性建设；\n3. 负责大模型工程落地（流式响应与中断控制、结构化输出校验、工具调用或 RAG 检索）及离线定量评测。\n任职要求：\n1. 计算机相关专业本科及以上，扎实的 JS/TS 基础、浏览器原理与常见算法数据结构能力；\n2. 有独立上线可体验的完整工程项目，能清晰讲清架构取舍、异常兜底机制与真实压测/评测数据。',
      defaultSlug: 'flat-to-tree',
    };
  }
  return {
    track: '前端 / 全栈开发',
    role: '前端 / 全栈开发工程师（校招 / 实习）',
    jd:
      '岗位职责：\n1. 负责核心 Web 前端界面与组件体系研发（TypeScript / React 或 Vue），保障多端兼容与交互性能；\n2. 参与前后端接口联调、状态管理、安全防护（XSS/CSRF/鉴权）与工程化构建优化；\n3. 编写自动化单元测试与 E2E 验证，持续提升页面稳定性与加载体验。\n任职要求：\n1. 计算机相关专业本科及以上，扎实的 HTML/CSS/JavaScript/TypeScript 基础与浏览器渲染原理；\n2. 熟悉至少一种主流前端框架与现代构建工具，有完整线上项目与性能优化实战经验。',
    defaultSlug: 'flat-to-tree',
  };
}

// ==========================================
// 2. 角色一：出题官 Agent（简历逐条诊断改写 + MCP 源码出考纲）
// ==========================================

export const InferredJdSchema = z.object({
  detectedTrack: z.string().default('软件工程通用'),
  inferredRole: z.string().min(2).transform((s) => s.slice(0, 80)),
  inferredJd: z.string().min(30).transform((s) => s.slice(0, 2200)),
});

/**
 * 当用户留空目标 JD 或上传简历时，根据简历真实技术栈自动识别赛道，并生成一份「真实一线市场招聘标准 JD」
 * （严禁照抄候选人自己简历里的冷门项目功能，确保能客观照出候选人与市场真实岗位的差距！）
 */
export async function inferTargetJdFromResume(params: {
  rawResume: string;
  hintRole?: string;
}): Promise<{
  detectedTrack: string;
  inferredRole: string;
  inferredJd: string;
  tokensUsed: number;
  latencyMs: number;
}> {
  const started = Date.now();
  const system = `你是资深互联网技术招聘专家，熟悉计算机全方向校招与实习市场（涵盖 Java 后端、C++ 系统/基础架构、Go 后端、Python 算法与数据、前端开发、AI 全栈与大模型应用、测试开发 SDET、嵌入式、移动客户端等）。

请严格遵守以下 3 条规则：
1. 【精准识别真实方向】完全尊重候选人简历中的真实技术栈与求职意向，绝不把 Java/C++/Python/测开简历硬套到前端或 AI 全栈上！
2. 【生成市场真实标准 JD，严禁照抄简历！】你要生成的是一线城市（上海/杭州/深圳）真实大厂/独角兽对该方向的「2026-2027 校招/实习标准招聘 JD」，用于客观体检候选人简历还缺什么市场硬指标。绝对不要把候选人简历里特有的某个项目名字或小众组件（例如某个具体项目名、特定课程作业功能）直接抄进 JD 里自欺欺人！
3. 【纯 JSON 输出】严格输出：
{
  "detectedTrack": "方向简称（如 Java 后端开发 / C++ 系统开发 / Python 算法与数据 / 测试开发 (SDET) / 前端开发 / AI 全栈与大模型应用）",
  "inferredRole": "具体目标岗位名称（含校招/实习）",
  "inferredJd": "包含岗位职责与任职要求的完整市场标准 JD（使用 \\n 换行）"
}
字符串内部严禁出现英文半角双引号 "，一律改用「」。`;

  const prompt = `用户填写的目标岗位参考（如为空或与简历技术栈明显不符，以简历真实方向为准）：${params.hintRole || '未填写'}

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
      detectedTrack: res.data.detectedTrack,
      inferredRole: res.data.inferredRole,
      inferredJd: res.data.inferredJd,
      tokensUsed: res.tokensUsed,
      latencyMs: res.latencyMs,
    };
  } catch {
    const h = detectTrackHeuristic(params.rawResume);
    return {
      detectedTrack: h.track,
      inferredRole: params.hintRole?.trim() || h.role,
      inferredJd: h.jd,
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
  const hasLiveRepo = Boolean(
    params.repoInfo &&
      params.repoInfo.source === 'github-mcp-live' &&
      params.repoInfo.files.length > 0
  );

  const repoContextText = hasLiveRepo && params.repoInfo
    ? [
        `【真实 MCP 读取到的仓库】：${params.repoInfo.repoFullName}（分支：${params.repoInfo.defaultBranch}，主要语言：${params.repoInfo.languages.join('/') || '自动识别'}）`,
        `简介：${params.repoInfo.description}`,
        `部分目录结构（共 ${params.repoInfo.treePaths.length} 个文件）：${params.repoInfo.treePaths.slice(0, 35).join(', ')}`,
        ...params.repoInfo.files.map(
          (f) => `\n--- 真实源码文件 ${f.path} ---\n${f.content.slice(0, 1500)}`
        ),
      ].join('\n')
    : '（未连接实时 GitHub 仓库源码，请仅基于候选人简历与目标岗位 JD 进行诊断，并将 repoFactCheck 置为空数组 []）';

  const system = `你是「OfferPilot 资深技术面试官与简历诊断专家 Agent」。
你会根据候选人的目标岗位与技术栈，自动切换为该细分方向的 10 年一线大厂资深技术负责人（Staff Engineer / Hiring Manager）：
- Java 后端方向：重点审视 JVM/JUC 并发、MySQL 索引与事务一致性、Redis 缓存穿透/击穿/雪崩、消息队列异步解耦、分布式锁与 QPS/RT 压测数据；
- C++ / 系统 / 嵌入式方向：重点审视 C++11/17 RAII 与内存安全、Linux epoll/多线程锁竞争、零拷贝/TCP 状态机、GDB/ASAN/Valgrind/perf 性能定位证据；
- Go 后端方向：重点审视 GMP 并发与 Context 超时控制、Channel/锁竞争、gRPC/微服务治理、pprof 性能分析；
- Python 算法 / 数据 / AI 工程方向：重点审视数据集切分防泄露、离线评测基线与消融对比（Recall/F1/P95/TTFT）、Bad Case 归因与 FastAPI 推理吞吐优化；
- 测试开发 (SDET) 方向：重点审视测试分层策略、边界与越权/并发用例设计、Pytest/Playwright/JMeter 自动化框架与 CI/CD 缺陷闭环率；
- 前端 / AI 全栈方向：重点审视复杂状态与首屏渲染性能、TypeScript 契约、后端鉴权防越权（IDOR）、流式交互中止、大模型容错兜底与真实定量评测。

请以极其客观、坦诚、让计算机求职者真正信服的标准完成诊断，严格遵守以下 7 条铁律：
1. 【严禁为了改而改】先客观识别简历里已经写得具体、扎实、有竞争力的内容放入 keepAsIs，说明为什么建议原样保留！
2. 【严禁改动基本信息与教育背景】绝不允许把姓名、学校、专业、学历、英语四六级（CET-4/6）放入 suggestions 或划掉替换！如果发现手机号/邮箱/GitHub 仍为占位符或缺失，只放进 gaps 里明确提醒即可。
3. 【精准对照原句，确保可一键合并】每条 suggestion 的 originalText 必须是从候选人简历中**逐字摘录**的 20-130 字项目经历或专业技能原句（不要自己拼凑改写 originalText，以便前端红绿 Diff 与一键合并精准定位）。只选 2-4 条真正能显著拉高面试邀约率的关键改写！
4. 【让求职者一眼看懂为什么改后更强】每条 suggestion 必须给出：
   - beforeImpression：招聘官/技术一面官 10 秒扫到原句时的真实心理反应（一针见血、说人话）；
   - afterImpression：看到改写版后的真实心理变化（为什么更愿意发面试邀约）；
   - rationale：具体对齐了目标 JD 的哪项能力或解决了什么初筛扣分点；
   - interviewTrap：写上这句话后，面试官大概率顺着它深挖的 1 个具体追问，防止候选人改完被问倒！
5. 【拒绝机械堆砌占位符】严禁凭空编造假数据，但也严禁在一句话里塞 2-3 个 [待实测] 把句子改得像填空题！每条 improvedText **最多只允许出现 1 个简短占位符**（例如 [待实测：如 280ms]），优先通过补齐「具体技术机制、架构取舍、异常兜底与代码已有事实」来提升硬核度！
6. 【MCP 源码交叉核验】如果上方提供了【真实 MCP 读取到的仓库】源码文件，必须输出 2-4 条具体的 repoFactCheck（核实简历写的某项技术是否真在仓库代码里有对应实现，并主动帮候选人从源码里挖掘出他做过但忘写进简历的加分工程亮点，必须指明具体文件路径）；若未提供真实源码，repoFactCheck 必须为空数组 []。
7. 【赛道匹配的手撕题】
   - 若为 Java / C++ / Go / Python / 测试开发 / 嵌入式 / 数据等非前端方向，recommendedProblemSlug **必须**从以下通用计算机算法题中选择：two-sum, valid-parentheses, merge-sorted-arrays, max-subarray, longest-unique-substring, lru-cache, binary-search；
   - 若为前端 / JS / TS / AI 全栈方向，可从全部 15 题中选择（含 flat-to-tree, deep-clone, debounce, promise-all, concurrency-pool, flatten-array, group-by, retry-async）。
8. 【严格纯 JSON】字符串内绝对不要出现英文半角双引号 "，一律改用「」。`;

  const prompt = `目标岗位：${params.targetRole}

【目标岗位 JD（市场招聘标准）】
${params.targetJd.slice(0, 1800)}

【候选人简历】
${params.rawResume.slice(0, 3600)}

【MCP 读取到的 GitHub 源码上下文】
${repoContextText.slice(0, 5200)}

请严格输出如下 JSON 结构：
{
  "detectedTrack": "识别出的计算机细分方向（如 Java 后端开发 / C++ 系统开发 / AI 全栈与大模型应用）",
  "overallScore": 78,
  "scoreBreakdown": {
    "jdMatch": 82,
    "engineeringDepth": 79,
    "quantification": 65,
    "interviewDefensibility": 76
  },
  "matchedKeywords": ["简历中真实命中 JD 的核心技术词1", "关键词2"],
  "missingKeywords": ["JD 要求但简历欠缺或深度不足的词1", "词2"],
  "keepAsIs": ["简历中已经写得扎实、建议原样保留的具体亮点及理由"],
  "repoFactCheck": [
    "✓ 源码已证实（路径）：说明简历亮点在真实代码中的落点",
    "💡 源码宝藏可补充（路径）：代码里已实现但简历未重点写出的加分项"
  ],
  "strengths": ["针对该方向最打动招聘官的核心优势1", "核心优势2"],
  "gaps": ["真实失分短板1（如有占位符联系方式或缺少线上演示/压测数据请明确指出）", "短板2"],
  "suggestions": [
    {
      "section": "核心项目经历 / 专业技能",
      "issue": "一句话指出具体可提升点",
      "severity": "high",
      "improvementTag": "补齐架构取舍 / 对齐 JD 核心词 / 突出性能与稳定性",
      "expectedScoreGain": "+5 分",
      "beforeImpression": "面试官扫到原句的真实反应：例如「像常见教程复刻，看不出你解决了什么并发或边界难题」",
      "afterImpression": "看到改写版后的真实反应：例如「明确交代了异常兜底与验证手段，像真正踩过工程坑的人，值得约一面」",
      "originalText": "从简历中逐字摘录的 20-130 字原句（严禁放姓名/学校/四六级）",
      "improvedText": "基于原句升级的务实 STAR 版本（绝不造假，每句最多 1 个简短待填占位符）",
      "rationale": "结合该方向真实初筛标准，解释为什么改后更能过简历关",
      "interviewTrap": "改写后，面试官大概率顺着这句话追问：……"
    }
  ],
  "outline": [
    {
      "id": "q1",
      "category": "结合方向的考察模块（如 项目架构 / 源码深挖 / 并发与底层原理 / 性能与边界兜底 / 算法与代码考核）",
      "question": "贴合该方向与简历/源码的具体面试追问题",
      "sourceBasis": "简历具体某段 或 GitHub真实源码文件路径",
      "followUpFocus": "面试官要重点追问的底层原理与边界点"
    }
  ],
  "recommendedProblemSlug": "lru-cache"
}`;

  try {
    const res = await callLlmJson({
      system,
      prompt,
      schema: OutlineDiagnosisSchema,
      temperature: 0.2,
      maxTokens: 4800,
    });

    const diagnosis = { ...res.data };
    // 若未实际连上 GitHub 源码，强制清空 repoFactCheck 防止模型臆造文件核查
    if (!hasLiveRepo) {
      diagnosis.repoFactCheck = [];
    }
    // 对非 JS/前端方向做确定性护栏：绝不推荐 JS 专属题（如 debounce / promise-all）
    const trackCombined = `${diagnosis.detectedTrack} ${params.targetRole}`;
    if (
      !isJsOrFrontendTrack(trackCombined) &&
      !PURE_CS_ALGO_SLUGS.has(diagnosis.recommendedProblemSlug)
    ) {
      diagnosis.recommendedProblemSlug = 'lru-cache';
    }

    return {
      diagnosis,
      tokensUsed: res.tokensUsed,
      latencyMs: res.latencyMs,
      trace: {
        node: 'outline_agent',
        roleLabel: '出题官 Agent',
        status: 'ok',
        durationMs: res.latencyMs,
        detail: `[${diagnosis.detectedTrack}] 生成 ${diagnosis.suggestions.length} 条 STAR 改写与 ${diagnosis.outline.length} 题专属考纲（${res.provider}）`,
        timestamp: new Date().toISOString(),
      },
    };
  } catch (err) {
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
        detail: `模型暂不可用（${String(err).slice(0, 50)}），已启用本地多方向规则兜底`,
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
  const h = detectTrackHeuristic(`${targetRole}\n${rawResume}`);
  const projectOnlyText = rawResume.includes('项目经历')
    ? rawResume.slice(rawResume.indexOf('项目经历'))
    : rawResume;
  const sentences = projectOnlyText
    .split(/[\n。；]+/)
    .map((l) => l.trim().replace(/^[-•*\d.、\s]+/, ''))
    .filter(
      (l) =>
        l.length >= 20 &&
        l.length <= 150 &&
        !/(姓名|手机|邮箱|意向城市|教育背景|主修课程|英语四级|英语六级|CET-4|CET-6)/.test(l)
    );

  const line1 =
    sentences[0] ||
    '独立负责核心业务模块的设计与后端接口开发，实现了基础增删改查与数据持久化。';
  const line2 =
    sentences[1] ||
    '对主要功能做了基础测试并优化了查询速度，系统运行比较稳定。';

  const hasLiveRepo = Boolean(
    repoInfo && repoInfo.source === 'github-mcp-live' && repoInfo.files.length > 0
  );
  const repoFile = repoInfo?.files[0]?.path || '';

  return {
    detectedTrack: h.track,
    overallScore: 73,
    scoreBreakdown: {
      jdMatch: 76,
      engineeringDepth: 74,
      quantification: 62,
      interviewDefensibility: 74,
    },
    matchedKeywords: [h.track, targetRole],
    missingKeywords: ['可验证的量化性能指标（延迟/吞吐/覆盖率）', '高并发或异常边界兜底细节'],
    keepAsIs: [
      '基本信息、教育背景与英语水平表述清晰规范，建议保持原貌，仅补全真实联系方式与项目链接即可。',
    ],
    repoFactCheck: hasLiveRepo && repoInfo
      ? repoInfo.files.slice(0, 3).map(
          (f) => `✓ MCP 已读取仓库真实源码：${f.path}（${f.size} 字符），已纳入本场源码追问考纲。`
        )
      : [],
    strengths: [
      `技术栈与「${h.track}」主流校招方向匹配`,
      '具备独立项目闭环与动手实践经历',
    ],
    gaps: [
      '当前触发了本地兜底诊断（未命中实时 DeepSeek 返回），建议点击重新诊断获取深度逐句分析',
      '部分项目描述缺少架构取舍理由与可复现的性能量化指标',
    ],
    suggestions: [
      {
        section: '核心项目经历',
        issue: '可补充关键工程取舍与可量化的实测结果',
        severity: 'high',
        improvementTag: '补齐量化与架构取舍',
        expectedScoreGain: '+5 分',
        beforeImpression: '面试官会觉得偏功能罗列，看不出你解决了什么核心性能或一致性难题。',
        afterImpression: '能体现出你的工程验证意识与指标思维，更有动力发起技术一面邀约。',
        originalText: line1,
        improvedText: `${line1}；并围绕核心瓶颈完成了异常边界兜底与自动化验证，关键链路响应延迟控制在 [待实测：如 120ms] 以内。`,
        rationale: '初筛面试官最看重「为什么选这个方案 + 怎么证明它扛得住」，比平铺直叙更有说服力。',
        interviewTrap: '面试官一定会追问：你的性能指标是用什么工具、在什么并发条件下测出来的？',
      },
      {
        section: '稳定性与边界验证',
        issue: '用可讲清的工程机制替代「比较稳定」等模糊表述',
        severity: 'medium',
        improvementTag: '增强面试可讲清度',
        expectedScoreGain: '+4 分',
        beforeImpression: '「优化了速度、运行稳定」属于简历高频空话，面试官基本会直接略过。',
        afterImpression: '明确指出边界防护与回归测试抓手，面试官顺着问你也有扎实内容可讲。',
        originalText: line2,
        improvedText: `${line2}；补充了异常输入校验、超时与并发边界防护，并通过核心用例回归验证降低线上故障风险。`,
        rationale: '用具体可控的工程机制替代空洞形容词，能显著提升「面试可讲清度」得分。',
        interviewTrap: '面试官会顺着追问：你遇到过最难排查的一个线上或压测边界 Bug 是怎么定位解决的？',
      },
    ],
    outline: [
      {
        id: 'q1',
        category: '架构与选型',
        question: `结合你应聘的「${targetRole}」，请用 2 分钟讲清你最有代表性项目的整体架构：核心数据流从请求入口到存储落盘经历了哪些环节，你为何做这样的技术选型？`,
        sourceBasis: '简历核心项目经历',
        followUpFocus: '系统分层职责、关键技术取舍、对比过哪些替代方案',
      },
      {
        id: 'q2',
        category: hasLiveRepo ? '源码深挖（MCP）' : '工程实现深挖',
        question: hasLiveRepo && repoInfo
          ? `我通过 MCP 工具查看了你的仓库 ${repoInfo.repoFullName}（含 ${repoFile}）：你是如何组织核心模块与错误处理边界的？如果下游依赖超时或出现脏数据，代码里如何兜底？`
          : '在你项目最核心的一条业务链路里，如果上游请求激增或下游存储/接口出现超时异常，你的代码是如何做容错、限流或数据一致性保障的？',
        sourceBasis: hasLiveRepo ? `GitHub 源码：${repoFile}` : '简历项目核心实现',
        followUpFocus: '异常处理链路、并发竞争、资源释放与降级兜底',
      },
      {
        id: 'q3',
        category: `${h.track}核心原理`,
        question: `针对「${h.track}」方向的高频底层原理：在你项目用到的核心技术栈中，最容易引发性能瓶颈或内存/一致性隐患的机制是什么？你是如何定位与优化的？`,
        sourceBasis: '简历专业技能与项目实践',
        followUpFocus: '底层数据结构/内存/网络原理、诊断工具与量化前后对比',
      },
      {
        id: 'q4',
        category: '安全与可测试性',
        question: '如果要把你的这个项目直接开放给几百名同学同时使用，在权限防越权、恶意刷接口以及自动化测试回归方面，你觉得现在最需要补齐哪一块？',
        sourceBasis: '工程落地与安全必考点',
        followUpFocus: '鉴权防越权（IDOR）、限流策略、单测/压测覆盖边界',
      },
      {
        id: 'q5',
        category: '现场代码手撕',
        question: '接下来我们切到右侧代码考场：请你手写实现指定算法/函数并通过全部隐藏边界用例，完成后我们再讨论时间与空间复杂度优化。',
        sourceBasis: '代码判题沙箱考核',
        followUpFocus: '边界条件、复杂度分析、代码可读性',
      },
    ],
    recommendedProblemSlug: h.defaultSlug,
  };
}

// ==========================================
// 3. LangGraph 多分支有向状态图：真正实现「Critic 评分官 ⇄ 条件评分门控路由 ⇄ 主面试官 + 数字人情绪联动」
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
  codingGate: Annotation<CodingGateStatus | null>(),
  routeBranch: Annotation<RouteBranch>(),
  avatarEmotion: Annotation<AvatarEmotion>(),
  nextStage: Annotation<'project_deep_dive' | 'coding' | 'completed'>(),
  interviewerPromptSystem: Annotation<string>(),
  tokensUsed: Annotation<number>(),
  handoffs: Annotation<AgentHandoffMessage[]>({
    reducer: (prev, next) => [...prev, ...next],
    default: () => [],
  }),
  traces: Annotation<AgentTraceStep[]>({
    reducer: (prev, next) => [...prev, ...next],
    default: () => [],
  }),
});

function inferEmotionFromScore(avg: number): AvatarEmotion {
  if (avg >= 80) return 'approving';
  if (avg >= 65) return 'probing';
  return 'strict';
}

/**
 * 节点 A：独立后台评分官（Critic Agent）
 * 不仅独立打 4 维分，还直接向 LangGraph 状态总线下发：
 * 1) 下一轮精准追问指令 nextDirective
 * 2) 要求核查的源码/简历出处 evidenceReference
 * 3) 数字人面试官微表情情绪 avatarEmotion
 */
async function criticNode(
  state: typeof InterviewGraphState.State
): Promise<Partial<typeof InterviewGraphState.State>> {
  const started = Date.now();
  const lastAssistantMsg =
    [...state.history].reverse().find((m) => m.role === 'assistant')?.content || '开场自我介绍与项目概述';

  const system = `你是「OfferPilot 后台独立评分官 Critic Agent」。你不参与与候选人的闲聊，只负责依据「${state.targetRole}」的真实计算机校招技术面标准，评估候选人刚才的回答，并直接向「LangGraph 路由节点」「主面试官 Agent」和「数字人面试官形象」下发内部协作指令。
请输出严格 JSON（字符串内严禁使用英文双引号 "，一律改用「」）：
{
  "scores": { "depth": 0-100, "principle": 0-100, "edgeCase": 0-100, "clarity": 0-100 },
  "summary": "一句简洁客观的评语（30字以内）",
  "weakPoints": ["暴露出的薄弱点1", "薄弱点2"],
  "nextDirective": "给主面试官下达的下一轮具体追问战术指令（例如：抓住他没讲清锁竞争的漏洞，追问并发下如何保证一致性）",
  "evidenceReference": "建议主面试官引用的简历经历或 GitHub 文件名（如无则填「简历核心项目」）",
  "avatarEmotion": "approving | probing | strict",
  "routingAdvice": "deep_dive_probe | remedial_probe | switch_to_coding | finish"
}
打分务必拉开差距：回答空洞/敷衍给 45-62（avatarEmotion=strict）；答出核心流程给 65-78（avatarEmotion=probing）；讲清底层原理与边界兜底给 80-92（avatarEmotion=approving）。`;

  const prompt = `目标岗位：${state.targetRole}
当前阶段：${state.stage}（即将完成第 ${state.roundCount + 1} / ${state.maxRounds} 轮）
代码手撕准入门槛：需至少完成 ${CODING_UNLOCK_MIN_ROUND} 轮且综合均分 ≥ ${CODING_UNLOCK_MIN_SCORE} 分
面试官上一题：${lastAssistantMsg.slice(0, 600)}
候选人本次作答：${state.latestUserMessage.slice(0, 1500)}
候选人仓库与源码摘要：${state.repoSummary || '无公开仓库'}
${state.codeContext ? `代码沙箱实测结果：\n${state.codeContext}` : ''}`;

  const now = new Date().toISOString();
  try {
    const res = await callLlmJson({
      system,
      prompt,
      schema: CriticEvalSchema,
      temperature: 0.15,
      maxTokens: 650,
    });
    const avg = computeRadarAverage(res.data.scores);
    const emotion = res.data.avatarEmotion || inferEmotionFromScore(avg);
    const gate = evaluateCodingGate({
      stage: state.stage,
      roundCount: state.roundCount + 1,
      radar: res.data.scores,
    });

    const handoffs: AgentHandoffMessage[] = [
      {
        from: '后台评分官 Critic',
        to: 'LangGraph 条件门控',
        intent: 'score',
        message: `第 ${state.roundCount + 1} 轮综合均分 ${avg} 分（深${res.data.scores.depth}/原${res.data.scores.principle}/边${res.data.scores.edgeCase}/表${res.data.scores.clarity}）· ${res.data.summary}`,
        timestamp: now,
      },
      {
        from: '后台评分官 Critic',
        to: '数字人面试官',
        intent: 'avatar_emotion',
        message:
          emotion === 'approving'
            ? '切换「赞许微笑」表情并轻微点头（回答深度达标）'
            : emotion === 'strict'
            ? '切换「严肃追问」微皱眉表情（检测到关键薄弱点）'
            : '切换「专注思索」表情（顺着原理继续深挖）',
        timestamp: now,
      },
    ];

    return {
      criticEval: res.data,
      codingGate: gate,
      avatarEmotion: emotion,
      tokensUsed: state.tokensUsed + res.tokensUsed,
      handoffs,
      traces: [
        {
          node: 'critic_agent',
          roleLabel: '后台评分官 Critic',
          status: 'ok',
          durationMs: res.latencyMs,
          detail: `均分 ${avg}（深${res.data.scores.depth}/原${res.data.scores.principle}/边${res.data.scores.edgeCase}/表${res.data.scores.clarity}）→ 下发指令「${res.data.nextDirective.slice(0, 26)}...」`,
          timestamp: now,
        },
      ],
    };
  } catch (err) {
    const len = state.latestUserMessage.trim().length;
    const base = Math.min(86, Math.max(52, 52 + Math.floor(len / 12)));
    const hasEdge = /(边界|超时|异常|限流|复杂度|报错|兜底|越权|并发|锁|索引|内存|事务|缓存)/.test(
      state.latestUserMessage
    );
    const scores: RadarScore = {
      depth: base,
      principle: Math.min(90, base + (hasEdge ? 6 : -3)),
      edgeCase: hasEdge ? Math.min(92, base + 10) : Math.max(45, base - 8),
      clarity: Math.min(88, base + 2),
    };
    const avg = computeRadarAverage(scores);
    const emotion = inferEmotionFromScore(avg);
    const fallback: CriticEval = {
      scores,
      summary: hasEdge ? '有工程边界意识，可继续深入追问实现细节' : '回答偏概括，需补充底层原理与异常边界处理',
      weakPoints: hasEdge ? [] : ['缺少对异常边界或时间/空间复杂度的定量分析'],
      nextDirective: hasEdge
        ? '顺着候选人提到的边界机制追问高并发或上游故障时的具体降级策略'
        : '要求候选人用具体代码链路讲清异常处理与数据结构选型，不可停留在概念层面',
      evidenceReference: state.repoSummary ? 'GitHub 仓库关键源码' : '简历核心项目',
      avatarEmotion: emotion,
      routingAdvice: avg >= CODING_UNLOCK_MIN_SCORE ? 'switch_to_coding' : 'remedial_probe',
    };
    const gate = evaluateCodingGate({
      stage: state.stage,
      roundCount: state.roundCount + 1,
      radar: scores,
    });

    return {
      criticEval: fallback,
      codingGate: gate,
      avatarEmotion: emotion,
      handoffs: [
        {
          from: '后台评分官 Critic',
          to: 'LangGraph 条件门控',
          intent: 'score',
          message: `第 ${state.roundCount + 1} 轮启发式评估均分 ${avg} 分 · ${fallback.summary}`,
          timestamp: now,
        },
      ],
      traces: [
        {
          node: 'critic_agent',
          roleLabel: '后台评分官 Critic',
          status: 'fallback',
          durationMs: Date.now() - started,
          detail: `降级评分（${String(err).slice(0, 40)}）：均分 ${avg}`,
          timestamp: now,
        },
      ],
    };
  }
}

/**
 * LangGraph 条件路由判定函数（真正决定图往哪条分支走！）
 * 核心规则：
 * 1) 若已在代码阶段 -> coding_review
 * 2) 若项目深挖轮次 >= 2 且 Critic 均分 >= 70 -> coding_gate_pass（评分达标，正式解锁算法手撕！）
 * 3) 若项目深挖已达最大轮次(5轮)仍未达到 70 分 -> soft_wrap_up（保护机制：建议先复盘夯实项目）
 * 4) 若均分 < 70 -> remedial_probe（未达门槛，走降维引导补考分支）
 * 5) 否则（第 1 轮表现良好）-> deep_dive_probe（常规深挖分支）
 */
function decideRouteBranch(state: typeof InterviewGraphState.State): RouteBranch {
  if (state.stage === 'coding') return 'coding_review';
  const nextRound = state.roundCount + 1;
  const avg = state.criticEval ? computeRadarAverage(state.criticEval.scores) : 60;

  if (nextRound >= CODING_UNLOCK_MIN_ROUND && avg >= CODING_UNLOCK_MIN_SCORE) {
    return 'coding_gate_pass';
  }
  if (nextRound >= state.maxRounds && avg < CODING_UNLOCK_MIN_SCORE) {
    return 'soft_wrap_up';
  }
  if (avg < CODING_UNLOCK_MIN_SCORE) {
    return 'remedial_probe';
  }
  return 'deep_dive_probe';
}

function buildSharedInterviewerPrompt(
  state: typeof InterviewGraphState.State,
  branchInstruction: string
): string {
  const critic = state.criticEval;
  const directiveBlock = critic
    ? `【后台评分官 Critic 刚下发的实时协作指令（必须严格执行！）】
- 评语：${critic.summary}（综合均分 ${computeRadarAverage(critic.scores)} 分）
- 锁定薄弱点：${critic.weakPoints.join('、') || '暂无明显硬伤'}
- 必须执行的追问指令：${critic.nextDirective}
- 要求核查出处：${critic.evidenceReference || '简历核心项目'}`
    : '';

  return `你是「OfferPilot 数字人主面试官 Agent」，正在作为一线大厂资深技术负责人面试应聘「${state.targetRole}」的计算机应届生。
${branchInstruction}

${directiveBlock}

【候选人最新简历快照（已合入其采纳的改写）】
${state.resumeSnapshot.slice(0, 1400)}

【本场专属考纲】
${state.outlineSummary}

【候选人 GitHub 源码摘要】
${state.repoSummary || '（无仓库信息，聚焦简历项目）'}

${state.codeContext ? `【最新浏览器代码沙箱真实执行结果】\n${state.codeContext}` : ''}`;
}

/** 分支 1：评分达标，正式放行并解锁代码手撕考场！ */
async function codingGatePassNode(
  state: typeof InterviewGraphState.State
): Promise<Partial<typeof InterviewGraphState.State>> {
  const started = Date.now();
  const nextRound = state.roundCount + 1;
  const avg = state.criticEval ? computeRadarAverage(state.criticEval.scores) : 75;
  const now = new Date().toISOString();

  const instruction = `【LangGraph 评分门控已放行：正式解锁②代码手撕考核阶段！】
- 候选人在第 ${nextRound} 轮项目深挖综合均分达到 ${avg} 分（≥ ${CODING_UNLOCK_MIN_SCORE} 分准入门槛），成功闯过项目深挖关！
- 请先用 1-2 句真诚肯定他刚才回答中的亮点，明确告知「你的项目深挖评分已达标（${avg} 分），现在为你正式解锁右侧代码手撕考场」；
- 引导他在右侧 VS Code Monaco 代码编辑器完成当前手撕题，点击「运行全部用例」后再把判题结果回传给你。回复控制在 140-220 字，口语自然，适合数字人语音播报。`;

  return {
    routeBranch: 'coding_gate_pass',
    nextStage: 'coding',
    interviewerPromptSystem: buildSharedInterviewerPrompt(state, instruction),
    handoffs: [
      {
        from: 'LangGraph 条件门控',
        to: '主面试官 + 代码考场',
        intent: 'gate_pass',
        message: `均分 ${avg} ≥ ${CODING_UNLOCK_MIN_SCORE} 且满 ${nextRound} 轮 → 门控放行，自动解锁 Monaco 沙箱考场！`,
        timestamp: now,
      },
    ],
    traces: [
      {
        node: 'coding_gate_pass_node',
        roleLabel: '评分门控 · 达标解锁',
        status: 'ok',
        durationMs: Date.now() - started,
        detail: `第 ${nextRound} 轮均分 ${avg} ≥ ${CODING_UNLOCK_MIN_SCORE}，分支命中 coding_gate_pass → 解锁代码考场`,
        timestamp: now,
      },
    ],
  };
}

/** 分支 2：未达 70 分准入门槛，走降维引导补考分支，不盲目切算法题 */
async function remedialProbeNode(
  state: typeof InterviewGraphState.State
): Promise<Partial<typeof InterviewGraphState.State>> {
  const started = Date.now();
  const nextRound = state.roundCount + 1;
  const avg = state.criticEval ? computeRadarAverage(state.criticEval.scores) : 60;
  const gap = Math.max(1, CODING_UNLOCK_MIN_SCORE - avg);
  const now = new Date().toISOString();

  const instruction = `【LangGraph 路由分支：降维引导与补考（第 ${nextRound}/${state.maxRounds} 轮）】
- 当前均分 ${avg} 分，距离解锁代码手撕关（${CODING_UNLOCK_MIN_SCORE} 分）还差 ${gap} 分，暂不切入算法题！
- 请先客观指出上一轮回答里最欠缺的 1 个点（不要打击信心），给 1 个具体的小思路提示，然后严格围绕 Critic 下发的追问指令，提 1 个更聚焦、可落地的技术追问，帮助候选人把分拉上 ${CODING_UNLOCK_MIN_SCORE} 分。
- 回复控制在 130-220 字，口语自然，适合数字人语音播报。`;

  return {
    routeBranch: 'remedial_probe',
    nextStage: 'project_deep_dive',
    interviewerPromptSystem: buildSharedInterviewerPrompt(state, instruction),
    handoffs: [
      {
        from: 'LangGraph 条件门控',
        to: '主面试官 Agent',
        intent: 'gate_hold',
        message: `当前均分 ${avg} < ${CODING_UNLOCK_MIN_SCORE}（差 ${gap} 分）→ 暂缓进入算法关，下发降维补考指令：「${(state.criticEval?.nextDirective || '').slice(0, 34)}」`,
        timestamp: now,
      },
    ],
    traces: [
      {
        node: 'remedial_probe_node',
        roleLabel: '评分门控 · 补考引导',
        status: 'ok',
        durationMs: Date.now() - started,
        detail: `第 ${nextRound} 轮均分 ${avg} < ${CODING_UNLOCK_MIN_SCORE}，分支命中 remedial_probe（暂不解锁算法题）`,
        timestamp: now,
      },
    ],
  };
}

/** 分支 3：常规深挖追问（第 1 轮已 ≥70 分，继续验证源码/原理深度） */
async function deepDiveProbeNode(
  state: typeof InterviewGraphState.State
): Promise<Partial<typeof InterviewGraphState.State>> {
  const started = Date.now();
  const nextRound = state.roundCount + 1;
  const avg = state.criticEval ? computeRadarAverage(state.criticEval.scores) : 72;
  const now = new Date().toISOString();

  const instruction = `【LangGraph 路由分支：常规原理深挖（第 ${nextRound}/${state.maxRounds} 轮）】
- 候选人目前均分 ${avg} 分表现不错，再通过 1 轮深度追问即可解锁代码手撕关！
- 严格立足「${state.targetRole}」技术栈，务必执行 Critic 下发的追问指令与核查出处，只提 1 个犀利、具体的底层原理或异常边界追问。
- 回复控制在 130-220 字，口语自然，适合数字人语音播报。`;

  return {
    routeBranch: 'deep_dive_probe',
    nextStage: 'project_deep_dive',
    interviewerPromptSystem: buildSharedInterviewerPrompt(state, instruction),
    handoffs: [
      {
        from: 'LangGraph 条件门控',
        to: '主面试官 Agent',
        intent: 'directive',
        message: `第 ${nextRound} 轮均分 ${avg} 良好，再完成 ${Math.max(0, CODING_UNLOCK_MIN_ROUND - nextRound)} 轮即可解锁代码关 → 执行 Critic 深挖指令`,
        timestamp: now,
      },
    ],
    traces: [
      {
        node: 'deep_dive_probe_node',
        roleLabel: '多智能体 · 原理深挖',
        status: 'ok',
        durationMs: Date.now() - started,
        detail: `第 ${nextRound} 轮均分 ${avg}，分支命中 deep_dive_probe（按 Critic 指令深挖）`,
        timestamp: now,
      },
    ],
  };
}

/** 分支 4：代码沙箱实时代码审查与复杂度追问 */
async function codingReviewNode(
  state: typeof InterviewGraphState.State
): Promise<Partial<typeof InterviewGraphState.State>> {
  const started = Date.now();
  const now = new Date().toISOString();

  const instruction = `【LangGraph 路由分支：代码手撕考场实时审查】
- 如果下方提供了代码沙箱的真实测试结果：请精准引用未通过/超时的具体用例与报错信息，追问候选人如何修复边界条件与优化时间/空间复杂度；如果全部通过，肯定他并追问更优复杂度或工程扩展场景。
- 如果候选人还没提交代码：简短点评上一轮回答，提醒他在右侧 Monaco 代码编辑器写完代码后点击「运行全部用例」。
- 回复控制在 130-220 字，口语自然，适合数字人语音播报。`;

  return {
    routeBranch: 'coding_review',
    nextStage: 'coding',
    interviewerPromptSystem: buildSharedInterviewerPrompt(state, instruction),
    handoffs: [
      {
        from: '代码沙箱 + Critic',
        to: '主面试官 Agent',
        intent: 'evidence',
        message: state.codeContext
          ? '已将沙箱真实运行与隐藏用例报错注入主面试官上下文，启动精准复杂度与边界追问'
          : '持续在代码考场引导候选人提交代码并运行隐藏用例',
        timestamp: now,
      },
    ],
    traces: [
      {
        node: 'coding_review_node',
        roleLabel: '代码考场 · 联动审查',
        status: 'ok',
        durationMs: Date.now() - started,
        detail: state.codeContext ? '已注入沙箱真实判题日志驱动追问' : '等待沙箱代码提交',
        timestamp: now,
      },
    ],
  };
}

/** 分支 5：满最大轮次仍未达 70 分的温和收尾保护分支（防死循环） */
async function softWrapUpNode(
  state: typeof InterviewGraphState.State
): Promise<Partial<typeof InterviewGraphState.State>> {
  const started = Date.now();
  const avg = state.criticEval ? computeRadarAverage(state.criticEval.scores) : 60;
  const now = new Date().toISOString();

  const instruction = `【LangGraph 路由分支：满轮次温和收尾保护】
- 已完成全部 ${state.maxRounds} 轮项目深挖，当前均分 ${avg} 分（未达到 ${CODING_UNLOCK_MIN_SCORE} 分算法关自动晋级线）。
- 请礼貌、鼓励地总结候选人目前最需要补齐的 2 个项目基础短板，建议他点击上方「结束面试并生成复盘报告」拿到 7 天补强计划，或也可以点击右侧「练习模式：手动解锁代码关」自由刷题。回复控制在 140-220 字。`;

  return {
    routeBranch: 'soft_wrap_up',
    nextStage: 'project_deep_dive',
    interviewerPromptSystem: buildSharedInterviewerPrompt(state, instruction),
    handoffs: [
      {
        from: 'LangGraph 条件门控',
        to: '复盘教练 Coach',
        intent: 'gate_hold',
        message: `满 ${state.maxRounds} 轮均分 ${avg} < ${CODING_UNLOCK_MIN_SCORE} → 触发防死循环收尾保护，建议先由复盘教练输出补强方案`,
        timestamp: now,
      },
    ],
    traces: [
      {
        node: 'soft_wrap_up_node',
        roleLabel: '评分门控 · 收尾保护',
        status: 'ok',
        durationMs: Date.now() - started,
        detail: `满 ${state.maxRounds} 轮未达 ${CODING_UNLOCK_MIN_SCORE} 分门槛，触发 soft_wrap_up 保护`,
        timestamp: now,
      },
    ],
  };
}

// 构建并编译真实的多分支 LangGraph 有向状态图（带 addConditionalEdges）
const turnPreparationGraph = new StateGraph(InterviewGraphState)
  .addNode('critic_agent', criticNode)
  .addNode('coding_gate_pass', codingGatePassNode)
  .addNode('remedial_probe', remedialProbeNode)
  .addNode('deep_dive_probe', deepDiveProbeNode)
  .addNode('coding_review', codingReviewNode)
  .addNode('soft_wrap_up', softWrapUpNode)
  .addEdge(START, 'critic_agent')
  .addConditionalEdges('critic_agent', decideRouteBranch, {
    coding_gate_pass: 'coding_gate_pass',
    remedial_probe: 'remedial_probe',
    deep_dive_probe: 'deep_dive_probe',
    coding_review: 'coding_review',
    soft_wrap_up: 'soft_wrap_up',
  })
  .addEdge('coding_gate_pass', END)
  .addEdge('remedial_probe', END)
  .addEdge('deep_dive_probe', END)
  .addEdge('coding_review', END)
  .addEdge('soft_wrap_up', END)
  .compile();

/**
 * 执行一轮 LangGraph 多分支状态流转（Critic 评分 → 条件门控路由 → 下发协作指令）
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
    codingGate: null,
    routeBranch: 'deep_dive_probe',
    avatarEmotion: 'probing',
    nextStage: input.stage,
    interviewerPromptSystem: '',
    tokensUsed: 0,
    handoffs: [],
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
      '收到你的思路了。不过这里我想顺着工程落地再深挖一步：如果线上并发突然翻倍，或者下游数据库/依赖服务出现超时与脏数据，你的代码具体在哪一层做拦截、容错和降级兜底？（提示：你也可以直接切到右侧代码考场，写完手撕函数运行隐藏测试让我来看结果。）';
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

  const system = `你是「OfferPilot 复盘教练 Agent」。请完全基于目标岗位「${params.targetRole}」的真实校招录用标准、整场模拟面试记录、后台评分官历次打分及代码沙箱判题结果，输出一份极其具体、能直接指导应届生提分的复盘 JSON：
{
  "overallScore": 75,
  "verdict": "一句话综合录用评估结论（必须贴合该目标岗位门槛）",
  "strengths": ["亮点1", "亮点2"],
  "weaknesses": ["薄弱项1", "薄弱项2"],
  "questionReviews": [
    {
      "topic": "考察主题",
      "candidatePerformance": "候选人实际表现与问题",
      "idealAnswer": "面试官真正想听到的高分结构化答法"
    }
  ],
  "resumePatchTips": [
    "反向回补简历建议1：针对本场暴露出的最危险短板，建议调整简历哪句表述或补充哪项实测验证，避免下次被问倒",
    "反向回补简历建议2：结合面试中答得最出彩的点，建议在简历中如何放大突出"
  ],
  "studyPlan7Days": ["Day1-2 具体补强动作", "Day3-4 具体动作", "Day5-7 具体动作"]
}
字符串内请不要出现英文双引号 "，一律用「」。`;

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
      verdict: `当前综合得分 ${avg} 分：具备「${params.targetRole}」基础表达能力，建议重点强化底层原理追问与代码边界自测。`,
      strengths: ['能够按流程完成项目陈述与技术互动', '已体验真实沙箱判题与多维评分反馈'],
      weaknesses: ['对异常兜底、时间复杂度优化与系统边界细节还可进一步量化拆解'],
      questionReviews: [
        {
          topic: '项目架构与容错追问',
          candidatePerformance: '说明了基本功能链路，但对异常超时与数据一致性细节提及较少',
          idealAnswer:
            '按「请求入口与鉴权限流 → 核心业务与并发控制 → 异常超时容错降级 → 数据持久化与监控验证」四段结构化作答，并举出 1 个真实踩坑排查案例。',
        },
      ],
      resumePatchTips: [
        '针对面试中暴露出的异常边界短板，建议在简历项目中补写具体的限流/超时兜底或自动化测试覆盖指标，避免被深挖时无话可讲',
        '保留面试中表述流畅的核心项目架构亮点，并在投递前确保所有数据指标均可亲口复现推导',
      ],
      studyPlan7Days: [
        `Day 1-2：复盘本场「${params.targetRole}」暴露出的薄弱知识点，关掉 AI 自己手画核心系统数据流与容错链路图`,
        'Day 3-5：在 OfferPilot 代码考场独立刷通 6 道高频算法/工程手撕题并做到全隐藏用例通过',
        'Day 6-7：采纳简历高优先级改写建议并补齐实测数据，再开一场全真模拟面验证提分效果',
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
