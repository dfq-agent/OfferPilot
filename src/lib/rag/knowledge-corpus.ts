export interface KnowledgeDoc {
  id: string;
  source: string;
  track: 'frontend' | 'fullstack' | 'ai-agent' | 'security';
  content: string;
}

/**
 * OfferPilot 面试工程知识库语料（覆盖前端 / 全栈 / AI Agent / 安全四大核心考点）
 * 启动或 seed 时由 Chunker 切分并生成 L2 归一化向量写入 KnowledgeChunk 表，用于 Hybrid RAG 召回。
 */
export const INTERVIEW_KNOWLEDGE_CORPUS: KnowledgeDoc[] = [
  {
    id: 'nextjs-rsc-01',
    source: 'Next.js 15 App Router 与 React Server Components 架构要点',
    track: 'fullstack',
    content:
      'Next.js App Router 默认将页面与布局作为 React Server Components (RSC) 在服务端渲染，不打包进浏览器客户端 JS，可直接访问 Prisma 数据库与敏感环境变量。仅在需要 useState、useEffect、事件监听、Web Worker 或浏览器 DOM API 的叶子交互组件声明 "use client"。数据获取优先在服务端并发 Promise.all 消除请求瀑布流，写操作通过 Route Handlers 或 Server Actions 配合 Zod 强校验与鉴权执行。',
  },
  {
    id: 'react-rendering-02',
    source: 'React 19 状态更新、Hooks 闭包与异步竞态治理',
    track: 'frontend',
    content:
      'React 使用 Object.is 浅比较触发重渲染，更新数组与对象必须返回不可变新引用；连续多次状态累加应使用函数式更新 setState(prev => prev + 1)。列表 key 必须使用稳定业务 ID 而非数组下标 index，防止增删排序导致非受控组件状态错位。useEffect 中注册定时器、事件监听、SSE 连接或异步请求必须编写 cleanup 清理函数，并通过递增请求序列号 Ref 或 AbortController 丢弃晚到的过期响应防止异步竞态。',
  },
  {
    id: 'web-worker-sandbox-03',
    source: '浏览器 Web Worker 代码沙箱隔离与超时强杀机制',
    track: 'frontend',
    content:
      '浏览器 Web Worker 运行在独立线程中，无法访问 DOM 与主线程 document.cookie，适合零服务器算力成本执行 JS/TS 代码判题。面对同步死循环 while(true){} 时 Worker 内部事件循环完全阻塞，必须由主线程计时器在 2000ms 超时后调用 worker.terminate() 从线程级强制销毁并重建实例。安全边界上，浏览器沙箱无法彻底防恶意大数组 OOM 且仅支持 JS/TS，生产多语言扩展应演进至 Docker + gVisor 或 Firecracker 容器隔离配合 cgroups 限内存与禁外网。',
  },
  {
    id: 'sse-streaming-04',
    source: 'SSE 流式传输、AbortController 全链路中断与 WebSocket 选型对比',
    track: 'fullstack',
    content:
      '大模型问答属于典型的请求触发加服务端单向推流场景，首选基于标准 HTTP 的 Server-Sent Events (SSE) 而非全双工 WebSocket：SSE 天然复用 HTTP-Only Cookie 鉴权、适配 Serverless 无状态架构且支持原生断线重连。前端点击停止生成时调用 AbortController.abort() 断开流，Next.js Route Handler 监听 req.signal 并透传 signal 至上游模型 fetch 请求，第一时间中止远程推理以止损输出 Token。',
  },
  {
    id: 'langgraph-agent-05',
    source: 'LangGraph StateGraph 多智能体状态机与确定性门控编排',
    track: 'ai-agent',
    content:
      '相比单个大 System Prompt 自由对话容易在多轮交互中跑偏、遗忘评分规则或死循环，LangGraph StateGraph 将会话消息、评分轨迹、当前阶段与门控标记显式结构化为共享 State。通过拆分出题、Critic 评分、证据协同与复盘节点，并使用 addConditionalEdges 由确定性业务代码控制跳转条件（例如项目深挖 >=2 轮且均分 >=70 分解锁在线编程，达到最大轮次未达标则强制收口复盘），把业务流程控制权牢牢收归代码。',
  },
  {
    id: 'mcp-protocol-06',
    source: 'MCP 协议工具封装、限流容错降级与上下文 Token 预算控制',
    track: 'ai-agent',
    content:
      'Model Context Protocol (MCP) 为 LLM 应用连接外部数据源与工具提供标准化 Schema 契约。集成 GitHub 源码核验时需重点解决两大工程难题：一是匿名 REST API 60 次/小时限流触发 403，可通过 HTML 目录解析加 Raw 文件直连实现容错降级；二是大型仓库文件过多易撑爆上下文，需按入口/核心业务目录分级筛选，对 lockfile 与构建产物过滤并对单文件字符数与总 Token 实施硬截断。',
  },
  {
    id: 'rag-hybrid-vector-07',
    source: 'Hybrid RAG 混合检索架构：文档切分、向量相似度与 RRF 融合排序',
    track: 'ai-agent',
    content:
      '生产级 RAG 检索增强生成通常包含文档切分（Chunking with overlap 保留跨句上下文）、向量化存储（Dense Embedding + 向量数据库如 PostgreSQL pgvector / Qdrant）与混合召回三阶段。纯向量检索对精确专有名词（如错误码、API 名称、IDOR）敏感度不足，纯 BM25 关键词检索缺乏语义泛化；采用 Reciprocal Rank Fusion (RRF，公式 1 / (k + rank)) 融合向量余弦相似度排名与 BM25 词法排名，可显著提升召回稳定性并支持引用来源溯源降低大模型幻觉。',
  },
  {
    id: 'llm-guardrails-eval-08',
    source: '大模型结构化输出护栏（Zod 重试）与离线消融评测方法论',
    track: 'ai-agent',
    content:
      '为防止 LLM 返回带 Markdown 代码块、尾逗号或越界分数的非法 JSON 导致前端白屏，结构化输出链路需压低 temperature、先正则清洗剥离代码块、再用 Zod Schema 强类型校验并在失败时附带错误信息自动重试与数值夹紧兜底。衡量 AI 工程改进效果不能凭主观感觉，应构建带隐蔽边界陷阱的固定离线评测集开展消融实验，量化对比准确率、耗时与成本差异。',
  },
  {
    id: 'security-idor-ratelimit-09',
    source: '全栈安全基线：HTTP-Only 签名 Cookie、防 IDOR 越权与分布式限流',
    track: 'security',
    content:
      'IDOR（不安全的直接对象引用）指攻击者篡改接口参数中的资源 ID 越权读写他人数据。防护核心是从服务端 HMAC 签名的 HTTP-Only Cookie（配合 SameSite=Lax 防 CSRF、bcryptjs 哈希密码）解析真实 userId，并在所有 Prisma 数据库读写中强制带上 where: { id, userId } 归属条件。限流方面，进程内存滑动窗口仅适用于单实例，Serverless 多实例冷启动场景下需演进至 Redis（Upstash Redis Lua / ZSET 滑窗）共享配额状态。',
  },
  {
    id: 'postgres-prisma-deploy-10',
    source: 'Prisma + PostgreSQL 索引优化与 Serverless 云端部署排障实践',
    track: 'fullstack',
    content:
      '关系型数据库通过 B+ 树索引将全表扫描 O(n) 降至 O(log n)，高频查询列与外键（如 userId、sessionId、track）应建索引，避免对索引列做函数运算或前导模糊查询导致索引失效。Next.js + Prisma 部署至 Netlify/Vercel Serverless 环境时，需配置 prisma binaryTargets 包含 rhel-openssl-3.0.x 以匹配 AWS Lambda 运行时，通过构建脚本自动执行 prisma db push 与幂等 seed，并合理配置构建期安全扫描白名单避免非密钥默认常量误报阻断。',
  },
  {
    id: 'typescript-zod-11',
    source: 'TypeScript 类型系统与运行时校验边界',
    track: 'frontend',
    content:
      'TypeScript 的 interface 擅长描述对象契约并支持声明合并，type 支持联合类型、交叉类型与条件工具类型；应严禁滥用 any，对外部未知数据优先使用 unknown 并做类型收窄。由于 TS 类型在编译成 JS 后会被完全擦除，所有跨网络边界的 API 入参、表单数据与 LLM 返回值都必须配合 Zod 在运行时校验，并通过 z.infer 反向推导静态类型实现单一事实源。',
  },
  {
    id: 'diff-merge-algorithm-12',
    source: '前端脏文本容错 Diff 融合算法与索引回映设计',
    track: 'frontend',
    content:
      'PDF 提取的简历原文常包含多余换行、连续空白与中英文弯引号差异，导致朴素 String.prototype.replace 静默失败。工程解法是构造 normalizeWithIndexMap 映射表：对原文做空白折叠与引号归一化同时记录每个归一化字符对应的原文起止下标，在归一化字符串命中片段后反查原区间精确替换，既保证命中率又完整保留未修改段落的原有排版。',
  },
];
