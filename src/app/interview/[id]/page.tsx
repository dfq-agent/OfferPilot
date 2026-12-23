'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  ExternalLink,
  FileCheck2,
  LifeBuoy,
  Loader2,
  Mic,
  MicOff,
  PanelRightOpen,
  RotateCcw,
  Send,
  ShieldCheck,
  Square,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { RadarPanel } from '@/components/RadarPanel';
import { InterviewerInspectorDrawer } from '@/components/InterviewerInspectorDrawer';
import { TermChipsBar } from '@/components/TermChipsBar';
import { useWorkspace } from '@/components/WorkspaceProvider';
import { getByokHeaders } from '@/lib/client-settings';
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
  repoContext?: {
    __sessionMeta?: {
      companyName?: string;
      companyTier?: string;
      companyTierLabel?: string;
      interviewStyle?: 'pragmatic' | 'balanced' | 'strict';
      interviewStyleLabel?: string;
      claimId?: string | null;
      focusClaimText?: string | null;
      targetJd?: string | null;
    };
  } | null;
  messages: ChatMsg[];
  latestRadar: RadarScore;
  radarHistory: Array<{ round: number; scores: RadarScore; summary: string }>;
  agentTrace: AgentTraceStep[];
  debriefReport: DebriefReport | null;
  activeProblemSlug: string | null;
}

interface RescueData {
  coreConcept: string;
  plainRescue3Sentences: string;
  honestFallback: string;
  retryQuestion: string;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: { results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function renderFormattedText(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={idx} className="font-bold">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function formatTimer(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export default function InterviewRoomPage() {
  const params = useParams();
  const sessionId = String(params.id || '');
  const { byok, refreshRecentSessions } = useWorkspace();

  const [session, setSession] = useState<SessionDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // 对话状态与后台评估抽屉
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [criticSummary, setCriticSummary] = useState('');
  const [weakPoints, setWeakPoints] = useState<string[]>([]);
  const [nextDirective, setNextDirective] = useState('');
  const [evidenceToCite, setEvidenceToCite] = useState('');
  const [routeBranch, setRouteBranch] = useState('');
  const [handoffMessage, setHandoffMessage] = useState('');
  const [stageNotice, setStageNotice] = useState('');
  const [claimDefendedBanner, setClaimDefendedBanner] = useState(false);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [copiedReport, setCopiedReport] = useState(false);

  // 思考计时器
  const [elapsedSec, setElapsedSec] = useState(0);

  // 浏览器原生语音转文字 + 可选朗读
  const [voiceSupported, setVoiceSupported] = useState(false);
  const [recording, setRecording] = useState(false);
  const [ttsEnabled, setTtsEnabled] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  // 「我卡壳了 · 3 句大白话救命卡」
  const [rescuing, setRescuing] = useState(false);
  const [rescueCard, setRescueCard] = useState<RescueData | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const w = window as unknown as {
        SpeechRecognition?: new () => SpeechRecognitionLike;
        webkitSpeechRecognition?: new () => SpeechRecognitionLike;
      };
      setVoiceSupported(Boolean(w.SpeechRecognition || w.webkitSpeechRecognition));
    }
  }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      const sRes = await fetch(`/api/interview/${sessionId}`);
      const sData = await sRes.json();
      if (!sRes.ok) {
        setError(sData.error || '加载面试会话失败');
      } else {
        setSession(sData.session);
        const lastHist = sData.session.radarHistory?.at(-1);
        if (lastHist?.summary) setCriticSummary(lastHist.summary);
      }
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

  // 本题思考计时器
  useEffect(() => {
    if (!session || session.stage === 'completed' || streaming) return;
    const timer = setInterval(() => {
      setElapsedSec((s) => s + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [session?.stage, streaming]);

  const speakTextIfEnabled = (text: string) => {
    if (!ttsEnabled || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text.replace(/[*#`]/g, '').slice(0, 320));
      utter.lang = 'zh-CN';
      utter.rate = 1.05;
      window.speechSynthesis.speak(utter);
    } catch {
      // ignore
    }
  };

  const toggleVoiceInput = () => {
    if (typeof window === 'undefined') return;
    if (recording && recognitionRef.current) {
      recognitionRef.current.stop();
      setRecording(false);
      return;
    }

    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Ctor) {
      setError('当前浏览器暂不支持语音转文字（建议使用 Chrome 或 Edge 桌面版），可以直接打字作答');
      return;
    }

    const rec = new Ctor();
    rec.lang = 'zh-CN';
    rec.continuous = true;
    rec.interimResults = false;
    rec.onresult = (ev) => {
      let appended = '';
      for (let i = 0; i < ev.results.length; i++) {
        if (ev.results[i].isFinal) {
          appended += ev.results[i][0].transcript;
        }
      }
      if (appended) {
        setInput((prev) => (prev ? `${prev}${appended}` : appended));
      }
    };
    rec.onerror = () => setRecording(false);
    rec.onend = () => setRecording(false);
    recognitionRef.current = rec;
    setRecording(true);
    rec.start();
  };

  const handleRequestRescue = async () => {
    if (!session || rescuing || streaming) return;
    setRescuing(true);
    setError('');
    try {
      const res = await fetch(`/api/interview/${session.id}/rescue`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...getByokHeaders(byok) },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '生成救命提示失败');
      setRescueCard(data.rescue);
    } catch (err) {
      setError(err instanceof Error ? err.message : '生成救命提示失败');
    } finally {
      setRescuing(false);
    }
  };

  const sendMessage = async (text: string) => {
    if (!session || !text.trim() || streaming) return;
    if (recording && recognitionRef.current) {
      recognitionRef.current.stop();
      setRecording(false);
    }
    setError('');
    setRescueCard(null);
    setStreaming(true);
    setThinking(true);
    setElapsedSec(0);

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
    let finalAssistantText = '';

    try {
      const res = await fetch(`/api/interview/${session.id}/chat`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...getByokHeaders(byok) },
        body: JSON.stringify({ message: text.trim() }),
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
            if (payload.nextDirective) setNextDirective(payload.nextDirective);
            if (payload.evidenceToCite) setEvidenceToCite(payload.evidenceToCite);
            if (payload.routeBranch) setRouteBranch(payload.routeBranch);
            if (payload.handoffMessage) setHandoffMessage(payload.handoffMessage);

            if (prevStage === 'project_deep_dive' && payload.stage === 'coding') {
              setStageNotice('项目深挖达标！面试官已升级到「进阶场景设计与核心算法思路」口述追问。');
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
            finalAssistantText += chunk;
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
            if (payload.claimDefendedNow) {
              setClaimDefendedBanner(true);
            }
            if (payload.interviewerTrace) {
              setSession((prev) =>
                prev
                  ? { ...prev, agentTrace: [...prev.agentTrace, payload.interviewerTrace] }
                  : prev
              );
            }
            if (finalAssistantText) speakTextIfEnabled(finalAssistantText);
            refreshRecentSessions();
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

  const handleFinishInterview = async () => {
    if (!session || finishing) return;
    setFinishing(true);
    setError('');
    try {
      const res = await fetch(`/api/interview/${session.id}/finish`, {
        method: 'POST',
        headers: { ...getByokHeaders(byok) },
      });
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
        refreshRecentSessions();
      }
    } finally {
      setFinishing(false);
    }
  };

  const buildDebriefMarkdown = () => {
    if (!session || !session.debriefReport) return '';
    const r = session.debriefReport;
    return [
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
  };

  const handleCopyMarkdown = async () => {
    const md = buildDebriefMarkdown();
    if (!md) return;
    await navigator.clipboard.writeText(md);
    setCopiedReport(true);
    setTimeout(() => setCopiedReport(false), 2000);
  };

  const handleExportMarkdown = () => {
    const md = buildDebriefMarkdown();
    if (!session || !md) return;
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
      <div className="flex min-h-[420px] items-center justify-center gap-2.5 text-sm font-medium text-slate-500">
        <Loader2 className="h-5 w-5 animate-spin text-blue-600" />
        正在进入面试室...
      </div>
    );
  }

  if (!session) {
    return (
      <div className="minimal-card mx-auto max-w-lg rounded-2xl p-8 text-center">
        <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
          {error || '未找到该面试会话'}
        </p>
        <Link
          href="/"
          className="mt-4 inline-block text-sm font-semibold text-blue-600 underline hover:text-blue-700"
        >
          返回简历工坊
        </Link>
      </div>
    );
  }

  const meta = session.repoContext?.__sessionMeta;
  const interviewStyle = meta?.interviewStyle || 'strict';
  const interviewStyleLabel =
    meta?.interviewStyleLabel ||
    (interviewStyle === 'strict'
      ? '大厂高压深挖面'
      : interviewStyle === 'balanced'
      ? '均衡技术深挖面'
      : '中小厂务实一面');
  const focusClaimText = meta?.focusClaimText || '';

  const avgScore = Math.round(
    (session.latestRadar.depth +
      session.latestRadar.principle +
      session.latestRadar.edgeCase +
      session.latestRadar.clarity) /
      4
  );
  const codingUnlocked = session.stage === 'coding' || session.stage === 'completed';

  const stageTitle =
    session.stage === 'project_deep_dive'
      ? `${focusClaimText ? '5 分钟单点防穿帮突击' : '项目与核心原理深挖'}（第 ${Math.min(
          session.roundCount + 1,
          session.maxRounds
        )}/${session.maxRounds} 轮）`
      : session.stage === 'coding'
      ? `进阶场景设计与核心算法思路深挖（第 ${Math.min(session.roundCount + 1, session.maxRounds)}/${
          session.maxRounds
        } 轮）`
      : '面试已结束 · 复盘评估报告（薄弱点已自动同步至防穿帮账本）';

  return (
    <div className="space-y-4 pb-12">
      {/* 顶部控制条 */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
        <div className="flex items-center gap-3">
          <Link
            href={focusClaimText ? '/defense' : '/'}
            className="minimal-btn-secondary rounded-xl p-2 text-slate-600 dark:text-slate-300"
            title="返回"
          >
            <ArrowLeft className="h-4.5 w-4.5" />
          </Link>
          <div>
            <h1 className="text-base font-bold text-slate-900 dark:text-white">{session.title}</h1>
            <p className="mt-0.5 text-xs font-medium text-slate-500 dark:text-slate-400">{stageTitle}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/learn?tab=algo"
            className="minimal-btn-secondary hidden items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold sm:inline-flex"
          >
            刷题清单
            <ExternalLink className="h-3.5 w-3.5" />
          </Link>

          <button
            type="button"
            onClick={() => setInspectorOpen(true)}
            className="minimal-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold"
          >
            <PanelRightOpen className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            评分与进度 ({avgScore}分)
          </button>

          {session.stage !== 'completed' && (
            <button
              type="button"
              disabled={finishing}
              onClick={handleFinishInterview}
              className="minimal-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold disabled:opacity-50"
            >
              {finishing ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <FileCheck2 className="h-4 w-4" />
              )}
              结束面试并复盘
            </button>
          )}
        </div>
      </div>

      {/* 单点红灯成功转绿灯庆祝条 */}
      {claimDefendedBanner && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-200">
          <span className="flex items-center gap-2 font-bold">
            <ShieldCheck className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
            🎉 恭喜！这条简历要点你已硬扛过关，防穿帮账本已自动为你点亮 🟢 绿灯！
          </span>
          <Link
            href="/defense"
            className="rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
          >
            回账本消灭下一盏红灯 →
          </Link>
        </div>
      )}

      {stageNotice && (
        <div className="flex items-center justify-between rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm font-medium text-blue-900 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-200">
          <span>{stageNotice}</span>
          <button
            type="button"
            onClick={() => setStageNotice('')}
            className="ml-3 text-xs font-bold text-blue-700 hover:underline dark:text-blue-300"
          >
            知道了
          </button>
        </div>
      )}

      {error && (
        <div className="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800 dark:border-rose-500/35 dark:bg-rose-500/15 dark:text-rose-200">
          <span>{error}</span>
          <button type="button" onClick={() => setError('')}>
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* 场景一 & 二：干净沉浸的单栏口述/文字模拟面试室 */}
      {session.stage !== 'completed' && (
        <div className="mx-auto max-w-3xl space-y-4">
          {/* 面试官语音状态栏 */}
          <div className="minimal-card flex flex-wrap items-center justify-between gap-3 rounded-2xl px-5 py-3.5">
            <div className="flex items-center gap-3">
              <div
                className={`flex h-10 w-10 items-center justify-center rounded-xl border ${
                  streaming
                    ? 'border-emerald-300 bg-emerald-50 dark:border-emerald-500/50 dark:bg-emerald-500/15'
                    : recording
                    ? 'border-rose-300 bg-rose-50 dark:border-rose-500/50 dark:bg-rose-500/15'
                    : 'border-slate-200 bg-slate-100 dark:border-slate-700 dark:bg-slate-800'
                }`}
              >
                <div className="flex h-4 items-end gap-0.5">
                  <span
                    className={`w-1 rounded-full ${
                      streaming
                        ? 'h-3.5 animate-pulse bg-emerald-600'
                        : recording
                        ? 'h-4 animate-bounce bg-rose-600'
                        : 'h-1.5 bg-slate-400'
                    }`}
                  />
                  <span
                    className={`w-1 rounded-full ${
                      streaming
                        ? 'h-4 animate-bounce bg-emerald-500'
                        : recording
                        ? 'h-2.5 animate-pulse bg-rose-500'
                        : 'h-3 bg-slate-500'
                    }`}
                  />
                  <span
                    className={`w-1 rounded-full ${
                      streaming
                        ? 'h-2.5 animate-pulse bg-emerald-600'
                        : recording
                        ? 'h-3.5 animate-bounce bg-rose-600'
                        : 'h-2 bg-slate-400'
                    }`}
                  />
                </div>
              </div>

              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold text-slate-900 dark:text-white">
                    {thinking
                      ? '面试官正在评估你的回答并准备追问...'
                      : streaming
                      ? '面试官正在提问...'
                      : recording
                      ? '正在实时识别你的语音口述...'
                      : '面试官正在听你作答'}
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                      interviewStyle === 'strict'
                        ? 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-300'
                        : interviewStyle === 'balanced'
                        ? 'bg-blue-100 text-blue-800 dark:bg-blue-500/20 dark:text-blue-200'
                        : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300'
                    }`}
                  >
                    {interviewStyleLabel}
                  </span>
                </div>
                {focusClaimText && (
                  <div className="mt-0.5 max-w-md truncate text-xs text-slate-500 dark:text-slate-400">
                    本场死磕靶心：{focusClaimText}
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 text-xs">
              <div
                className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 font-mono font-semibold ${
                  elapsedSec >= 90
                    ? 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-300'
                    : 'border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                }`}
                title="真实面试建议单题口述控制在 60–120 秒内"
              >
                <Clock className="h-3.5 w-3.5" />
                本题 {formatTimer(elapsedSec)}
              </div>

              <button
                type="button"
                onClick={() => {
                  const next = !ttsEnabled;
                  setTtsEnabled(next);
                  if (!next && typeof window !== 'undefined' && 'speechSynthesis' in window) {
                    window.speechSynthesis.cancel();
                  }
                }}
                className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 font-semibold transition ${
                  ttsEnabled
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-300'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400'
                }`}
                title="开启后将自动朗读面试官的提问"
              >
                {ttsEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
                <span className="hidden sm:inline">{ttsEnabled ? '朗读已开' : '静音模式'}</span>
              </button>
            </div>
          </div>

          {/* 对话区 */}
          <div className="flex h-[calc(100vh-300px)] min-h-[430px] flex-col">
            <div className="flex-1 space-y-5 overflow-y-auto px-1 py-2">
              {session.messages.map((m, idx) => (
                <div
                  key={idx}
                  className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
                >
                  <span className="mb-1 px-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
                    {m.role === 'user' ? '你' : '面试官'}
                  </span>
                  <div
                    className={`max-w-[92%] rounded-2xl px-4.5 py-3.5 text-[15px] leading-7 whitespace-pre-wrap shadow-xs ${
                      m.role === 'user'
                        ? 'bg-[#0F3D2E] text-white dark:bg-[#1F7A5C]'
                        : 'border border-[#E5E3DA] bg-white text-[#14261E] dark:border-[#20362F] dark:bg-[#121E1A] dark:text-[#F1F5F3]'
                    }`}
                  >
                    {m.content
                      ? renderFormattedText(m.content)
                      : streaming && idx === session.messages.length - 1
                      ? '正在组织下一个追问...'
                      : ''}
                  </div>
                  {m.role === 'assistant' && m.content && (
                    <div className="mt-1.5 max-w-[92%] px-1">
                      <TermChipsBar
                        text={m.content}
                        limit={3}
                        label="面试官说的词没听懂？点一下 15 秒秒懂："
                      />
                    </div>
                  )}
                </div>
              ))}
              <div ref={chatEndRef} />
            </div>

            {/* 内联「我卡壳了 · 3 句大白话救命卡」 */}
            {rescueCard && (
              <div className="mb-3 space-y-2.5 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm shadow-sm dark:border-amber-500/35 dark:bg-amber-500/10">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-amber-900 dark:text-amber-300">
                      🛟 急救提示 · {rescueCard.coreConcept}
                    </span>
                    <span className="rounded-lg bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300">
                      ✓ 已自动记入防穿帮账本（🟡 待巩固）
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setRescueCard(null)}
                    className="rounded-lg p-1 text-slate-500 hover:bg-amber-100 hover:text-slate-800"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <p className="leading-relaxed text-slate-800 dark:text-slate-100">
                  <strong className="text-emerald-800 dark:text-emerald-300">3 句大白话救命思路：</strong>
                  {rescueCard.plainRescue3Sentences}
                </p>
                <p className="text-xs leading-relaxed text-amber-950 dark:text-amber-200">
                  <strong>实在没深入做过？诚实兜底句：</strong>
                  {rescueCard.honestFallback}
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setInput(rescueCard.plainRescue3Sentences);
                      setRescueCard(null);
                    }}
                    className="minimal-btn-secondary rounded-xl px-3 py-1.5 text-xs font-semibold"
                  >
                    把大白话思路填入输入框改写成自己的话
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const retryPrompt = `刚才那题我复盘清楚了，请用这个新问法再考我一次：「${rescueCard.retryQuestion}」`;
                      sendMessage(retryPrompt);
                    }}
                    className="flex items-center gap-1 rounded-xl bg-amber-500 px-3 py-1.5 text-xs font-bold text-white hover:bg-amber-600"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    换个问法立刻再考我一次
                  </button>
                </div>
              </div>
            )}

            {/* 底部输入栏 */}
            <div className="space-y-2 pt-2">
              <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                <button
                  type="button"
                  disabled={rescuing || streaming}
                  onClick={handleRequestRescue}
                  className="flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-900 transition hover:bg-amber-100 disabled:opacity-40 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-300"
                >
                  {rescuing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <LifeBuoy className="h-3.5 w-3.5" />}
                  {rescuing ? '正在生成 3 句大白话救命卡...' : '我卡壳了 · 教我 3 句大白话'}
                </button>

                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {voiceSupported
                    ? '推荐点右侧麦克风直接开口练表达（浏览器免费实时转文字）'
                    : '直接打字作答（回车发送，Shift+回车换行）'}
                </span>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  sendMessage(input);
                }}
              >
                <div className="flex items-end gap-2 rounded-2xl border border-slate-300 bg-white p-2.5 shadow-sm focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-500/15 dark:border-slate-700 dark:bg-slate-900">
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
                      recording
                        ? '正在听你开口作答... 说完再点一次麦克风或直接按回车发送'
                        : '像真实面试一样用大白话作答即可（回车发送，Shift+回车换行）...'
                    }
                    className="flex-1 resize-none bg-transparent px-2 py-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-white dark:placeholder:text-slate-500"
                    disabled={streaming}
                  />

                  <button
                    type="button"
                    onClick={toggleVoiceInput}
                    disabled={streaming}
                    title={voiceSupported ? '语音口述转文字（推荐开口练）' : '当前浏览器不支持语音识别'}
                    className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition ${
                      recording
                        ? 'animate-pulse border-rose-500 bg-rose-50 text-rose-600 dark:bg-rose-500/20 dark:text-rose-300'
                        : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-blue-400 hover:text-blue-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    {recording ? <MicOff className="h-4.5 w-4.5" /> : <Mic className="h-4.5 w-4.5" />}
                  </button>

                  {streaming ? (
                    <button
                      type="button"
                      onClick={handleStopStream}
                      className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-slate-200 px-4 text-xs font-bold text-slate-800 hover:bg-slate-300 dark:bg-slate-800 dark:text-slate-200"
                    >
                      <Square className="h-3.5 w-3.5 fill-current" />
                      停止
                    </button>
                  ) : (
                    <button
                      type="submit"
                      disabled={!input.trim()}
                      className="minimal-btn-primary inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl px-4 text-sm font-semibold disabled:opacity-35"
                    >
                      <Send className="h-4 w-4" />
                      发送
                    </button>
                  )}
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* 场景三：面试结束 → 复盘评估报告 */}
      {session.stage === 'completed' && session.debriefReport && (
        <div className="mx-auto max-w-5xl space-y-6">
          <div className="grid gap-5 lg:grid-cols-12">
            <div className="minimal-card flex flex-col justify-between rounded-2xl p-6 lg:col-span-7">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-sm font-bold text-slate-600 dark:text-slate-400">
                    本场面试综合评估
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleCopyMarkdown}
                      className="minimal-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold"
                    >
                      {copiedReport ? (
                        <>
                          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                          已复制笔记
                        </>
                      ) : (
                        <>
                          <Copy className="h-4 w-4" />
                          复制复盘笔记
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={handleExportMarkdown}
                      className="minimal-btn-primary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold"
                    >
                      <Download className="h-4 w-4" />
                      导出 Markdown
                    </button>
                  </div>
                </div>
                <div className="mt-4 flex items-baseline gap-2">
                  <span className="font-mono text-5xl font-extrabold tracking-tight text-blue-600 dark:text-blue-400">
                    {session.debriefReport.overallScore}
                  </span>
                  <span className="text-base font-medium text-slate-400">/ 100</span>
                </div>
                <p className="mt-3 text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                  {session.debriefReport.verdict}
                </p>
              </div>

              <div className="mt-6 grid gap-4 border-t border-slate-200 pt-5 sm:grid-cols-2 dark:border-slate-800">
                <div>
                  <div className="mb-2 text-sm font-bold text-emerald-700 dark:text-emerald-300">本场亮点</div>
                  <ul className="space-y-1.5 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                    {session.debriefReport.strengths.map((s, i) => (
                      <li key={i}>• {s}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <div className="mb-2 text-sm font-bold text-amber-800 dark:text-amber-300">
                    待加强短板（已同步防穿帮账本）
                  </div>
                  <ul className="space-y-1.5 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                    {session.debriefReport.weaknesses.map((w, i) => (
                      <li key={i}>• {w}</li>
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

          <div className="grid gap-5 lg:grid-cols-12">
            <div className="minimal-card space-y-3.5 rounded-2xl p-6 lg:col-span-8">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">逐题复盘与高分参考思路</h2>
              {session.debriefReport.questionReviews.map((qr, i) => (
                <div
                  key={i}
                  className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm leading-relaxed dark:border-slate-800 dark:bg-slate-900/60"
                >
                  <div className="font-bold text-slate-900 dark:text-white">
                    {i + 1}. {qr.topic}
                  </div>
                  <p className="text-slate-600 dark:text-slate-400">
                    <span className="font-semibold text-slate-800 dark:text-slate-200">你的作答：</span>
                    {qr.candidatePerformance}
                  </p>
                  <p className="text-slate-800 dark:text-slate-200">
                    <span className="font-bold text-emerald-700 dark:text-emerald-300">高分思路：</span>
                    {qr.idealAnswer}
                  </p>
                </div>
              ))}
            </div>

            <div className="minimal-card flex flex-col justify-between rounded-2xl p-6 lg:col-span-4">
              <div>
                <h2 className="mb-3 text-base font-bold text-slate-900 dark:text-white">未来 7 天针对性提分计划</h2>
                <ul className="space-y-2.5 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                  {session.debriefReport.studyPlan7Days.map((p, i) => (
                    <li
                      key={i}
                      className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-900/60"
                    >
                      {p}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="mt-5 space-y-2.5 border-t border-[#E5E3DA] pt-4 dark:border-[#20362F]">
                <Link
                  href={`/review?sessionId=${session.id}`}
                  className="minimal-btn-primary flex w-full items-center justify-center rounded-xl py-2.5 text-sm font-semibold"
                >
                  进入第 5 步：左右对照深度复盘 & 回写简历 →
                </Link>
                <Link
                  href="/prep?tab=defense"
                  className="minimal-btn-secondary flex w-full items-center justify-center rounded-xl py-2.5 text-sm font-semibold"
                >
                  前往防穿帮账本巩固薄弱项
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 右侧评分与进度抽屉 */}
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
      />
    </div>
  );
}
