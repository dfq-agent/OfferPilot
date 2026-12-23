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
import { CodeSandboxPanel, type ProblemDTO } from '@/components/CodeSandboxPanel';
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
        <strong key={idx} className="font-semibold text-white">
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
  const [problems, setProblems] = useState<ProblemDTO[]>([]);
  const [activeSlug, setActiveSlug] = useState('two-sum');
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

  // 思考计时器（每题重置）
  const [elapsedSec, setElapsedSec] = useState(0);

  // 浏览器原生语音转文字（免费零延迟）+ 可选朗读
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
    rec.onerror = () => {
      setRecording(false);
    };
    rec.onend = () => {
      setRecording(false);
    };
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

  const sendMessage = async (text: string, codeContext?: string) => {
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
            if (payload.nextDirective) setNextDirective(payload.nextDirective);
            if (payload.evidenceToCite) setEvidenceToCite(payload.evidenceToCite);
            if (payload.routeBranch) setRouteBranch(payload.routeBranch);
            if (payload.handoffMessage) setHandoffMessage(payload.handoffMessage);

            if (prevStage === 'project_deep_dive' && payload.stage === 'coding') {
              setStageNotice('项目深挖达标，面试官已为你开启第二环节 · 现场编程手撕！');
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

  const handleManualUnlockCoding = async () => {
    if (!session) return;
    await fetch(`/api/interview/${session.id}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ stage: 'coding', activeProblemSlug: activeSlug }),
    });
    setStageNotice('已手动切入在线编程环节，可在右侧完成核心代码或 ACM 调试');
    setSession((prev) => (prev ? { ...prev, stage: 'coding' } : prev));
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
      ? `${focusClaimText ? '5 分钟单点防穿帮突击' : '第一环节 · 项目与原理深挖'}（第 ${Math.min(
          session.roundCount + 1,
          session.maxRounds
        )}/${session.maxRounds} 轮）`
      : session.stage === 'coding'
      ? '第二环节 · 在线手撕代码 / ACM 调试'
      : '面试已结束 · 复盘评估报告（薄弱点已自动同步至防穿帮账本）';

  // 极简考官语音状态条（彻底替代僵硬 3D 数字人，聚焦真实语音压力感）
  const renderInterviewerStatusBar = () => (
    <div className="minimal-card flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3">
      <div className="flex items-center gap-3">
        <div
          className={`flex h-9 w-9 items-center justify-center rounded-xl border ${
            streaming
              ? 'border-emerald-500/50 bg-emerald-500/15'
              : recording
              ? 'border-rose-500/50 bg-rose-500/15'
              : 'border-zinc-700 bg-zinc-900'
          }`}
        >
          <div className="flex items-end gap-0.5 h-4">
            <span
              className={`w-1 rounded-full ${
                streaming
                  ? 'h-3.5 animate-pulse bg-emerald-400'
                  : recording
                  ? 'h-4 animate-bounce bg-rose-400'
                  : 'h-1.5 bg-zinc-500'
              }`}
            />
            <span
              className={`w-1 rounded-full ${
                streaming
                  ? 'h-4 animate-bounce bg-emerald-300'
                  : recording
                  ? 'h-2.5 animate-pulse bg-rose-300'
                  : 'h-3 bg-zinc-400'
              }`}
            />
            <span
              className={`w-1 rounded-full ${
                streaming
                  ? 'h-2.5 animate-pulse bg-emerald-400'
                  : recording
                  ? 'h-3.5 animate-bounce bg-rose-400'
                  : 'h-2 bg-zinc-500'
              }`}
            />
          </div>
        </div>

        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-white">
              {thinking
                ? '面试官正在评估你的回答并准备追问...'
                : streaming
                ? '面试官正在提问...'
                : recording
                ? '正在实时识别你的语音口述...'
                : '面试官正在听你作答'}
            </span>
            <span
              className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                interviewStyle === 'strict'
                  ? 'bg-rose-500/15 text-rose-300'
                  : interviewStyle === 'balanced'
                  ? 'bg-indigo-500/20 text-indigo-200'
                  : 'bg-emerald-500/15 text-emerald-300'
              }`}
            >
              {interviewStyleLabel}
            </span>
          </div>
          {focusClaimText && (
            <div className="mt-0.5 max-w-md truncate text-[11px] text-zinc-400">
              本场死磕靶心：{focusClaimText}
            </div>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 text-xs">
        <div
          className={`flex items-center gap-1 rounded-lg border px-2.5 py-1 font-mono text-[11px] ${
            elapsedSec >= 90
              ? 'border-amber-500/40 bg-amber-500/10 text-amber-300'
              : 'border-zinc-800 bg-zinc-950 text-zinc-300'
          }`}
          title="真实面试建议单题口述控制在 60–120 秒内"
        >
          <Clock className="h-3 w-3" />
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
          className={`flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] transition ${
            ttsEnabled
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
              : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-zinc-200'
          }`}
          title="开启后将自动朗读面试官的提问"
        >
          {ttsEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
          <span className="hidden sm:inline">{ttsEnabled ? '朗读已开' : '静音模式'}</span>
        </button>
      </div>
    </div>
  );

  // 复用的极简对话流 + 语音输入 + 「我卡壳了」急救卡
  const renderConversationPane = (heightClass: string) => (
    <div className={`flex ${heightClass} flex-col`}>
      <div className="flex-1 space-y-4 overflow-y-auto px-1 py-3">
        {session.messages.map((m, idx) => (
          <div
            key={idx}
            className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
          >
            <span className="mb-1 px-1 text-[11px] text-zinc-500">
              {m.role === 'user' ? '你' : '面试官'}
            </span>
            <div
              className={`max-w-[90%] rounded-2xl px-4 py-3 text-[13.5px] leading-7 whitespace-pre-wrap ${
                m.role === 'user'
                  ? 'bg-zinc-100 text-zinc-950'
                  : 'border border-zinc-800/90 bg-[#141418] text-zinc-200'
              }`}
            >
              {m.content
                ? renderFormattedText(m.content)
                : streaming && idx === session.messages.length - 1
                ? '正在组织下一个追问...'
                : ''}
            </div>
            {m.role === 'assistant' && m.content && (
              <div className="mt-1 max-w-[90%] px-1">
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
        <div className="mb-2 rounded-2xl border border-amber-500/35 bg-amber-500/[0.08] p-4 text-xs space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-amber-300">
                🛟 急救提示 · {rescueCard.coreConcept}
              </span>
              <span className="rounded bg-zinc-900 px-2 py-0.5 text-[10.5px] text-emerald-300">
                ✓ 已自动记入防穿帮账本（🟡 待巩固）
              </span>
            </div>
            <button type="button" onClick={() => setRescueCard(null)} className="text-zinc-400 hover:text-white">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <p className="leading-relaxed text-zinc-100">
            <strong className="text-emerald-300">3 句大白话救命思路：</strong>
            {rescueCard.plainRescue3Sentences}
          </p>
          <p className="text-amber-200/90">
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
              className="minimal-btn-secondary rounded-lg px-2.5 py-1 text-[11px]"
            >
              把大白话思路填入输入框改写成自己的话
            </button>
            <button
              type="button"
              onClick={() => {
                const retryPrompt = `刚才那题我复盘清楚了，请用这个新问法再考我一次：「${rescueCard.retryQuestion}」`;
                sendMessage(retryPrompt);
              }}
              className="flex items-center gap-1 rounded-lg bg-amber-400 px-2.5 py-1 text-[11px] font-semibold text-zinc-950 hover:bg-amber-300"
            >
              <RotateCcw className="h-3 w-3" />
              换个问法立刻再考我一次
            </button>
          </div>
        </div>
      )}

      {/* 底部输入栏：语音口述 + 我卡壳了 + 发送 */}
      {session.stage !== 'completed' && (
        <div className="space-y-1.5 pt-1">
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <button
              type="button"
              disabled={rescuing || streaming}
              onClick={handleRequestRescue}
              className="flex items-center gap-1 rounded-lg border border-amber-500/35 bg-amber-500/10 px-2.5 py-1 text-[11px] font-medium text-amber-300 transition hover:bg-amber-500/20 disabled:opacity-40"
            >
              {rescuing ? <Loader2 className="h-3 w-3 animate-spin" /> : <LifeBuoy className="h-3 w-3" />}
              {rescuing ? '正在生成 3 句大白话救命卡...' : '我卡壳了 · 教我 3 句大白话'}
            </button>

            <span className="text-[11px] text-zinc-500">
              {voiceSupported
                ? '推荐点右侧麦克风直接开口练表达（免费浏览器实时转文字）'
                : '可直接打字作答（回车发送，Shift+回车换行）'}
            </span>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage(input);
            }}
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
                  recording
                    ? '正在听你开口作答... 说完再点一次麦克风或直接按回车发送'
                    : session.stage === 'coding'
                    ? '可以在这里讲解解题思路与时间/空间复杂度，或在右侧运行后一键发给面试官...'
                    : '像真实面试一样用大白话作答即可（回车发送，Shift+回车换行）...'
                }
                className="flex-1 resize-none bg-transparent px-2.5 py-1.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
                disabled={streaming}
              />

              <button
                type="button"
                onClick={toggleVoiceInput}
                disabled={streaming}
                title={voiceSupported ? '语音口述转文字（推荐像真实面试一样开口说）' : '当前浏览器不支持语音识别'}
                className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition ${
                  recording
                    ? 'animate-pulse border-rose-500 bg-rose-500/20 text-rose-300'
                    : 'border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-zinc-600 hover:text-white'
                }`}
              >
                {recording ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              </button>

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
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-4 pb-12">
      {/* 极简顶部控制条 */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800/80 pb-3.5">
        <div className="flex items-center gap-3">
          <Link
            href={focusClaimText ? '/defense' : '/'}
            className="minimal-btn-secondary rounded-lg p-1.5 text-zinc-400"
            title="返回"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <h1 className="text-sm font-semibold text-white">{session.title}</h1>
            <p className="mt-0.5 text-xs text-zinc-500">{stageTitle}</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setInspectorOpen(true)}
            className="minimal-btn-secondary inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium"
          >
            <PanelRightOpen className="h-3.5 w-3.5 text-zinc-400" />
            评分与进度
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

      {/* 单点红灯成功转绿灯庆祝条 */}
      {claimDefendedBanner && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-3 text-xs text-emerald-200">
          <span className="flex items-center gap-2 font-semibold">
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
            🎉 恭喜！这条简历要点你已硬扛过关，防穿帮账本已自动为你点亮 🟢 绿灯！
          </span>
          <Link
            href="/defense"
            className="rounded-lg bg-emerald-400 px-3 py-1 text-xs font-semibold text-zinc-950 hover:bg-emerald-300"
          >
            回账本消灭下一盏红灯 →
          </Link>
        </div>
      )}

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
        <div className="flex items-center justify-between rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-300">
          <span>{error}</span>
          <button type="button" onClick={() => setError('')}>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* 场景一：语音压力技术面（干净单栏沉浸态，无僵硬 3D 数字人） */}
      {session.stage === 'project_deep_dive' && (
        <div className="mx-auto max-w-3xl space-y-3.5">
          {renderInterviewerStatusBar()}
          {renderConversationPane('h-[calc(100vh-280px)] min-h-[420px]')}
        </div>
      )}

      {/* 场景二：在线编程面试双栏 */}
      {session.stage === 'coding' && (
        <div className="grid gap-5 lg:grid-cols-12">
          <div className="flex flex-col gap-3 lg:col-span-5">
            {renderInterviewerStatusBar()}
            {renderConversationPane('h-[600px]')}
          </div>

          <div className="lg:col-span-7">
            <CodeSandboxPanel
              problems={problems}
              activeSlug={activeSlug}
              onSelectSlug={(slug) => setActiveSlug(slug)}
              targetRole={session.targetRole}
              sessionId={session.id}
              onSendResultToInterviewer={(promptText, codeCtx) =>
                sendMessage(promptText, codeCtx)
              }
            />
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
                  <span className="text-xs font-medium text-zinc-400">本场面试综合评估</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleCopyMarkdown}
                      className="minimal-btn-secondary inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium"
                    >
                      {copiedReport ? (
                        <>
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                          已复制笔记
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          复制复盘笔记
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={handleExportMarkdown}
                      className="minimal-btn-primary inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold"
                    >
                      <Download className="h-3.5 w-3.5" />
                      导出 Markdown
                    </button>
                  </div>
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
                  <div className="mb-2 text-xs font-medium text-amber-400">待加强短板（已同步防穿帮账本）</div>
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

          <div className="grid gap-5 lg:grid-cols-12">
            <div className="minimal-card space-y-3 rounded-2xl p-6 lg:col-span-8">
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

            <div className="minimal-card flex flex-col justify-between rounded-2xl p-6 lg:col-span-4">
              <div>
                <h2 className="mb-3 text-sm font-semibold text-white">未来 7 天针对性提分计划</h2>
                <ul className="space-y-2.5 text-xs leading-relaxed text-zinc-300">
                  {session.debriefReport.studyPlan7Days.map((p, i) => (
                    <li key={i} className="rounded-lg bg-zinc-950/60 p-3">
                      {p}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="mt-5 space-y-2 border-t border-zinc-800 pt-4">
                <Link
                  href="/defense"
                  className="minimal-btn-primary flex w-full items-center justify-center rounded-xl py-2.5 text-xs font-semibold"
                >
                  前往防穿帮账本巩固本场薄弱项
                </Link>
                <Link
                  href="/"
                  className="minimal-btn-secondary flex w-full items-center justify-center rounded-xl py-2 text-xs font-medium"
                >
                  返回简历工坊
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
        onManualUnlockCoding={handleManualUnlockCoding}
      />
    </div>
  );
}
