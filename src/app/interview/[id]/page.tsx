'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  FileCheck2,
  Loader2,
  PanelRightOpen,
  Send,
  Square,
  Star,
} from 'lucide-react';
import { RadarPanel } from '@/components/RadarPanel';
import { CodeSandboxPanel, type ProblemDTO } from '@/components/CodeSandboxPanel';
import { InterviewerVideoFrame } from '@/components/InterviewerVideoFrame';
import { InterviewerInspectorDrawer } from '@/components/InterviewerInspectorDrawer';
import type { AvatarEmotion } from '@/components/DigitalHumanStage';
import type {
  AgentTraceStep,
  DebriefReport,
  RadarScore,
} from '@/lib/agents/interview-graph';

interface ChatMsg {
  role: 'user' | 'assistant';
  content: string;
  timestamp?: string;
}

interface SessionDetail {
  id: string;
  title: string;
  targetRole: string;
  stage: 'project_deep_dive' | 'coding' | 'completed';
  roundCount: number;
  maxRounds: number;
  messages: ChatMsg[];
  latestRadar: RadarScore;
  radarHistory: Array<{ round: number; scores: RadarScore; summary: string }>;
  agentTrace: AgentTraceStep[];
  debriefReport: DebriefReport | null;
  activeProblemSlug: string | null;
  feedback: {
    relevanceScore: number;
    gradingFairness: number;
    usefulnessScore: number;
    comment: string;
  } | null;
}

/** 轻量渲染 **加粗** 文本，避免聊天框里裸露难看的星号 */
function renderFormattedText(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={idx} className="font-semibold text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export default function InterviewRoomPage() {
  const params = useParams();
  const sessionId = String(params.id || '');

  const [session, setSession] = useState<SessionDetail | null>(null);
  const [problems, setProblems] = useState<ProblemDTO[]>([]);
  const [activeSlug, setActiveSlug] = useState('lru-cache');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // 对话与后台多智能体状态（默认不打扰候选人，收纳在右侧「考官后台」抽屉里）
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [criticSummary, setCriticSummary] = useState('');
  const [weakPoints, setWeakPoints] = useState<string[]>([]);
  const [avatarEmotion, setAvatarEmotion] = useState<AvatarEmotion>('probing');
  const [nextDirective, setNextDirective] = useState('');
  const [evidenceToCite, setEvidenceToCite] = useState('');
  const [routeBranch, setRouteBranch] = useState('');
  const [handoffMessage, setHandoffMessage] = useState('');
  const [stageNotice, setStageNotice] = useState('');
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [finishing, setFinishing] = useState(false);

  // 面后 10 秒反馈
  const [relScore, setRelScore] = useState(5);
  const [fairScore, setFairScore] = useState(5);
  const [useScore, setUseScore] = useState(5);
  const [fbComment, setFbComment] = useState('');
  const [fbSaved, setFbSaved] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const [sRes, pRes] = await Promise.all([
        fetch(`/api/interview/${sessionId}`),
        fetch('/api/problems'),
      ]);
      const sData = await sRes.json();
      const pData = await pRes.json();
      if (!sRes.ok) {
        setError(sData.error || '加载面试会话失败');
      } else {
        setSession(sData.session);
        if (sData.session.activeProblemSlug) {
          setActiveSlug(sData.session.activeProblemSlug);
        }
        const lastHist = sData.session.radarHistory?.at(-1);
        if (lastHist?.summary) setCriticSummary(lastHist.summary);
        if (sData.session.feedback) {
          setRelScore(sData.session.feedback.relevanceScore);
          setFairScore(sData.session.feedback.gradingFairness);
          setUseScore(sData.session.feedback.usefulnessScore);
          setFbComment(sData.session.feedback.comment || '');
          setFbSaved(true);
        }
      }
      if (pRes.ok) setProblems(pData.problems || []);
    } catch {
      setError('加载面试室失败');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (sessionId) loadData();
  }, [sessionId]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [session?.messages?.length, streaming]);

  const sendMessage = async (text: string, codeContext?: string) => {
    if (!session || !text.trim() || streaming) return;
    setError('');
    setStreaming(true);
    setThinking(true);

    const prevStage = session.stage;
    const userMsg: ChatMsg = {
      role: 'user',
      content: text.trim(),
      timestamp: new Date().toISOString(),
    };
    const placeholderAssistant: ChatMsg = {
      role: 'assistant',
      content: '',
      timestamp: new Date().toISOString(),
    };

    setSession((prev) =>
      prev ? { ...prev, messages: [...prev.messages, userMsg, placeholderAssistant] } : prev
    );
    setInput('');

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await fetch(`/api/interview/${session.id}/chat`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ message: text.trim(), codeContext }),
        signal: controller.signal,
      });

      if (!res.ok || !res.body) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || `HTTP ${res.status}`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const blocks = buffer.split('\n\n');
        buffer = blocks.pop() || '';

        for (const block of blocks) {
          const lines = block.split('\n');
          let eventName = 'message';
          let dataStr = '';
          for (const line of lines) {
            if (line.startsWith('event:')) eventName = line.slice(6).trim();
            if (line.startsWith('data:')) dataStr += line.slice(5).trim();
          }
          if (!dataStr) continue;
          const payload = JSON.parse(dataStr);

          if (eventName === 'meta') {
            setThinking(false);
            setCriticSummary(payload.criticSummary || '');
            setWeakPoints(payload.weakPoints || []);
            if (payload.interviewerEmotion) setAvatarEmotion(payload.interviewerEmotion);
            if (payload.nextDirective) setNextDirective(payload.nextDirective);
            if (payload.evidenceToCite) setEvidenceToCite(payload.evidenceToCite);
            if (payload.routeBranch) setRouteBranch(payload.routeBranch);
            if (payload.handoffMessage) setHandoffMessage(payload.handoffMessage);

            if (prevStage === 'project_deep_dive' && payload.stage === 'coding') {
              setStageNotice('项目深挖已通过评估，面试官已为你开启现场编程环节');
            }

            setSession((prev) =>
              prev
                ? {
                    ...prev,
                    stage: payload.stage,
                    roundCount: payload.roundCount,
                    latestRadar: payload.radar,
                    agentTrace: [...prev.agentTrace, ...(payload.traces || [])],
                  }
                : prev
            );
          } else if (eventName === 'token') {
            setThinking(false);
            const chunk = String(payload.text || '');
            setSession((prev) => {
              if (!prev) return prev;
              const msgs = [...prev.messages];
              const lastIdx = msgs.length - 1;
              if (lastIdx >= 0 && msgs[lastIdx].role === 'assistant') {
                msgs[lastIdx] = {
                  ...msgs[lastIdx],
                  content: msgs[lastIdx].content + chunk,
                };
              }
              return { ...prev, messages: msgs };
            });
          } else if (eventName === 'done') {
            if (payload.interviewerTrace) {
              setSession((prev) =>
                prev
                  ? { ...prev, agentTrace: [...prev.agentTrace, payload.interviewerTrace] }
                  : prev
              );
            }
          } else if (eventName === 'error') {
            setError(payload.message || '面试官回复异常');
          }
        }
      }
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        setError(err instanceof Error ? err.message : '发送失败');
      }
    } finally {
      setStreaming(false);
      setThinking(false);
      abortRef.current = null;
    }
  };

  const handleStopStream = () => {
    abortRef.current?.abort();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  };

  const handleManualUnlockCoding = async () => {
    if (!session) return;
    await fetch(`/api/interview/${session.id}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ stage: 'coding', activeProblemSlug: activeSlug }),
    });
    setStageNotice('已切入在线编程环节，可在右侧完成代码并运行隐藏测试用例');
    setSession((prev) => (prev ? { ...prev, stage: 'coding' } : prev));
  };

  const handleFinishInterview = async () => {
    if (!session || finishing) return;
    setFinishing(true);
    setError('');
    try {
      const res = await fetch(`/api/interview/${session.id}/finish`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || '生成复盘报告失败');
      } else {
        setSession((prev) =>
          prev
            ? {
                ...prev,
                stage: 'completed',
                debriefReport: data.report,
                agentTrace: data.trace ? [...prev.agentTrace, data.trace] : prev.agentTrace,
              }
            : prev
        );
      }
    } finally {
      setFinishing(false);
    }
  };

  const handleSubmitFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session) return;
    const res = await fetch(`/api/interview/${session.id}/feedback`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        relevanceScore: relScore,
        gradingFairness: fairScore,
        usefulnessScore: useScore,
        comment: fbComment,
      }),
    });
    if (res.ok) setFbSaved(true);
  };

  const handleExportMarkdown = () => {
    if (!session || !session.debriefReport) return;
    const r = session.debriefReport;
    const md = [
      `# OfferPilot 模拟面试复盘报告 — ${session.title}`,
      `- 综合得分：**${r.overallScore} / 100**`,
      `- 综合评估：${r.verdict}`,
      `- 四维评分：技术深度 ${session.latestRadar.depth} / 原理 ${session.latestRadar.principle} / 边界 ${session.latestRadar.edgeCase} / 表达 ${session.latestRadar.clarity}`,
      `\n## 本场亮点\n${r.strengths.map((s) => `- ${s}`).join('\n')}`,
      `\n## 主要薄弱项\n${r.weaknesses.map((w) => `- ${w}`).join('\n')}`,
      `\n## 逐题复盘与高分参考\n${r.questionReviews
        .map(
          (q, i) =>
            `### ${i + 1}. ${q.topic}\n- **你的表现**：${q.candidatePerformance}\n- **高分参考**：${q.idealAnswer}`
        )
        .join('\n\n')}`,
      `\n## 未来 7 天提分计划\n${r.studyPlan7Days.map((s) => `- ${s}`).join('\n')}`,
    ].join('\n');

    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `面试复盘报告-${session.id.slice(0, 6)}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return (
      <div className="flex min-h-[420px] items-center justify-center gap-2 text-sm text-zinc-500">
        <Loader2 className="h-4 w-4 animate-spin" />
        正在进入面试室...
      </div>
    );
  }

  if (!session) {
    return (
      <div className="minimal-card mx-auto max-w-lg rounded-2xl p-8 text-center">
        <p className="text-sm text-zinc-300">{error || '未找到该面试会话'}</p>
        <Link href="/" className="mt-4 inline-block text-xs text-zinc-400 underline hover:text-white">
          返回首页
        </Link>
      </div>
    );
  }

  const avgScore = Math.round(
    (session.latestRadar.depth +
      session.latestRadar.principle +
      session.latestRadar.edgeCase +
      session.latestRadar.clarity) /
      4
  );
  const codingUnlocked = session.stage === 'coding' || session.stage === 'completed';
  const latestAssistantContent =
    [...session.messages].reverse().find((m) => m.role === 'assistant')?.content || '';

  const stageTitle =
    session.stage === 'project_deep_dive'
      ? `第一环节 · 项目与原理问答（第 ${Math.min(session.roundCount + 1, session.maxRounds)}/${session.maxRounds} 轮）`
      : session.stage === 'coding'
      ? '第二环节 · 在线手撕代码'
      : '面试已结束 · 复盘评估报告';

  // 复用的极简对话流 + 输入栏（阶段一居中大画布、阶段二紧凑左侧栏共用）
  const renderConversationPane = (heightClass: string) => (
    <div className={`flex ${heightClass} flex-col`}>
      <div className="flex-1 space-y-5 overflow-y-auto px-1 py-4">
        {session.messages.map((m, idx) => (
          <div
            key={idx}
            className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
          >
            <span className="mb-1 px-1 text-[11px] text-zinc-500">
              {m.role === 'user' ? '你' : '面试官'}
            </span>
            <div
              className={`max-w-[88%] rounded-2xl px-4 py-3 text-[13.5px] leading-7 whitespace-pre-wrap ${
                m.role === 'user'
                  ? 'bg-zinc-100 text-zinc-950'
                  : 'border border-zinc-800/90 bg-[#141418] text-zinc-200'
              }`}
            >
              {m.content
                ? renderFormattedText(m.content)
                : streaming && idx === session.messages.length - 1
                ? '正在组织下一个问题...'
                : ''}
            </div>
          </div>
        ))}
        <div ref={chatEndRef} />
      </div>

      {/* 极简底部输入框 */}
      {session.stage !== 'completed' && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage(input);
          }}
          className="pt-2"
        >
          <div className="flex items-end gap-2 rounded-2xl border border-zinc-800 bg-[#111114] p-2 focus-within:border-zinc-600">
            <textarea
              rows={2}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  sendMessage(input);
                }
              }}
              placeholder={
                session.stage === 'coding'
                  ? '可以在这里讲解你的解题思路、时间/空间复杂度，或在右侧运行测试后一键发给面试官...'
                  : '像真实面试一样自然回答即可（回车发送，Shift+回车换行）...'
              }
              className="flex-1 resize-none bg-transparent px-2.5 py-1.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
              disabled={streaming}
            />
            {streaming ? (
              <button
                type="button"
                onClick={handleStopStream}
                className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-zinc-800 px-3.5 text-xs font-medium text-zinc-200 hover:bg-zinc-700"
              >
                <Square className="h-3 w-3 fill-current" />
                停止
              </button>
            ) : (
              <button
                type="submit"
                disabled={!input.trim()}
                className="minimal-btn-primary inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl px-4 text-xs font-semibold disabled:opacity-35"
              >
                <Send className="h-3.5 w-3.5" />
                发送
              </button>
            )}
          </div>
        </form>
      )}
    </div>
  );

  return (
    <div className="space-y-5 pb-16">
      {/* 极简顶部会议控制条 */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800/80 pb-4">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="minimal-btn-secondary rounded-lg p-1.5 text-zinc-400"
            title="返回简历诊断"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <h1 className="text-sm font-semibold text-white">{session.targetRole} · 模拟技术面</h1>
            <p className="mt-0.5 text-xs text-zinc-500">{stageTitle}</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setInspectorOpen(true)}
            className="minimal-btn-secondary inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium"
            title="打开后台监测抽屉（查看 Critic 雷达、多智能体协同与 70 分编程门控）"
          >
            <PanelRightOpen className="h-3.5 w-3.5 text-zinc-400" />
            考官后台
          </button>

          {session.stage !== 'completed' && (
            <button
              type="button"
              disabled={finishing}
              onClick={handleFinishInterview}
              className="minimal-btn-primary inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold disabled:opacity-50"
            >
              {finishing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <FileCheck2 className="h-3.5 w-3.5" />
              )}
              结束面试并复盘
            </button>
          )}
        </div>
      </div>

      {stageNotice && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-500/25 bg-emerald-500/[0.08] px-4 py-2.5 text-xs text-emerald-300">
          <span>{stageNotice}</span>
          <button
            type="button"
            onClick={() => setStageNotice('')}
            className="text-emerald-400/70 hover:text-emerald-200"
          >
            知道了
          </button>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-300">
          {error}
        </div>
      )}

      {/* ================================================================ */}
      {/* 场景一：真实视频技术面（纯净单栏沉浸态，不放雷达图、不放锁住的算法框） */}
      {/* ================================================================ */}
      {session.stage === 'project_deep_dive' && (
        <div className="mx-auto max-w-3xl space-y-4">
          <InterviewerVideoFrame
            targetRole={session.targetRole}
            emotion={avatarEmotion}
            speaking={streaming && !thinking}
            thinking={thinking}
            latestSpeechText={latestAssistantContent}
          />
          {renderConversationPane('h-[calc(100vh-400px)] min-h-[380px]')}
        </div>
      )}

      {/* ================================================================ */}
      {/* 场景二：评分达标解锁 → 真实在线编程面试双栏（牛客/飞书一面体验）    */}
      {/* ================================================================ */}
      {session.stage === 'coding' && (
        <div className="grid gap-5 lg:grid-cols-12">
          <div className="flex flex-col gap-3 lg:col-span-5">
            <InterviewerVideoFrame
              targetRole={session.targetRole}
              emotion={avatarEmotion}
              speaking={streaming && !thinking}
              thinking={thinking}
              latestSpeechText={latestAssistantContent}
              compact
            />
            {renderConversationPane('h-[600px]')}
          </div>

          <div className="lg:col-span-7">
            <CodeSandboxPanel
              problems={problems}
              activeSlug={activeSlug}
              onSelectSlug={(slug) => setActiveSlug(slug)}
              sessionId={session.id}
              onSendResultToInterviewer={(promptText, codeCtx) =>
                sendMessage(promptText, codeCtx)
              }
            />
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* 场景三：面试结束 → 完整复盘报告与四维能力雷达图（面后才看评估！）   */}
      {/* ================================================================ */}
      {session.stage === 'completed' && session.debriefReport && (
        <div className="mx-auto max-w-5xl space-y-6">
          {/* 顶部综合评分 + 雷达图 */}
          <div className="grid gap-5 lg:grid-cols-12">
            <div className="minimal-card flex flex-col justify-between rounded-2xl p-6 lg:col-span-7">
              <div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-medium text-zinc-400">本场面试综合评估</span>
                  <button
                    type="button"
                    onClick={handleExportMarkdown}
                    className="minimal-btn-secondary inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium"
                  >
                    <Download className="h-3.5 w-3.5" />
                    导出复盘报告
                  </button>
                </div>
                <div className="mt-4 flex items-baseline gap-2">
                  <span className="font-mono text-5xl font-bold tracking-tight text-white">
                    {session.debriefReport.overallScore}
                  </span>
                  <span className="text-sm text-zinc-500">/ 100</span>
                </div>
                <p className="mt-3 text-sm leading-relaxed text-zinc-300">
                  {session.debriefReport.verdict}
                </p>
              </div>

              <div className="mt-6 grid gap-3 border-t border-zinc-800 pt-5 sm:grid-cols-2">
                <div>
                  <div className="mb-2 text-xs font-medium text-emerald-400">本场亮点</div>
                  <ul className="space-y-1.5 text-xs leading-relaxed text-zinc-300">
                    {session.debriefReport.strengths.map((s, i) => (
                      <li key={i}>· {s}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <div className="mb-2 text-xs font-medium text-amber-400">待加强短板</div>
                  <ul className="space-y-1.5 text-xs leading-relaxed text-zinc-300">
                    {session.debriefReport.weaknesses.map((w, i) => (
                      <li key={i}>· {w}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>

            <div className="lg:col-span-5">
              <RadarPanel
                radar={session.latestRadar}
                criticSummary={criticSummary}
                weakPoints={weakPoints}
                roundCount={session.roundCount}
              />
            </div>
          </div>

          {/* 逐题复盘与 7 天提分计划 */}
          <div className="grid gap-5 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-8">
              <div className="minimal-card space-y-3 rounded-2xl p-6">
                <h2 className="text-sm font-semibold text-white">逐题复盘与高分参考思路</h2>
                {session.debriefReport.questionReviews.map((qr, i) => (
                  <div
                    key={i}
                    className="rounded-xl border border-zinc-800/80 bg-zinc-950/60 p-4 text-xs leading-relaxed"
                  >
                    <div className="font-semibold text-zinc-100">
                      {i + 1}. {qr.topic}
                    </div>
                    <p className="mt-1.5 text-zinc-400">
                      <span className="text-zinc-300">你的作答：</span>
                      {qr.candidatePerformance}
                    </p>
                    <p className="mt-1.5 text-zinc-200">
                      <span className="font-medium text-white">高分思路：</span>
                      {qr.idealAnswer}
                    </p>
                  </div>
                ))}
              </div>

              <div className="minimal-card rounded-2xl p-6">
                <h2 className="mb-3 text-sm font-semibold text-white">未来 7 天针对性提分计划</h2>
                <ul className="space-y-2 text-xs leading-relaxed text-zinc-300">
                  {session.debriefReport.studyPlan7Days.map((p, i) => (
                    <li key={i}>· {p}</li>
                  ))}
                </ul>
              </div>
            </div>

            {/* 10 秒反馈 */}
            <form
              onSubmit={handleSubmitFeedback}
              className="minimal-card flex flex-col justify-between rounded-2xl p-5 lg:col-span-4"
            >
              <div className="space-y-4">
                <div className="flex items-center gap-2">
                  <Star className="h-4 w-4 text-zinc-300" />
                  <div>
                    <h3 className="text-sm font-semibold text-white">10 秒试用反馈</h3>
                    <p className="text-[11px] text-zinc-500">真实评价将计入评测看板</p>
                  </div>
                </div>

                {[
                  { label: '提问贴合简历程度', val: relScore, set: setRelScore },
                  { label: '评分与反馈认可度', val: fairScore, set: setFairScore },
                  { label: '整体求职实用性', val: useScore, set: setUseScore },
                ].map((row) => (
                  <div key={row.label}>
                    <div className="mb-1.5 flex justify-between text-xs text-zinc-300">
                      <span>{row.label}</span>
                      <span className="font-mono text-zinc-200">{row.val} / 5</span>
                    </div>
                    <div className="flex gap-1.5">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => row.set(n)}
                          className={`flex-1 rounded-lg py-1.5 font-mono text-xs font-medium transition ${
                            row.val >= n
                              ? 'bg-zinc-100 text-zinc-950'
                              : 'border border-zinc-800 bg-zinc-950 text-zinc-500'
                          }`}
                        >
                          {n}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}

                <div>
                  <label className="mb-1 block text-xs text-zinc-400">改进建议（选填）</label>
                  <textarea
                    rows={3}
                    value={fbComment}
                    onChange={(e) => setFbComment(e.target.value)}
                    placeholder="哪里让你觉得最真实或还需要改进？"
                    className="minimal-input w-full rounded-xl p-2.5 text-xs"
                  />
                </div>
              </div>

              <div className="mt-4">
                {fbSaved && (
                  <div className="mb-2 flex items-center gap-1.5 text-xs text-emerald-400">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    反馈已保存
                  </div>
                )}
                <button
                  type="submit"
                  className="minimal-btn-primary w-full rounded-xl py-2.5 text-xs font-semibold"
                >
                  {fbSaved ? '更新反馈' : '提交反馈'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 右侧滑出抽屉：考官后台视角（平时收起，答辩展示多智能体与 70 分门控时一键滑出） */}
      <InterviewerInspectorDrawer
        open={inspectorOpen}
        onClose={() => setInspectorOpen(false)}
        radar={session.latestRadar}
        avgScore={avgScore}
        roundCount={session.roundCount}
        maxRounds={session.maxRounds}
        codingUnlocked={codingUnlocked}
        criticSummary={criticSummary}
        weakPoints={weakPoints}
        routeBranch={routeBranch}
        handoffMessage={handoffMessage}
        nextDirective={nextDirective}
        evidenceToCite={evidenceToCite}
        traces={session.agentTrace}
        onManualUnlockCoding={handleManualUnlockCoding}
      />
    </div>
  );
}
