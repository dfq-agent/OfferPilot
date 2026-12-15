'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeft,
  Award,
  Bot,
  CheckCircle2,
  Code2,
  Download,
  FileCheck2,
  GitMerge,
  Loader2,
  Lock,
  MessageSquare,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  Star,
  Unlock,
  User,
} from 'lucide-react';
import { RadarPanel } from '@/components/RadarPanel';
import { CodeSandboxPanel, type ProblemDTO } from '@/components/CodeSandboxPanel';
import { DigitalHumanInterviewer } from '@/components/DigitalHumanInterviewer';
import { AgentCollaborationBus } from '@/components/AgentCollaborationBus';
import {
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

interface ChatMsg {
  role: 'user' | 'assistant';
  content: string;
  timestamp?: string;
}

interface RadarHistoryItem {
  round: number;
  scores: RadarScore;
  summary: string;
  routeBranch?: RouteBranch;
  avatarEmotion?: AvatarEmotion;
  nextDirective?: string;
  handoffs?: AgentHandoffMessage[];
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
  radarHistory: RadarHistoryItem[];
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

export default function InterviewRoomPage() {
  const params = useParams();
  const sessionId = String(params.id || '');

  const [session, setSession] = useState<SessionDetail | null>(null);
  const [problems, setProblems] = useState<ProblemDTO[]>([]);
  const [activeSlug, setActiveSlug] = useState('lru-cache');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Chat streaming & Multi-Agent collaboration states
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [statusLabel, setStatusLabel] = useState('');
  const [criticSummary, setCriticSummary] = useState('');
  const [weakPoints, setWeakPoints] = useState<string[]>([]);
  const [nextDirective, setNextDirective] = useState('');
  const [avatarEmotion, setAvatarEmotion] = useState<AvatarEmotion>('neutral');
  const [routeBranch, setRouteBranch] = useState<RouteBranch>('deep_dive_probe');
  const [handoffs, setHandoffs] = useState<AgentHandoffMessage[]>([]);
  const [liveCodingGate, setLiveCodingGate] = useState<CodingGateStatus | null>(null);
  const [showTraces, setShowTraces] = useState(false);
  const [finishing, setFinishing] = useState(false);

  // Feedback form states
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
        const loaded: SessionDetail = sData.session;
        setSession(loaded);
        if (loaded.activeProblemSlug) {
          setActiveSlug(loaded.activeProblemSlug);
        }
        const hist: RadarHistoryItem[] = loaded.radarHistory || [];
        const lastHist = hist.at(-1);
        if (lastHist?.summary) setCriticSummary(lastHist.summary);
        if (lastHist?.nextDirective) setNextDirective(lastHist.nextDirective);
        if (lastHist?.avatarEmotion) setAvatarEmotion(lastHist.avatarEmotion);
        if (lastHist?.routeBranch) setRouteBranch(lastHist.routeBranch);
        const restoredHandoffs = hist.flatMap((h) => h.handoffs || []);
        if (restoredHandoffs.length > 0) setHandoffs(restoredHandoffs);

        if (loaded.feedback) {
          setRelScore(loaded.feedback.relevanceScore);
          setFairScore(loaded.feedback.gradingFairness);
          setUseScore(loaded.feedback.usefulnessScore);
          setFbComment(loaded.feedback.comment || '');
          setFbSaved(true);
        }
      }
      if (pRes.ok) {
        setProblems(pData.problems || []);
      }
    } catch {
      setError('加载考场数据失败');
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

  const codingGate = useMemo<CodingGateStatus>(() => {
    if (!session) {
      return evaluateCodingGate({
        stage: 'project_deep_dive',
        roundCount: 0,
        radar: { depth: 60, principle: 60, edgeCase: 60, clarity: 60 },
      });
    }
    if (liveCodingGate && session.stage !== 'coding' && session.stage !== 'completed') {
      return liveCodingGate;
    }
    return evaluateCodingGate({
      stage: session.stage,
      roundCount: session.roundCount,
      radar: session.latestRadar,
    });
  }, [session, liveCodingGate]);

  const latestAssistantText = useMemo(() => {
    if (!session) return '';
    const last = [...session.messages].reverse().find((m) => m.role === 'assistant');
    return last?.content || '';
  }, [session]);

  const avgScore = useMemo(() => {
    if (!session) return 60;
    return computeRadarAverage(session.latestRadar);
  }, [session]);

  const sendMessage = async (text: string, codeContext?: string) => {
    if (!session || !text.trim() || streaming) return;
    setError('');
    setStreaming(true);
    setStatusLabel('后台 Critic 评分中 → LangGraph 条件门控判定...');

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

          if (eventName === 'status') {
            setStatusLabel(payload.label || '');
          } else if (eventName === 'meta') {
            setStatusLabel('数字人主面试官正在流式回复...');
            setCriticSummary(payload.criticSummary || '');
            setWeakPoints(payload.weakPoints || []);
            if (payload.nextDirective) setNextDirective(payload.nextDirective);
            if (payload.avatarEmotion) setAvatarEmotion(payload.avatarEmotion);
            if (payload.routeBranch) setRouteBranch(payload.routeBranch);
            if (payload.codingGate) setLiveCodingGate(payload.codingGate);
            if (Array.isArray(payload.handoffs) && payload.handoffs.length > 0) {
              setHandoffs((prev) => [...prev, ...payload.handoffs].slice(-20));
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
      if ((err as Error).name === 'AbortError') {
        setStatusLabel('已通过 AbortController 实时中断生成');
      } else {
        setError(err instanceof Error ? err.message : '发送失败');
      }
    } finally {
      setStreaming(false);
      abortRef.current = null;
      setTimeout(() => setStatusLabel(''), 1800);
    }
  };

  const handleStopStream = () => {
    abortRef.current?.abort();
  };

  const handleSwitchToCoding = async () => {
    if (!session) return;
    await fetch(`/api/interview/${session.id}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ stage: 'coding', activeProblemSlug: activeSlug }),
    });
    setSession((prev) => (prev ? { ...prev, stage: 'coding' } : prev));
    setRouteBranch('coding_review');
    setHandoffs((prev) => [
      ...prev,
      {
        from: '用户 / 练习模式',
        to: '代码手撕考场',
        intent: 'gate_pass',
        message: '已手动解锁代码沙箱考场（跳过 70 分自动门控，方便自练或现场演示）',
        timestamp: new Date().toISOString(),
      },
    ]);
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
        setHandoffs((prev) => [
          ...prev,
          {
            from: '复盘教练 Coach',
            to: '简历优化引擎',
            intent: 'evidence',
            message: '复盘报告已生成，已基于面中薄弱点反推出简历回补建议，形成双向闭环！',
            timestamp: new Date().toISOString(),
          },
        ]);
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
      `- 雷达评分：技术深度 ${session.latestRadar.depth} / 原理 ${session.latestRadar.principle} / 边界 ${session.latestRadar.edgeCase} / 表达 ${session.latestRadar.clarity}`,
      `\n## 核心亮点\n${r.strengths.map((s) => `- ${s}`).join('\n')}`,
      `\n## 主要薄弱项\n${r.weaknesses.map((w) => `- ${w}`).join('\n')}`,
      ...(r.resumePatchTips?.length
        ? [`\n## 复盘教练反向回补简历建议\n${r.resumePatchTips.map((t) => `- ${t}`).join('\n')}`]
        : []),
      `\n## 逐题复盘与高分参考\n${r.questionReviews
        .map(
          (q, i) =>
            `### ${i + 1}. ${q.topic}\n- **你的表现**：${q.candidatePerformance}\n- **高分参考思路**：${q.idealAnswer}`
        )
        .join('\n\n')}`,
      `\n## 未来 7 天提分计划\n${r.studyPlan7Days.map((s) => `- ${s}`).join('\n')}`,
    ].join('\n');

    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `offerpilot-report-${session.id.slice(0, 6)}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return (
      <div className="flex min-h-[420px] items-center justify-center gap-2 text-sm text-slate-500">
        <Loader2 className="h-5 w-5 animate-spin text-blue-600" />
        正在初始化数字人面试考场与多智能体总线...
      </div>
    );
  }

  if (!session) {
    return (
      <div className="studio-card rounded-2xl p-8 text-center">
        <p className="text-sm text-rose-700">{error || '未找到该面试会话'}</p>
        <Link href="/" className="mt-4 inline-block text-sm font-semibold text-blue-600 underline">
          返回首页重新开始
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Top Studio Control Header */}
      <div className="studio-card flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3.5">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 transition hover:border-slate-300 hover:text-slate-950"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <h1 className="text-sm font-extrabold tracking-tight text-slate-950">
              {session.title}
            </h1>
            <div className="mt-1 flex flex-wrap items-center gap-1.5">
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                  session.stage === 'project_deep_dive'
                    ? 'bg-slate-950 text-white'
                    : 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                }`}
              >
                ① 项目深挖 ({session.roundCount}/{session.maxRounds}轮)
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                  codingGate.unlocked
                    ? 'bg-emerald-600 text-white'
                    : 'bg-amber-50 text-amber-800 ring-1 ring-amber-200'
                }`}
              >
                {codingGate.unlocked ? (
                  <Unlock className="h-3 w-3" />
                ) : (
                  <Lock className="h-3 w-3" />
                )}
                评分门控 {codingGate.avgScore}/{codingGate.minScore}
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                  session.stage === 'coding'
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-100 text-slate-500'
                }`}
              >
                ② 代码手撕沙箱
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                  session.stage === 'completed'
                    ? 'bg-violet-600 text-white'
                    : 'bg-slate-100 text-slate-500'
                }`}
              >
                ③ 复盘回补闭环
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowTraces((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50/80 px-3 py-1.5 text-xs font-semibold text-indigo-800 transition hover:bg-indigo-100"
          >
            <GitMerge className="h-3.5 w-3.5" />
            底层执行日志 ({session.agentTrace.length})
          </button>

          {!codingGate.unlocked && session.stage === 'project_deep_dive' && (
            <button
              type="button"
              onClick={handleSwitchToCoding}
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 transition hover:bg-amber-100"
              title="默认需满 2 轮且均分 ≥ 70 自动解锁；点击可手动切入练习/演示代码沙箱"
            >
              <Code2 className="h-3.5 w-3.5" />
              手动解锁代码关
            </button>
          )}

          {session.stage !== 'completed' && (
            <button
              type="button"
              disabled={finishing}
              onClick={handleFinishInterview}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-950 px-3.5 py-1.5 text-xs font-bold text-white shadow-xs transition hover:bg-blue-700 disabled:opacity-50"
            >
              {finishing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <FileCheck2 className="h-3.5 w-3.5" />
              )}
              结束面试 · 生成复盘报告
            </button>
          )}
        </div>
      </div>

      {/* Collapsible Low-Level LangGraph Trace Inspector */}
      {showTraces && (
        <div className="animate-fade-up rounded-2xl border border-indigo-200/80 bg-indigo-50/40 p-4">
          <h3 className="mb-2 text-xs font-bold text-indigo-950">
            LangGraph 节点完整执行耗时轨迹（答辩可随时展开佐证真实多智能体调度）
          </h3>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {session.agentTrace.map((t, i) => (
              <div
                key={i}
                className="rounded-xl border border-indigo-100 bg-white px-3 py-2 text-[11px] shadow-2xs"
              >
                <div className="flex items-center justify-between font-bold text-indigo-700">
                  <span>{t.roleLabel}</span>
                  <span className="tabular-nums font-mono text-slate-400">{t.durationMs}ms</span>
                </div>
                <p className="mt-0.5 text-slate-600">{t.detail}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700">
          {error}
        </div>
      )}

      {/* Main Split-Screen Digital Human & Multi-Agent Arena */}
      <div className="grid gap-4 lg:grid-cols-12">
        {/* Left Column: Digital Human Interviewer Stage + Streaming Conversation */}
        <div className="flex flex-col gap-4 lg:col-span-6">
          <DigitalHumanInterviewer
            targetRole={session.targetRole}
            latestAssistantText={latestAssistantText}
            streaming={streaming}
            emotion={avatarEmotion}
            avgScore={avgScore}
            criticSummary={criticSummary}
            nextDirective={nextDirective}
          />

          <div className="studio-card flex h-[540px] flex-col overflow-hidden rounded-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/70 px-4 py-3">
              <div className="flex items-center gap-2">
                <MessageSquare className="h-4 w-4 text-blue-600" />
                <h2 className="text-xs font-bold text-slate-900">
                  主面试官 Agent · SSE 实时对话记录
                </h2>
              </div>
              {statusLabel && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  {statusLabel}
                </span>
              )}
            </div>

            <div className="flex-1 space-y-3.5 overflow-y-auto p-4">
              {session.messages.map((m, idx) => (
                <div
                  key={idx}
                  className={`flex gap-2.5 ${
                    m.role === 'user' ? 'flex-row-reverse' : 'flex-row'
                  }`}
                >
                  <div
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl shadow-2xs ${
                      m.role === 'user'
                        ? 'bg-slate-950 text-white'
                        : 'bg-gradient-to-br from-blue-600 to-indigo-600 text-white'
                    }`}
                  >
                    {m.role === 'user' ? (
                      <User className="h-4 w-4" />
                    ) : (
                      <Bot className="h-4 w-4" />
                    )}
                  </div>
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-3 text-xs leading-relaxed whitespace-pre-wrap ${
                      m.role === 'user'
                        ? 'bg-slate-950 text-slate-50 shadow-xs'
                        : 'border border-slate-200/80 bg-slate-50/90 text-slate-800'
                    }`}
                  >
                    {m.content || (streaming && idx === session.messages.length - 1 ? '思考中...' : '')}
                  </div>
                </div>
              ))}
              <div ref={chatEndRef} />
            </div>

            {/* Input Area */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendMessage(input);
              }}
              className="border-t border-slate-100 bg-white p-3"
            >
              {!streaming && session.stage !== 'completed' && (
                <div className="mb-2 flex flex-wrap gap-1.5">
                  {[
                    '请给我一个小提示，我想顺着底层原理再梳理一下',
                    '我补充一下异常超时兜底与并发边界方案，看看能否达到 70 分解锁代码关',
                    '请针对我简历里新改写的亮点继续深挖追问',
                  ].map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => sendMessage(chip)}
                      className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[10.5px] font-medium text-slate-600 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
                    >
                      {chip}
                    </button>
                  ))}
                </div>
              )}

              <div className="flex gap-2">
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
                  placeholder="输入你的技术回答（Enter 发送，Shift+Enter 换行；讲清底层原理与边界兜底，均分 ≥70 且满 2 轮自动解锁代码手撕关）..."
                  className="flex-1 resize-none rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2 text-xs outline-none transition focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-500/15"
                  disabled={streaming}
                />
                {streaming ? (
                  <button
                    type="button"
                    onClick={handleStopStream}
                    className="inline-flex items-center gap-1 rounded-xl bg-rose-600 px-3.5 text-xs font-bold text-white shadow-xs transition hover:bg-rose-700"
                  >
                    <Square className="h-3.5 w-3.5 fill-current" />
                    停止生成
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={!input.trim()}
                    className="inline-flex items-center gap-1 rounded-xl bg-slate-950 px-4 text-xs font-bold text-white shadow-xs transition hover:bg-blue-600 disabled:opacity-45"
                  >
                    <Send className="h-3.5 w-3.5" />
                    发送
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>

        {/* Right Column: Live Multi-Agent Collaboration Bus + Radar + Score-Gated Code Sandbox */}
        <div className="space-y-4 lg:col-span-6">
          <AgentCollaborationBus
            stage={session.stage}
            streaming={streaming}
            routeBranch={routeBranch}
            codingGate={codingGate}
            handoffs={handoffs}
          />

          <RadarPanel
            radar={session.latestRadar}
            criticSummary={criticSummary}
            weakPoints={weakPoints}
            roundCount={session.roundCount}
            codingGate={codingGate}
          />

          <CodeSandboxPanel
            problems={problems}
            activeSlug={activeSlug}
            onSelectSlug={(slug) => setActiveSlug(slug)}
            sessionId={session.id}
            compact
            lockedByGate={!codingGate.unlocked}
            codingGate={codingGate}
            onManualUnlock={handleSwitchToCoding}
            onSendResultToInterviewer={(promptText, codeCtx) =>
              sendMessage(promptText, codeCtx)
            }
          />
        </div>
      </div>

      {/* Debrief Coach Report (with Reverse Resume Patch Tips) & 10-Second Feedback */}
      {session.debriefReport && (
        <section className="studio-card animate-fade-up grid gap-6 rounded-2xl p-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-950 text-white shadow-sm">
                  <Award className="h-6 w-6 text-blue-400" />
                </div>
                <div>
                  <h2 className="text-lg font-extrabold tracking-tight text-slate-950">
                    复盘教练 Agent · 本场综合评估报告（{session.debriefReport.overallScore} 分）
                  </h2>
                  <p className="text-xs text-slate-600">{session.debriefReport.verdict}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleExportMarkdown}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 shadow-2xs transition hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5" />
                导出 Markdown 报告
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/60 p-3.5">
                <h4 className="mb-1.5 text-xs font-bold text-emerald-900">本场亮点</h4>
                <ul className="space-y-1 text-xs text-emerald-950">
                  {session.debriefReport.strengths.map((s, i) => (
                    <li key={i}>• {s}</li>
                  ))}
                </ul>
              </div>
              <div className="rounded-xl border border-rose-200/80 bg-rose-50/60 p-3.5">
                <h4 className="mb-1.5 text-xs font-bold text-rose-900">暴露出的薄弱项</h4>
                <ul className="space-y-1 text-xs text-rose-950">
                  {session.debriefReport.weaknesses.map((w, i) => (
                    <li key={i}>• {w}</li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Coach -> Resume Reverse Feedback Loop */}
            {session.debriefReport.resumePatchTips &&
              session.debriefReport.resumePatchTips.length > 0 && (
                <div className="rounded-xl border border-violet-200 bg-violet-50/60 p-4">
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <h4 className="inline-flex items-center gap-1.5 text-xs font-bold text-violet-950">
                      <Sparkles className="h-4 w-4 text-violet-600" />
                      多智能体双向闭环 · 复盘教练反推简历回补建议
                    </h4>
                    <Link
                      href="/"
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-violet-700 hover:underline"
                    >
                      <RotateCcw className="h-3 w-3" />
                      回到简历页修改
                    </Link>
                  </div>
                  <ul className="space-y-1.5 text-xs leading-relaxed text-violet-950/90">
                    {session.debriefReport.resumePatchTips.map((tip, i) => (
                      <li key={i}>• {tip}</li>
                    ))}
                  </ul>
                </div>
              )}

            <div className="space-y-2.5">
              <h4 className="text-xs font-bold text-slate-900">逐题复盘与高分参考答法</h4>
              {session.debriefReport.questionReviews.map((qr, i) => (
                <div
                  key={i}
                  className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 text-xs"
                >
                  <div className="font-bold text-slate-950">
                    {i + 1}. {qr.topic}
                  </div>
                  <p className="mt-1 text-slate-600">
                    <span className="font-semibold text-slate-800">你的表现：</span>
                    {qr.candidatePerformance}
                  </p>
                  <p className="mt-1 text-blue-950">
                    <span className="font-semibold text-blue-700">高分参考思路：</span>
                    {qr.idealAnswer}
                  </p>
                </div>
              ))}
            </div>

            <div className="rounded-xl border border-indigo-200/80 bg-indigo-50/50 p-3.5">
              <h4 className="mb-1.5 text-xs font-bold text-indigo-950">未来 7 天针对性提分计划</h4>
              <ul className="space-y-1 text-xs text-indigo-950/90">
                {session.debriefReport.studyPlan7Days.map((p, i) => (
                  <li key={i}>• {p}</li>
                ))}
              </ul>
            </div>
          </div>

          {/* 10-Second Real User Feedback Card */}
          <form
            onSubmit={handleSubmitFeedback}
            className="flex flex-col justify-between rounded-2xl border border-teal-200/90 bg-teal-50/45 p-5 lg:col-span-4"
          >
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <Star className="h-5 w-5 text-amber-500" />
                <div>
                  <h3 className="text-sm font-bold text-slate-950">10 秒真实同学试用反馈</h3>
                  <p className="text-[11px] text-slate-500">
                    您的评价将实时汇总至「实证评测看板」用于毕设量化分析
                  </p>
                </div>
              </div>

              {[
                { label: '题目贴合简历与源码程度', val: relScore, set: setRelScore },
                { label: '评分门控与雷达打分认可度', val: fairScore, set: setFairScore },
                { label: '数字人与整体模拟面实用性', val: useScore, set: setUseScore },
              ].map((row) => (
                <div key={row.label}>
                  <div className="mb-1 flex justify-between text-xs font-medium text-slate-700">
                    <span>{row.label}</span>
                    <span className="tabular-nums font-bold text-teal-700">{row.val} / 5</span>
                  </div>
                  <div className="flex gap-1.5">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => row.set(n)}
                        className={`flex-1 rounded-lg py-1.5 text-xs font-bold transition ${
                          row.val >= n
                            ? 'bg-teal-600 text-white shadow-2xs'
                            : 'border border-slate-200 bg-white text-slate-500 hover:border-teal-300'
                        }`}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                </div>
              ))}

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  一句真实吐槽或改进建议（选填）
                </label>
                <textarea
                  rows={3}
                  value={fbComment}
                  onChange={(e) => setFbComment(e.target.value)}
                  placeholder="例如：数字人面试官和评分门控很逼真，代码沙箱报错也很清晰..."
                  className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-xs outline-none focus:border-teal-500"
                />
              </div>
            </div>

            <div className="mt-4">
              {fbSaved && (
                <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                  <CheckCircle2 className="h-4 w-4" />
                  反馈已入库！可在顶部「实证评测看板」查看统计。
                </div>
              )}
              <button
                type="submit"
                className="w-full rounded-xl bg-teal-600 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-teal-700"
              >
                {fbSaved ? '更新我的反馈评分' : '提交 10 秒反馈'}
              </button>
            </div>
          </form>
        </section>
      )}
    </div>
  );
}
