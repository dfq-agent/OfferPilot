# OfferPilot · 基于多智能体协同的计算机简历优化与模拟面试系统

> 本科毕业设计参考标杆成品（纯 TypeScript 全栈：Next.js 15 App Router + React 19 + Tailwind CSS v4 + Prisma + LangGraph.js + MCP SDK + Monaco Editor + Web Worker 安全沙箱 + Recharts）。

## 快速启动（本地零配置）

```powershell
cd 02-offerpilot
npm run dev
```

打开浏览器访问：**http://localhost:3000**

*(数据库 SQLite 与 15 道春招手撕题库已初始化完毕；API Key 仅保存在本机 `.env.local` 中且已被 `.gitignore` 严格忽略。)*

## 4 大核心功能体验路径

1. **简历诊断改写 + MCP 读 GitHub 源码出考纲**（`/`）：
   - 点击「一键载入示例简历」（或上传本地 PDF/TXT/MD 简历），可填写任意公开 GitHub 仓库链接；
   - 查看 MCP 标准工具调用轨迹、红删绿增 STAR 对照改写卡片（点击“采纳”实时写入数据库）及 5 题专属考纲；
   - 点击 **「带着这份新简历开始模拟面试」**。
2. **多智能体协同模拟面试考场**（`/interview/[id]`）：
   - 左侧 **主面试官 Agent** 通过 SSE 流式追问（支持 `AbortController` 随时停止生成），顶部可展开查看 **LangGraph 实时节点执行轨迹**；
   - 右上角 **后台评分官 Critic Agent** 每轮独立按 4 维打分并实时刷新能力雷达图；
   - 右下角 **Monaco 代码编辑器 + Web Worker 隔离沙箱** 运行隐藏测试集（点「测死循环 2s 强杀」可演示安全拦截），一键把判题报错回传给面试官继续追问；
   - 结束面试由 **复盘教练 Agent** 输出逐题改进报告（支持导出 Markdown）+ 10 秒真实同学反馈问卷。
3. **自由刷题沙箱**（`/sandbox`）：随时独立刷 15 道春招高频 JS/TS 手撕题。
4. **评测与反馈看板**（`/eval`）：查看实时入库的简历采纳率、沙箱通过率、死循环拦截次数、同学满意度，并一键运行 **3 组真实消融对比实验**。

## 后续「从零复现吃透」学习地图

1. **第 1 步（数据与判题）**：先读 [src/data/problems.ts](./src/data/problems.ts) 与 [public/sandbox-worker.js](./public/sandbox-worker.js)，理解隐藏测试用例与 Web Worker 超时强杀。
2. **第 2 步（全栈接口与安全）**：读 [prisma/schema.prisma](./prisma/schema.prisma)、[src/lib/auth.ts](./src/lib/auth.ts) 与 [src/lib/rate-limit.ts](./src/lib/rate-limit.ts)，搞懂数据隔离（防 IDOR）和限流熔断。
3. **第 3 步（多智能体与 MCP）**：读 [src/lib/mcp/github-mcp.ts](./src/lib/mcp/github-mcp.ts) 与 [src/lib/agents/interview-graph.ts](./src/lib/agents/interview-graph.ts)，吃透 LangGraph 状态流转、Zod 强校验与 SSE 流式中断。
4. **第 4 步（前端交互与评测）**：读 [src/components/DiffViewer.tsx](./src/components/DiffViewer.tsx)、[src/components/RadarPanel.tsx](./src/components/RadarPanel.tsx) 与 [src/lib/eval/ablation.ts](./src/lib/eval/ablation.ts)。
