# OfferPilot · 多智能体计算机简历优化与全真模拟面试系统

[![Live Demo](https://img.shields.io/badge/Live_Demo-offerpilot--ai.netlify.app-00C7B7?style=for-the-badge&logo=netlify&logoColor=white)](https://offerpilot-ai.netlify.app)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](#)
[![Next.js 15](https://img.shields.io/badge/Next.js-15_App_Router-000000?style=for-the-badge&logo=nextdotjs&logoColor=white)](#)
[![LangGraph.js](https://img.shields.io/badge/LangGraph.js-Multi--Agent-0F172A?style=for-the-badge)](#)
[![MCP SDK](https://img.shields.io/badge/MCP-Source_Grounding-0D9488?style=for-the-badge)](#)

> **在线体验（免注册一键 Demo）**：**https://offerpilot-ai.netlify.app**  
> *(已部署至 Netlify Serverless + Neon Serverless PostgreSQL，打开后可直接点击内置 Demo 账号体验简历诊断、多轮 SSE 模拟面试、70 分动态编程门控、Web Worker 代码沙箱与消融评测看板。)*

---

## 核心工程架构（纯 TypeScript 全栈）

- **多智能体条件状态图（LangGraph.js）**：基于 `@langchain/langgraph`（`StateGraph` + `addConditionalEdges`）编排 **出题官 / 评分官 Critic / 证据协同 / 门控路由 / 复盘教练** 五角色协同流，落地 4 分支条件跳转与「项目深挖 ≥2 轮且均分 ≥70 分解锁在线编程」动态门控，防流程跑偏与死循环。
- **结构化输出护栏与流式中断**：全链路采用 `Zod` 强类型 Schema 校验与降级重试；基于 `SSE` 实现低延迟流式对话并联动前端 `AbortController` 与后端 `req.signal`，支持随时停止生成止损上游 Token 消耗。
- **MCP 真实源码核验与容错 Diff 融合**：基于 `@modelcontextprotocol/sdk` 封装公开 GitHub 仓库目录树与多语言（TS/JS/Java/C++/Go/Python）核心源码读取工具，并内置针对匿名 REST API 403 限流的 HTML+Raw 容错直连层；自研空白与中英文弯引号归一化容错 Diff 融合引擎，解决 PDF 解析换行/引号差异导致的替换静默失效。
- **浏览器 Web Worker 安全判题沙箱**：集成 `Monaco Editor` 与独立浏览器 `Web Worker` 线程，内置 15 道校招高频同步/异步手撕题与隐藏边界用例，主线程 **2000ms 超时强制 `terminate()`** 拦截死循环，零服务端判题成本并将失败用例回传面试官追问。
- **可复现实证评测与安全闭环**：
  - 6 条隐蔽边界样本三组离线消融实验：单轮大模型盲判准确率 **83%**（平均耗时 **526ms**），沙箱确定性判题准确率 **100%**（平均耗时 **2ms**）；
  - 落盘 `bcryptjs` + HTTP-Only HMAC 签名 Cookie（防 IDOR 越权）、IP 滑动窗口限流与日 Token 预算熔断，**20/20** 项 `Vitest` 自动化单测全通过。

---

## 4 大核心功能体验路径

1. **简历诊断改写 + MCP 读 GitHub 源码出考纲**（`/`）：
   - 支持拖拽上传 PDF/TXT/MD 简历或一键载入示例，可填写任意公开 GitHub 仓库链接核验源码真实性并挖掘漏写亮点；
   - 查看红删绿增 STAR 对照改写卡片、容错 Diff 合并与 A4 PDF 导出，并一键发起模拟技术面。
2. **多智能体协同模拟面试考场**（`/interview/[id]`）：
   - 第一环节纯净沉浸式技术追问（SSE 流式 + 随时停止生成），右上角「考官后台」可实时查看 Critic 四维打分与 LangGraph 节点执行轨迹；
   - 满足门控后自动解锁第二环节 **Monaco + Web Worker 在线编程考场**，运行隐藏测试集并一键提交面试官点评；
   - 结束面试生成完整四维雷达图、逐题参考思路与 7 天提分计划（支持导出 Markdown）。
3. **独立手撕代码考场**（`/sandbox`）：随时独立刷 15 道高频 JS/TS 算法与前端工程题。
4. **评测与消融看板**（`/eval`）：实时查看数据库落盘指标与三组消融对比实验记录。

---

## 本地运行与测试

```bash
# 1. 安装依赖并配置环境变量（复制 .env.example 为 .env.local 并填入 ANTHROPIC_API_KEY）
npm install
npx prisma db push && npm run db:seed

# 2. 启动本地开发（默认 SQLite 零配置）
npm run dev

# 3. 运行自动化测试与类型检查
npm test
npm run typecheck
```

### 云端生产部署（Netlify / Vercel + Neon PostgreSQL）
项目根目录已内置 [scripts/vercel-build.mjs](./scripts/vercel-build.mjs) 与 [netlify.toml](./netlify.toml)：构建时检测到 `DATABASE_URL` 为 PostgreSQL 连接串，会自动切换 Prisma `provider = "postgresql"`、执行 `prisma db push` 同步表结构、初始化 Demo 账号与 15 道题库并完成 Next.js 生产构建。

---

## 核心源码阅读地图

1. **多智能体与门控**：[src/lib/agents/interview-graph.ts](./src/lib/agents/interview-graph.ts)、[src/lib/agents/gate-config.ts](./src/lib/agents/gate-config.ts)、[src/app/api/interview/[id]/chat/route.ts](./src/app/api/interview/[id]/chat/route.ts)
2. **MCP 源码核验与容错 Diff**：[src/lib/mcp/github-mcp.ts](./src/lib/mcp/github-mcp.ts)、[src/lib/resume-merge.ts](./src/lib/resume-merge.ts)
3. **Web Worker 沙箱与消融评测**：[public/sandbox-worker.js](./public/sandbox-worker.js)、[src/lib/sandbox/judge-runner.ts](./src/lib/sandbox/judge-runner.ts)、[src/data/problems.ts](./src/data/problems.ts)、[src/lib/eval/ablation.ts](./src/lib/eval/ablation.ts)
4. **鉴权安全与测试**：[src/lib/auth.ts](./src/lib/auth.ts)、[src/lib/rate-limit.ts](./src/lib/rate-limit.ts)、[src/lib/__tests__/core.test.ts](./src/lib/__tests__/core.test.ts)
