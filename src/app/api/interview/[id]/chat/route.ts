import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { getOrCreateSessionUser } from '@/lib/auth';
import { extractLlmOverrideFromRequest } from '@/lib/llm';
import { checkDailyBudget, checkIpRateLimit, extractClientIp } from '@/lib/rate-limit';
import {
  CODING_UNLOCK_SCORE,
  prepareInterviewTurnWithLangGraph,
  streamInterviewerReply,
  type AgentTraceStep,
  type RadarScore,
} from '@/lib/agents/interview-graph';

export const maxDuration = 60;

const ChatReqSchema = z.object({
  message: z.string().min(1).max(4000),
  codeContext: z.string().max(4000).optional(),
});

interface StoredMessage {
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
}

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const override = extractLlmOverrideFromRequest(req);
  const ip = extractClientIp(req);
  if (!override) {
    const rate = checkIpRateLimit(ip, 50, 60_000);
    if (!rate.allowed) {
      return new Response(
        JSON.stringify({ error: `请求过于频繁，请 ${rate.retryAfterSec} 秒后再试` }),
        { status: 429, headers: { 'content-type': 'application/json' } }
      );
    }

    const budget = await checkDailyBudget();
    if (!budget.allowed) {
      return new Response(
        JSON.stringify({
          error: '今日全站免费额度已达上限，可在右上角「模型设置」填入自有 Key 无限制继续使用',
        }),
        { status: 429, headers: { 'content-type': 'application/json' } }
      );
    }
  }

  const user = await getOrCreateSessionUser();
  const { id } = await context.params;
  const session = await prisma.interviewSession.findFirst({
    where: { id, userId: user.id },
  });
  if (!session) {
    return new Response(JSON.stringify({ error: '面试会话不存在' }), {
      status: 404,
      headers: { 'content-type': 'application/json' },
    });
  }

  let body: z.infer<typeof ChatReqSchema>;
  try {
    body = ChatReqSchema.parse(await req.json());
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 400,
      headers: { 'content-type': 'application/json' },
    });
  }

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      const sendEvent = (event: string, data: unknown) => {
        try {
          controller.enqueue(
            encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
          );
        } catch {
          // client closed
        }
      };

      const started = Date.now();
      try {
        const prevMessages: StoredMessage[] = JSON.parse(session.messagesJson);
        const outline: Array<{ question: string; sourceBasis: string }> = JSON.parse(
          session.outlineJson
        );
        const outlineSummary =
          outline.length > 0
            ? outline.map((o, i) => `${i + 1}. [${o.sourceBasis}] ${o.question}`).join('\n')
            : '围绕简历全栈架构、流式交互、数据库安全与代码边界进行追问。';

        const repoContext = session.repoContextJson
          ? JSON.parse(session.repoContextJson)
          : null;
        const sessionMeta = repoContext?.__sessionMeta || {};
        const interviewStyle: 'pragmatic' | 'balanced' | 'strict' =
          sessionMeta.interviewStyle === 'pragmatic'
            ? 'pragmatic'
            : sessionMeta.interviewStyle === 'balanced'
            ? 'balanced'
            : 'strict';
        const companyIntelBrief: string = sessionMeta.companyIntelBrief || '';
        const claimId: string | null = sessionMeta.claimId || null;
        const focusClaimText: string = sessionMeta.focusClaimText || '';
        const repoSummary =
          repoContext && repoContext.repoFullName
            ? `仓库 ${repoContext.repoFullName}，核心文件：${(repoContext.files || [])
                .map((f: { path: string }) => f.path)
                .join(', ')}`
            : '';

        const stageTyped =
          session.stage === 'coding' || session.stage === 'completed'
            ? session.stage
            : 'project_deep_dive';

        // 1. 先跑 LangGraph 状态图节点（后台评分官 Critic + 阶段路由节点）
        sendEvent('status', { label: '正在评估作答深度并组织下一层追问...' });
        const graphState = await prepareInterviewTurnWithLangGraph({
          targetRole: session.targetRole,
          stage: stageTyped,
          roundCount: session.roundCount,
          maxRounds: session.maxRounds,
          outlineSummary: sessionMeta.targetJd
            ? `${outlineSummary}\n\n【目标公司 JD 重点】\n${String(sessionMeta.targetJd).slice(0, 700)}`
            : outlineSummary,
          repoSummary,
          resumeSnapshot: session.resumeSnapshot,
          history: prevMessages.map((m) => ({ role: m.role, content: m.content })),
          latestUserMessage: body.message,
          codeContext: body.codeContext,
          interviewStyle,
          companyIntelBrief,
          focusClaimText,
          llmOverride: override,
        });

        const nextRound = session.roundCount + 1;
        const latestRadar: RadarScore =
          graphState.criticEval?.scores || JSON.parse(session.latestRadarJson);

        // 立刻把实时雷达分、多智能体协同指令、数字人情绪与动态评分门控状态推送给前端
        sendEvent('meta', {
          stage: graphState.nextStage,
          roundCount: nextRound,
          maxRounds: session.maxRounds,
          radar: latestRadar,
          avgScore: graphState.avgScore,
          codingGateScore: CODING_UNLOCK_SCORE,
          codingUnlocked: graphState.codingUnlocked,
          routeBranch: graphState.routeBranch,
          handoffMessage: graphState.handoffMessage,
          nextDirective: graphState.criticEval?.nextDirective || '',
          evidenceToCite: graphState.criticEval?.evidenceToCite || '',
          interviewerEmotion: graphState.criticEval?.interviewerEmotion || 'probing',
          criticSummary: graphState.criticEval?.summary || '',
          weakPoints: graphState.criticEval?.weakPoints || [],
          traces: graphState.traces,
        });

        // 2. 启动主面试官流式 SSE 输出（绑定 req.signal 支持前端 AbortController 实时中断停止扣费）
        const userMsg: StoredMessage = {
          role: 'user',
          content: body.message,
          timestamp: new Date().toISOString(),
        };
        const llmHistory = [...prevMessages, userMsg]
          .slice(-12)
          .map((m) => ({ role: m.role, content: m.content }));

        const interviewerRes = await streamInterviewerReply({
          system: graphState.interviewerPromptSystem,
          messages: llmHistory,
          signal: req.signal,
          override,
          onToken: (token) => {
            sendEvent('token', { text: token });
          },
        });

        const assistantMsg: StoredMessage = {
          role: 'assistant',
          content: interviewerRes.text,
          timestamp: new Date().toISOString(),
        };

        const updatedMessages = [...prevMessages, userMsg, assistantMsg];
        const prevRadarHistory = JSON.parse(session.radarHistoryJson);
        const updatedRadarHistory = [
          ...prevRadarHistory,
          {
            round: nextRound,
            scores: latestRadar,
            summary: graphState.criticEval?.summary || '',
          },
        ];

        const prevTraces: AgentTraceStep[] = JSON.parse(session.agentTraceJson);
        const updatedTraces = [
          ...prevTraces,
          ...graphState.traces,
          interviewerRes.trace,
        ].slice(-30);

        const totalTurnTokens = graphState.tokensUsed + interviewerRes.tokensUsed;
        const totalTurnLatency = Date.now() - started;
        const newAvgLatency =
          session.avgLatencyMs > 0
            ? Math.round((session.avgLatencyMs + totalTurnLatency) / 2)
            : totalTurnLatency;

        await prisma.interviewSession.update({
          where: { id: session.id },
          data: {
            stage: graphState.nextStage,
            roundCount: nextRound,
            messagesJson: JSON.stringify(updatedMessages),
            radarHistoryJson: JSON.stringify(updatedRadarHistory),
            latestRadarJson: JSON.stringify(latestRadar),
            agentTraceJson: JSON.stringify(updatedTraces),
            totalTokens: { increment: totalTurnTokens },
            avgLatencyMs: newAvgLatency,
          },
        });

        // 若当前为单点红灯防守突击模式，实时同步攻防状态到防穿帮账本
        let claimDefendedNow = false;
        if (claimId) {
          const passed = nextRound >= 2 && graphState.avgScore >= 72;
          claimDefendedNow = passed;
          await prisma.defenseClaim.updateMany({
            where: { id: claimId, userId: user.id },
            data: {
              status: passed ? 'defended' : 'shaky',
              practiceCount: { increment: 1 },
              lastPracticedAt: new Date(),
            },
          });
        }

        sendEvent('done', {
          stage: graphState.nextStage,
          roundCount: nextRound,
          latencyMs: totalTurnLatency,
          tokensUsed: totalTurnTokens,
          interviewerTrace: interviewerRes.trace,
          claimDefendedNow,
        });
      } catch (err) {
        if (req.signal.aborted) {
          sendEvent('aborted', { message: '已由前端 AbortController 实时中断生成' });
        } else {
          sendEvent('error', {
            message: err instanceof Error ? err.message : '流式对话发生异常',
          });
        }
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-cache, no-transform',
      connection: 'keep-alive',
    },
  });
}
