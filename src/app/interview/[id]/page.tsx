'use client';

import React, { useEffect, useRef, useState } from 'react';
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
  MessageSquare,
  Send,
  Square,
  Star,
  User,
} from 'lucide-react';
import { RadarPanel } from '@/components/RadarPanel';
import { CodeSandboxPanel, type ProblemDTO } from '@/components/CodeSandboxPanel';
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

export default function InterviewRoomPage() {
  const params = useParams();
  const sessionId = String(params.id || '');

  const [session, setSession] = useState<SessionDetail | null>(null);
  const [problems, setProblems] = useState<ProblemDTO[]>([]);
  const [activeSlug, setActiveSlug] = useState('flat-to-tree');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Chat streaming states
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [statusLabel, setStatusLabel] = useState('');
  const [criticSummary, setCriticSummary] = useState('');
  const [weakPoints, setWeakPoints] = useState<string[]>([]);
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

  const sendMessage = async (text: string, codeContext?: string) => {
    if (!session || !text.trim() || streaming) return;
    setError('');
    setStreaming(true);
    setStatusLabel('LangGraph 正在调度后台评分官与主面试官...');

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
            setStatusLabel('主面试官流式回复中...');
            setCriticSummary(payload.criticSummary || '');
            setWeakPoints(payload.weakPoints || []);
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
      `- 雷达评分：技术深度 ${session.latestRadar.depth} / 原理 ${session.latestRadar.principle} / 边界 ${session.latestRadar.edgeCase} / 表达 ${session.latestRadar.clarity}`,
      `\n## 核心亮点\n${r.strengths.map((s) => `- ${s}`).join('\n')}`,
      `\n## 主要薄弱项\n${r.weaknesses.map((w) => `- ${w}`).join('\n')}`,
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
        正在加载全真模拟面试考场...
      </div>
    );
  }

  if (!session) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-white p-8 text-center">
        <p className="text-sm text-rose-700">{error || '未找到该面试会话'}</p>
        <Link href="/" className="mt-4 inline-block text-sm font-semibold text-blue-600 underline">
          返回首页重新开始
        </Link>
      </div>
    );
  }

  const stageSteps = [
    { id: 'project_deep_dive', label: `① 项目深挖 (${session.roundCount}/${session.maxRounds}轮)` },
    { id: 'coding', label: '② 代码手撕沙箱' },
    { id: 'completed', label: '③ 复盘报告与反馈' },
  ];

  return (
    <div className="space-y-4">
      {/* Top Stage & Control Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-2xs">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50 hover:text-slate-900"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <h1 className="text-sm font-bold text-slate-900">{session.title}</h1>
            <div className="mt-1 flex flex-wrap items-center gap-1.5">
              {stageSteps.map((st) => {
                const active = session.stage === st.id;
                return (
                  <span
                    key={st.id}
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      active
                        ? 'bg-blue-600 text-white'
                        : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {st.label}
                  </span>
                );
              })}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowTraces((v) => !v)}
            className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
          >
            <GitMerge className="h-3.5 w-3.5" />
            LangGraph 轨迹 ({session.agentTrace.length})
          </button>

          {session.stage === 'project_deep_dive' && (
            <button
              type="button"
              onClick={handleSwitchToCoding}
              className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
            >
              <Code2 className="h-3.5 w-3.5" />
              直接切入代码手撕
            </button>
          )}

          {session.stage !== 'completed' && (
            <button
              type="button"
              disabled={finishing}
              onClick={handleFinishInterview}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {finishing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <FileCheck2 className="h-3.5 w-3.5" />
              )}
              结束面试并生成复盘报告
            </button>
          )}
        </div>
      </div>

      {/* Collapsible LangGraph Trace Inspector */}
      {showTraces && (
        <div className="rounded-2xl border border-indigo-200 bg-indigo-50/40 p-4">
          <h3 className="mb-2 text-xs font-bold text-indigo-900">
            LangGraph 多智能体状态图实时节点执行轨迹（可向答辩老师现场展示）
          </h3>
          <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
            {session.agentTrace.map((t, i) => (
              <div
                key={i}
                className="rounded-lg bg-white px-3 py-2 text-[11px] ring-1 ring-indigo-100"
              >
                <div className="flex items-center justify-between font-bold text-indigo-700">
                  <span>{t.roleLabel}</span>
                  <span className="text-slate-400">{t.durationMs}ms</span>
                </div>
                <p className="mt-0.5 text-slate-600">{t.detail}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs text-rose-700">
          {error}
        </div>
      )}

      {/* Main Split-Screen Exam Arena */}
      <div className="grid gap-4 lg:grid-cols-12">
        {/* Left: Streaming Interviewer Chat */}
        <div className="flex h-[740px] flex-col rounded-2xl border border-slate-200 bg-white shadow-2xs lg:col-span-6">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <div className="flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-blue-600" />
              <h2 className="text-sm font-bold text-slate-900">主面试官 Agent · SSE 流式对话</h2>
            </div>
            {statusLabel && (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600">
                <Loader2 className="h-3 w-3 animate-spin" />
                {statusLabel}
              </span>
            )}
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto p-4">
            {session.messages.map((m, idx) => (
              <div
                key={idx}
                className={`flex gap-2.5 ${
                  m.role === 'user' ? 'flex-row-reverse' : 'flex-row'
                }`}
              >
                <div
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                    m.role === 'user'
                      ? 'bg-slate-900 text-white'
                      : 'bg-blue-600 text-white'
                  }`}
                >
                  {m.role === 'user' ? (
                    <User className="h-4 w-4" />
                  ) : (
                    <Bot className="h-4 w-4" />
                  )}
                </div>
                <div
                  className={`max-w-[84%] rounded-2xl px-4 py-3 text-xs leading-relaxed whitespace-pre-wrap ${
                    m.role === 'user'
                      ? 'bg-slate-900 text-white'
                      : 'border border-slate-200/80 bg-slate-50 text-slate-800'
                  }`}
                >
                  {m.content || (streaming && idx === session.messages.length - 1 ? '思考中...' : '')}
                </div>
              </div>
            ))}
            <div ref={chatEndRef} />
          </div>

          {/* Input Box */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage(input);
            }}
            className="border-t border-slate-100 p-3"
          >
            {!streaming && session.stage !== 'completed' && (
              <div className="mb-2 flex flex-wrap gap-1.5">
                {[
                  '请给我一个小提示，我想顺着底层原理再梳理一下',
                  '这题我的思路讲完了，请进入下一题或切入代码考核',
                  '请针对我简历里新改写的亮点继续深挖追问',
                ].map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => sendMessage(chip)}
                    className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-600 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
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
                placeholder="输入你的技术回答（Enter 发送，Shift+Enter 换行；回答越具体、边界考虑越全，右侧雷达图涨分越快）..."
                className="flex-1 resize-none rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs outline-none focus:border-blue-500 focus:bg-white"
                disabled={streaming}
              />
              {streaming ? (
                <button
                  type="button"
                  onClick={handleStopStream}
                  className="inline-flex items-center gap-1 rounded-xl bg-rose-600 px-3.5 text-xs font-bold text-white hover:bg-rose-700"
                >
                  <Square className="h-3.5 w-3.5 fill-current" />
                  停止生成
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!input.trim()}
                  className="inline-flex items-center gap-1 rounded-xl bg-blue-600 px-4 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  <Send className="h-3.5 w-3.5" />
                  发送
                </button>
              )}
            </div>
          </form>
        </div>

        {/* Right: Live Radar + Monaco/Web Worker Sandbox */}
        <div className="space-y-4 lg:col-span-6">
          <RadarPanel
            radar={session.latestRadar}
            criticSummary={criticSummary}
            weakPoints={weakPoints}
            roundCount={session.roundCount}
          />

          <CodeSandboxPanel
            problems={problems}
            activeSlug={activeSlug}
            onSelectSlug={(slug) => setActiveSlug(slug)}
            sessionId={session.id}
            compact
            onSendResultToInterviewer={(promptText, codeCtx) =>
              sendMessage(promptText, codeCtx)
            }
          />
        </div>
      </div>

      {/* Debrief Coach Report & 10-Second Real Classmate Feedback */}
      {session.debriefReport && (
        <section className="grid gap-6 rounded-2xl border border-blue-200 bg-white p-6 shadow-sm lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Award className="h-6 w-6 text-blue-600" />
                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    复盘教练 Agent · 本场综合评估报告（{session.debriefReport.overallScore} 分）
                  </h2>
                  <p className="text-xs text-slate-600">{session.debriefReport.verdict}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleExportMarkdown}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                <Download className="h-3.5 w-3.5" />
                导出 Markdown 报告
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl bg-emerald-50 p-3.5">
                <h4 className="mb-1.5 text-xs font-bold text-emerald-800">本场亮点</h4>
                <ul className="space-y-1 text-xs text-emerald-950">
                  {session.debriefReport.strengths.map((s, i) => (
                    <li key={i}>• {s}</li>
                  ))}
                </ul>
              </div>
              <div className="rounded-xl bg-rose-50 p-3.5">
                <h4 className="mb-1.5 text-xs font-bold text-rose-800">暴露出的薄弱项</h4>
                <ul className="space-y-1 text-xs text-rose-950">
                  {session.debriefReport.weaknesses.map((w, i) => (
                    <li key={i}>• {w}</li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="space-y-2.5">
              <h4 className="text-xs font-bold text-slate-900">逐题复盘与高分参考答法</h4>
              {session.debriefReport.questionReviews.map((qr, i) => (
                <div
                  key={i}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs"
                >
                  <div className="font-bold text-slate-900">
                    {i + 1}. {qr.topic}
                  </div>
                  <p className="mt-1 text-slate-600">
                    <span className="font-semibold text-slate-800">你的表现：</span>
                    {qr.candidatePerformance}
                  </p>
                  <p className="mt-1 text-blue-900">
                    <span className="font-semibold text-blue-700">高分参考思路：</span>
                    {qr.idealAnswer}
                  </p>
                </div>
              ))}
            </div>

            <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-3.5">
              <h4 className="mb-1.5 text-xs font-bold text-indigo-900">未来 7 天针对性提分计划</h4>
              <ul className="space-y-1 text-xs text-indigo-950">
                {session.debriefReport.studyPlan7Days.map((p, i) => (
                  <li key={i}>• {p}</li>
                ))}
              </ul>
            </div>
          </div>

          {/* 10-Second Real User Feedback Card */}
          <form
            onSubmit={handleSubmitFeedback}
            className="flex flex-col justify-between rounded-2xl border border-teal-200 bg-teal-50/40 p-5 lg:col-span-4"
          >
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <Star className="h-5 w-5 text-amber-500" />
                <div>
                  <h3 className="text-sm font-bold text-slate-900">10 秒真实同学试用反馈</h3>
                  <p className="text-[11px] text-slate-500">
                    您的评价将实时汇总至「评测与反馈看板」用于毕设实证分析
                  </p>
                </div>
              </div>

              {[
                { label: '题目贴合简历与源码程度', val: relScore, set: setRelScore },
                { label: '后台 Critic 雷达评分认可度', val: fairScore, set: setFairScore },
                { label: '对春招备战的整体实用性', val: useScore, set: setUseScore },
              ].map((row) => (
                <div key={row.label}>
                  <div className="mb-1 flex justify-between text-xs font-medium text-slate-700">
                    <span>{row.label}</span>
                    <span className="font-bold text-teal-700">{row.val} / 5</span>
                  </div>
                  <div className="flex gap-1.5">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => row.set(n)}
                        className={`flex-1 rounded-lg py-1.5 text-xs font-bold transition ${
                          row.val >= n
                            ? 'bg-teal-600 text-white'
                            : 'border border-slate-200 bg-white text-slate-500'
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
                  placeholder="例如：代码沙箱报错很清晰，希望追问节奏再紧凑一点..."
                  className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-xs outline-none focus:border-teal-500"
                />
              </div>
            </div>

            <div className="mt-4">
              {fbSaved && (
                <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                  <CheckCircle2 className="h-4 w-4" />
                  反馈已入库！可在顶部「评测与反馈看板」查看统计。
                </div>
              )}
              <button
                type="submit"
                className="w-full rounded-xl bg-teal-600 py-2.5 text-xs font-bold text-white transition hover:bg-teal-700"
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
