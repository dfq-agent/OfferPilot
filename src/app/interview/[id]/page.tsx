'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeft,
  Award,
  Bot,
  CheckCircle2,
  Download,
  FileCheck2,
  GitMerge,
  Loader2,
  Send,
  Square,
  Star,
  User,
} from 'lucide-react';
import { RadarPanel } from '@/components/RadarPanel';
import { CodeSandboxPanel, type ProblemDTO } from '@/components/CodeSandboxPanel';
import {
  DigitalHumanStage,
  type AvatarEmotion,
} from '@/components/DigitalHumanStage';
import { AgentTopologyBar } from '@/components/AgentTopologyBar';
import { CODING_UNLOCK_SCORE, MIN_ROUNDS_FOR_CODING } from '@/lib/agents/gate-config';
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
  const [activeSlug, setActiveSlug] = useState('lru-cache');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Multi-Agent Live Collaboration + Digital Human States
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [activePhase, setActivePhase] = useState<
    'idle' | 'critic' | 'evidence' | 'router' | 'speaking' | 'completed'
  >('idle');
  const [statusLabel, setStatusLabel] = useState('');
  const [criticSummary, setCriticSummary] = useState('');
  const [weakPoints, setWeakPoints] = useState<string[]>([]);
  const [avatarEmotion, setAvatarEmotion] = useState<AvatarEmotion>('probing');
  const [nextDirective, setNextDirective] = useState('');
  const [evidenceToCite, setEvidenceToCite] = useState('');
  const [routeBranch, setRouteBranch] = useState('');
  const [handoffMessage, setHandoffMessage] = useState('');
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
        if (sData.session.stage === 'completed') {
          setActivePhase('completed');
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
    setActivePhase('critic');
    setStatusLabel('后台评分官 Critic 量化评分中...');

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
            setActivePhase('evidence');
          } else if (eventName === 'meta') {
            setActivePhase('speaking');
            setStatusLabel('数字人主面试官正在回复...');
            setCriticSummary(payload.criticSummary || '');
            setWeakPoints(payload.weakPoints || []);
            if (payload.interviewerEmotion) setAvatarEmotion(payload.interviewerEmotion);
            if (payload.nextDirective) setNextDirective(payload.nextDirective);
            if (payload.evidenceToCite) setEvidenceToCite(payload.evidenceToCite);
            if (payload.routeBranch) setRouteBranch(payload.routeBranch);
            if (payload.handoffMessage) setHandoffMessage(payload.handoffMessage);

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
        setStatusLabel('已通过 AbortController 实时中断');
      } else {
        setError(err instanceof Error ? err.message : '发送失败');
      }
    } finally {
      setStreaming(false);
      setActivePhase((prev) => (prev === 'completed' ? 'completed' : 'idle'));
      abortRef.current = null;
      setTimeout(() => setStatusLabel(''), 1800);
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
    setHandoffMessage('答辩 / 练习模式：已手动解除 70 分门控，进入代码手撕考场');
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
        setActivePhase('completed');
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
      <div className="flex min-h-[420px] items-center justify-center gap-2 text-sm text-slate-400">
        <Loader2 className="h-5 w-5 animate-spin text-sky-400" />
        正在初始化数字人面试考场与 LangGraph 状态图...
      </div>
    );
  }

  if (!session) {
    return (
      <div className="studio-card rounded-2xl p-8 text-center">
        <p className="text-sm text-rose-300">{error || '未找到该面试会话'}</p>
        <Link href="/" className="mt-4 inline-block text-xs font-semibold text-sky-400 hover:underline">
          返回首页重新开始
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

  return (
    <div className="space-y-4">
      {/* Top Minimalist Session Header */}
      <div className="studio-card flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="rounded-xl border border-white/10 bg-white/[0.04] p-2 text-slate-400 transition hover:border-sky-400/40 hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <h1 className="text-sm font-semibold text-white">{session.title}</h1>
            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]">
              {[
                { id: 'project_deep_dive', label: `① 项目深挖 (${session.roundCount}/${session.maxRounds})` },
                { id: 'coding', label: `② 算法手撕（≥${CODING_UNLOCK_SCORE}分解锁）` },
                { id: 'completed', label: '③ 复盘报告' },
              ].map((st) => {
                const active = session.stage === st.id;
                return (
                  <span
                    key={st.id}
                    className={`rounded-full px-2.5 py-0.5 font-medium ${
                      active
                        ? 'border border-sky-400/40 bg-sky-500/15 text-sky-200'
                        : 'border border-white/[0.06] bg-white/[0.03] text-slate-500'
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
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:border-sky-400/40 hover:text-white"
          >
            <GitMerge className="h-3.5 w-3.5 text-sky-400" />
            协作日志 ({session.agentTrace.length})
          </button>

          {session.stage !== 'completed' && (
            <button
              type="button"
              disabled={finishing}
              onClick={handleFinishInterview}
              className="studio-btn-primary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
            >
              {finishing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <FileCheck2 className="h-3.5 w-3.5" />
              )}
              结束并生成复盘报告
            </button>
          )}
        </div>
      </div>

      {/* Live Multi-Agent Collaboration Topology & Score-Gate HUD */}
      <AgentTopologyBar
        activePhase={activePhase}
        avgScore={avgScore}
        roundCount={session.roundCount}
        maxRounds={session.maxRounds}
        codingUnlocked={codingUnlocked}
        routeBranch={routeBranch}
        handoffMessage={handoffMessage}
        evidenceToCite={evidenceToCite}
      />

      {/* Collapsible Raw Trace Log */}
      {showTraces && (
        <div className="studio-card rounded-2xl p-4">
          <h3 className="mb-2.5 text-xs font-semibold text-slate-300">
            LangGraph 节点执行时序明细
          </h3>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {session.agentTrace.map((t, i) => (
              <div
                key={i}
                className="rounded-xl border border-white/[0.07] bg-black/35 px-3 py-2 text-[11px]"
              >
                <div className="flex items-center justify-between font-semibold text-sky-300">
                  <span>{t.roleLabel}</span>
                  <span className="font-mono text-slate-500">{t.durationMs}ms</span>
                </div>
                <p className="mt-1 text-slate-400">{t.detail}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">
          {error}
        </div>
      )}

      {/* Main Split-Screen Interview Studio */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Left: Digital Human + Streaming Transcript */}
        <div className="flex flex-col gap-4 lg:col-span-6">
          <DigitalHumanStage
            targetRole={session.targetRole}
            emotion={avatarEmotion}
            speaking={streaming && activePhase === 'speaking'}
            thinking={streaming && activePhase !== 'speaking'}
            latestSpeechText={latestAssistantContent}
            avgScore={avgScore}
            directive={nextDirective}
          />

          <div className="studio-card flex h-[480px] flex-col overflow-hidden rounded-2xl">
            <div className="flex items-center justify-between border-b border-white/[0.07] px-4 py-2.5">
              <span className="text-xs font-semibold text-slate-200">
                全真技术面对话记录 · SSE 流式传输
              </span>
              {statusLabel && (
                <span className="inline-flex items-center gap-1.5 text-[11px] text-sky-300">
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
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border ${
                      m.role === 'user'
                        ? 'border-sky-400/30 bg-sky-500/15 text-sky-300'
                        : 'border-white/10 bg-white/[0.06] text-slate-200'
                    }`}
                  >
                    {m.role === 'user' ? (
                      <User className="h-3.5 w-3.5" />
                    ) : (
                      <Bot className="h-3.5 w-3.5" />
                    )}
                  </div>
                  <div
                    className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                      m.role === 'user'
                        ? 'border border-sky-400/25 bg-sky-500/15 text-slate-100'
                        : 'border border-white/[0.08] bg-white/[0.03] text-slate-200'
                    }`}
                  >
                    {m.content || (streaming && idx === session.messages.length - 1 ? '思考中...' : '')}
                  </div>
                </div>
              ))}
              <div ref={chatEndRef} />
            </div>

            {/* Quick Chips + Input */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendMessage(input);
              }}
              className="border-t border-white/[0.07] bg-black/30 p-3"
            >
              {!streaming && session.stage !== 'completed' && (
                <div className="mb-2 flex flex-wrap gap-1.5">
                  {[
                    '请给我一个小提示，我想顺着底层原理再梳理一下',
                    '我结合源码与异常边界补充一下刚才的方案',
                    '请针对我简历里刚改写的亮点继续深挖',
                  ].map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => sendMessage(chip)}
                      className="rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[10px] text-slate-400 transition hover:border-sky-400/30 hover:text-sky-200"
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
                  placeholder="输入你的回答（Enter 发送，Shift+Enter 换行；均分达 70 分自动解锁右侧算法沙箱）..."
                  className="studio-input flex-1 resize-none rounded-xl px-3 py-2 text-xs"
                  disabled={streaming}
                />
                {streaming ? (
                  <button
                    type="button"
                    onClick={handleStopStream}
                    className="inline-flex items-center gap-1 rounded-xl border border-rose-400/40 bg-rose-500/20 px-3.5 text-xs font-semibold text-rose-200 transition hover:bg-rose-500/30"
                  >
                    <Square className="h-3.5 w-3.5 fill-current" />
                    停止
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={!input.trim()}
                    className="studio-btn-primary inline-flex items-center gap-1 rounded-xl px-4 text-xs font-semibold text-white disabled:opacity-45"
                  >
                    <Send className="h-3.5 w-3.5" />
                    发送
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>

        {/* Right: Live Critic Radar + Score-Gated Monaco Sandbox */}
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
            lockedByScoreGate={!codingUnlocked}
            currentAvgScore={avgScore}
            requiredScore={CODING_UNLOCK_SCORE}
            currentRounds={session.roundCount}
            requiredRounds={MIN_ROUNDS_FOR_CODING}
            onManualUnlock={handleManualUnlockCoding}
            onSendResultToInterviewer={(promptText, codeCtx) =>
              sendMessage(promptText, codeCtx)
            }
          />
        </div>
      </div>

      {/* Debrief Coach Report & 10-Second Feedback */}
      {session.debriefReport && (
        <section className="studio-card grid gap-6 rounded-3xl p-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <Award className="h-6 w-6 text-sky-400" />
                <div>
                  <h2 className="text-base font-bold text-white">
                    复盘教练 Agent · 本场综合评估（{session.debriefReport.overallScore} 分）
                  </h2>
                  <p className="text-xs text-slate-400">{session.debriefReport.verdict}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleExportMarkdown}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-xs font-medium text-slate-200 hover:bg-white/10"
              >
                <Download className="h-3.5 w-3.5" />
                导出 Markdown
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/[0.05] p-4">
                <h4 className="mb-1.5 text-xs font-semibold text-emerald-300">本场亮点</h4>
                <ul className="space-y-1 text-xs text-slate-300">
                  {session.debriefReport.strengths.map((s, i) => (
                    <li key={i}>• {s}</li>
                  ))}
                </ul>
              </div>
              <div className="rounded-2xl border border-rose-500/20 bg-rose-500/[0.05] p-4">
                <h4 className="mb-1.5 text-xs font-semibold text-rose-300">暴露短板</h4>
                <ul className="space-y-1 text-xs text-slate-300">
                  {session.debriefReport.weaknesses.map((w, i) => (
                    <li key={i}>• {w}</li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="space-y-2.5">
              <h4 className="text-xs font-semibold text-slate-200">逐题复盘与高分思路</h4>
              {session.debriefReport.questionReviews.map((qr, i) => (
                <div
                  key={i}
                  className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-4 text-xs"
                >
                  <div className="font-semibold text-white">
                    {i + 1}. {qr.topic}
                  </div>
                  <p className="mt-1 text-slate-400">
                    <span className="text-slate-200">你的表现：</span>
                    {qr.candidatePerformance}
                  </p>
                  <p className="mt-1 text-sky-200/90">
                    <span className="font-semibold text-sky-300">高分参考：</span>
                    {qr.idealAnswer}
                  </p>
                </div>
              ))}
            </div>

            <div className="rounded-2xl border border-sky-400/20 bg-sky-500/[0.06] p-4">
              <h4 className="mb-1.5 text-xs font-semibold text-sky-300">未来 7 天针对性提分计划</h4>
              <ul className="space-y-1 text-xs text-slate-300">
                {session.debriefReport.studyPlan7Days.map((p, i) => (
                  <li key={i}>• {p}</li>
                ))}
              </ul>
            </div>
          </div>

          {/* 10-Second Feedback */}
          <form
            onSubmit={handleSubmitFeedback}
            className="flex flex-col justify-between rounded-2xl border border-white/[0.08] bg-white/[0.03] p-5 lg:col-span-4"
          >
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <Star className="h-4.5 w-4.5 text-amber-400" />
                <div>
                  <h3 className="text-sm font-semibold text-white">10 秒真实试用反馈</h3>
                  <p className="text-[11px] text-slate-400">实时汇总至评测看板用于论文实证</p>
                </div>
              </div>

              {[
                { label: '题目贴合简历与源码程度', val: relScore, set: setRelScore },
                { label: 'Critic 评分与门控合理度', val: fairScore, set: setFairScore },
                { label: '对春招备战的整体实用性', val: useScore, set: setUseScore },
              ].map((row) => (
                <div key={row.label}>
                  <div className="mb-1.5 flex justify-between text-xs text-slate-300">
                    <span>{row.label}</span>
                    <span className="font-mono font-semibold text-sky-300">{row.val} / 5</span>
                  </div>
                  <div className="flex gap-1.5">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => row.set(n)}
                        className={`flex-1 rounded-lg py-1.5 font-mono text-xs font-semibold transition ${
                          row.val >= n
                            ? 'bg-sky-500/25 text-sky-200 ring-1 ring-sky-400/40'
                            : 'border border-white/10 bg-black/30 text-slate-500'
                        }`}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                </div>
              ))}

              <div>
                <label className="mb-1 block text-xs text-slate-400">
                  一句真实反馈或建议（选填）
                </label>
                <textarea
                  rows={3}
                  value={fbComment}
                  onChange={(e) => setFbComment(e.target.value)}
                  placeholder="例如：数字人追问和 70 分门控体验很真实..."
                  className="studio-input w-full rounded-xl p-2.5 text-xs"
                />
              </div>
            </div>

            <div className="mt-4">
              {fbSaved && (
                <div className="mb-2 flex items-center gap-1.5 text-xs text-emerald-300">
                  <CheckCircle2 className="h-4 w-4" />
                  已入库！可在顶部「评测与反馈看板」查看。
                </div>
              )}
              <button
                type="submit"
                className="studio-btn-primary w-full rounded-xl py-2.5 text-xs font-semibold text-white"
              >
                {fbSaved ? '更新反馈评分' : '提交 10 秒反馈'}
              </button>
            </div>
          </form>
        </section>
      )}
    </div>
  );
}
