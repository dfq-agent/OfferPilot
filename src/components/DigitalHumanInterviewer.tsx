'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Mic,
  Radio,
  RotateCcw,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { AvatarEmotion } from '@/lib/agents/interview-shared';

interface DigitalHumanInterviewerProps {
  targetRole: string;
  latestAssistantText: string;
  streaming: boolean;
  emotion: AvatarEmotion;
  avgScore: number;
  criticSummary?: string;
  nextDirective?: string;
}

const EMOTION_META: Record<
  AvatarEmotion,
  {
    label: string;
    ring: string;
    glow: string;
    badge: string;
    subtext: string;
  }
> = {
  neutral: {
    label: '专注聆听',
    ring: 'from-blue-500/40 via-cyan-400/20 to-indigo-500/40',
    glow: 'bg-blue-500/20',
    badge: 'border-blue-400/30 bg-blue-500/15 text-blue-200',
    subtext: '等待候选人回答并准备追问',
  },
  approving: {
    label: '赞许微笑',
    ring: 'from-emerald-400/60 via-teal-400/30 to-cyan-400/50',
    glow: 'bg-emerald-500/25',
    badge: 'border-emerald-400/35 bg-emerald-500/15 text-emerald-200',
    subtext: 'Critic 判定回答深度达标',
  },
  probing: {
    label: '深挖思索',
    ring: 'from-indigo-400/55 via-violet-400/30 to-blue-400/50',
    glow: 'bg-indigo-500/25',
    badge: 'border-indigo-400/35 bg-indigo-500/15 text-indigo-200',
    subtext: '顺着源码与底层原理继续深挖',
  },
  strict: {
    label: '严肃追问',
    ring: 'from-amber-400/60 via-orange-400/30 to-rose-400/50',
    glow: 'bg-amber-500/25',
    badge: 'border-amber-400/40 bg-amber-500/15 text-amber-200',
    subtext: 'Critic 检测到关键短板，启动补考引导',
  },
};

function sanitizeForSpeech(text: string): string {
  return text
    .replace(/\*\*|__|`|#+/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

export function DigitalHumanInterviewer({
  targetRole,
  latestAssistantText,
  streaming,
  emotion,
  avgScore,
  criticSummary,
  nextDirective,
}: DigitalHumanInterviewerProps) {
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [speechRate, setSpeechRate] = useState<1 | 1.2>(1);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [visemeFrame, setVisemeFrame] = useState(0);
  const lastSpokenRef = useRef<string>('');
  const wasStreamingRef = useRef<boolean>(false);

  const activeSpeaking = streaming || isSpeaking;
  const meta = EMOTION_META[emotion] || EMOTION_META.neutral;

  // 动态口型帧驱动（无论在流式吐字还是语音播报期间，嘴巴都平滑自然张合）
  useEffect(() => {
    if (!activeSpeaking) {
      setVisemeFrame(0);
      return;
    }
    const timer = window.setInterval(() => {
      setVisemeFrame((prev) => (prev + 1) % 6);
    }, 135);
    return () => window.clearInterval(timer);
  }, [activeSpeaking]);

  const speakText = (raw: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const clean = sanitizeForSpeech(raw);
    if (!clean) return;
    window.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(clean);
    utterance.lang = 'zh-CN';
    utterance.rate = speechRate;
    utterance.pitch = 1.0;

    // 优先选择自然度最高的中文系统人声
    const voices = window.speechSynthesis.getVoices();
    const preferred =
      voices.find((v) => /zh[-_]?CN/i.test(v.lang) && /(Xiaoxiao|Yunxi|Yunjian|Natural|Online|Google)/i.test(v.name)) ||
      voices.find((v) => /zh/i.test(v.lang));
    if (preferred) utterance.voice = preferred;

    utterance.onstart = () => setIsSpeaking(true);
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);

    window.speechSynthesis.speak(utterance);
  };

  // 流式结束时自动触发数字人中文语音播报（避免每吐一个字打断）
  useEffect(() => {
    if (streaming) {
      wasStreamingRef.current = true;
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      setIsSpeaking(false);
      return;
    }

    if (
      wasStreamingRef.current &&
      voiceEnabled &&
      latestAssistantText.trim().length > 0 &&
      latestAssistantText !== lastSpokenRef.current
    ) {
      lastSpokenRef.current = latestAssistantText;
      wasStreamingRef.current = false;
      speakText(latestAssistantText);
    }
  }, [streaming, latestAssistantText, voiceEnabled, speechRate]);

  // 组件卸载时停止播报
  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const handleToggleVoice = () => {
    const next = !voiceEnabled;
    setVoiceEnabled(next);
    if (!next && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
    }
  };

  // 根据情绪与口型帧计算精细 SVG 表情路径
  const faceRig = useMemo(() => {
    // 眉毛角度
    const leftBrow =
      emotion === 'approving'
        ? 'M 74 87 Q 84 82 93 86'
        : emotion === 'strict'
        ? 'M 74 84 Q 84 88 94 90'
        : emotion === 'probing'
        ? 'M 74 87 Q 84 83 93 87'
        : 'M 74 87 Q 84 85 93 87';

    const rightBrow =
      emotion === 'approving'
        ? 'M 107 86 Q 116 82 126 87'
        : emotion === 'strict'
        ? 'M 106 90 Q 116 88 126 84'
        : emotion === 'probing'
        ? 'M 107 85 Q 116 81 126 85'
        : 'M 107 87 Q 116 85 126 87';

    // 嘴巴静态/播报口型（6 帧自然开合）
    const openHeights = [0, 3.5, 6.5, 2.5, 5.5, 3];
    const openH = activeSpeaking ? openHeights[visemeFrame] : 0;

    let mouthPath = 'M 89 124 Q 100 128 111 124';
    if (emotion === 'approving' && !activeSpeaking) {
      mouthPath = 'M 87 123 Q 100 132 113 123';
    } else if (emotion === 'strict' && !activeSpeaking) {
      mouthPath = 'M 90 126 Q 100 123.5 110 126';
    } else if (emotion === 'probing' && !activeSpeaking) {
      mouthPath = 'M 90 125 Q 101 127 111 124';
    }

    return { leftBrow, rightBrow, mouthPath, openH };
  }, [emotion, activeSpeaking, visemeFrame]);

  const captionPreview = useMemo(() => {
    const clean = sanitizeForSpeech(latestAssistantText);
    if (!clean) return '正在准备你的本场面试开场问题...';
    return clean.length > 74 ? `${clean.slice(-74)}` : clean;
  }, [latestAssistantText]);

  return (
    <div className="obsidian-grid relative overflow-hidden rounded-2xl border border-slate-800/90 text-white shadow-lg">
      {/* Studio Volumetric Glow */}
      <div
        className={`pointer-events-none absolute -top-12 left-1/4 h-44 w-56 rounded-full blur-3xl transition-colors duration-700 ${meta.glow}`}
      />
      <div className="pointer-events-none absolute right-0 bottom-0 h-32 w-48 rounded-full bg-blue-600/10 blur-3xl" />

      <div className="relative z-10 grid items-center gap-4 p-4 sm:grid-cols-12">
        {/* Left: Digital Human Studio Portrait */}
        <div className="flex flex-col items-center sm:col-span-5">
          <div className="relative flex items-center justify-center">
            {/* Outer Animated Rim Light */}
            <div
              className={`rounded-full bg-gradient-to-tr p-[2.5px] shadow-2xl transition-all duration-700 ${meta.ring}`}
            >
              <div className="relative h-36 w-36 overflow-hidden rounded-full bg-gradient-to-b from-[#131926] via-[#0F1420] to-[#0A0D14] ring-1 ring-white/10">
                {/* Subtle Studio Monitor Bokeh */}
                <div className="absolute top-3 right-4 h-8 w-8 rounded-full bg-blue-400/15 blur-md" />
                <div className="absolute bottom-6 left-3 h-10 w-10 rounded-full bg-indigo-400/15 blur-md" />

                {/* Art-Directed Interactive Vector Digital Human */}
                <svg
                  viewBox="0 0 200 200"
                  className={`h-full w-full ${
                    emotion === 'approving'
                      ? 'animate-avatar-nod'
                      : 'animate-avatar-breathe'
                  }`}
                  aria-label="OfferPilot 数字人技术面试官"
                >
                  <defs>
                    <linearGradient id="skinTone" x1="0%" y1="0%" x2="0%" y2="100%">
                      <stop offset="0%" stopColor="#F8D8C2" />
                      <stop offset="70%" stopColor="#EDC3A7" />
                      <stop offset="100%" stopColor="#DDA98A" />
                    </linearGradient>
                    <linearGradient id="hairGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#1E2433" />
                      <stop offset="60%" stopColor="#111622" />
                      <stop offset="100%" stopColor="#28334A" />
                    </linearGradient>
                    <linearGradient id="suitGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#1E293B" />
                      <stop offset="100%" stopColor="#0F172A" />
                    </linearGradient>
                    <linearGradient id="rimLight" x1="0%" y1="0%" x2="100%" y2="0%">
                      <stop offset="0%" stopColor="#60A5FA" stopOpacity="0.55" />
                      <stop offset="100%" stopColor="#34D399" stopOpacity="0.1" />
                    </linearGradient>
                  </defs>

                  {/* Tailored Blazer & Shoulders */}
                  <path
                    d="M 28 205 C 32 162 56 149 82 146 L 100 158 L 118 146 C 144 149 168 162 172 205 Z"
                    fill="url(#suitGrad)"
                  />
                  {/* Subtle Rim Highlight on Left Shoulder */}
                  <path
                    d="M 32 198 C 36 164 58 151 82 147"
                    fill="none"
                    stroke="url(#rimLight)"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  />
                  {/* Crisp White Shirt Collar + Minimalist Tie */}
                  <path d="M 83 145 L 100 176 L 117 145 L 100 153 Z" fill="#F1F5F9" />
                  <path d="M 96 155 L 104 155 L 106 184 L 100 192 L 94 184 Z" fill="#2563EB" />

                  {/* Neck & Chin Shadow */}
                  <rect x="88" y="128" width="24" height="24" rx="10" fill="#DDA98A" />
                  <path d="M 88 134 Q 100 144 112 134 L 112 139 Q 100 148 88 139 Z" fill="#C48F70" opacity="0.55" />

                  {/* Ears */}
                  <ellipse cx="62" cy="102" rx="6" ry="10" fill="#E8BA9D" />
                  <ellipse cx="138" cy="102" rx="6" ry="10" fill="#E8BA9D" />

                  {/* Studio Headphone Earpiece (Subtle Tech Detail) */}
                  <rect x="56" y="96" width="5" height="13" rx="2.5" fill="#3B82F6" />
                  <path d="M 59 109 Q 62 121 76 123" fill="none" stroke="#60A5FA" strokeWidth="1.5" opacity="0.85" />

                  {/* Face Contour */}
                  <path
                    d="M 64 84 C 64 56 136 56 136 84 C 136 114 126 136 100 140 C 74 136 64 114 64 84 Z"
                    fill="url(#skinTone)"
                  />

                  {/* Natural Cheek Warmth */}
                  <ellipse cx="77" cy="112" rx="8" ry="4" fill="#F48A7E" opacity={emotion === 'approving' ? '0.24' : '0.12'} />
                  <ellipse cx="123" cy="112" rx="8" ry="4" fill="#F48A7E" opacity={emotion === 'approving' ? '0.24' : '0.12'} />

                  {/* Modern Layered Hair */}
                  <path
                    d="M 61 88 C 58 56 76 38 102 38 C 128 38 142 56 139 88 C 136 74 130 64 119 60 C 107 65 90 66 75 61 C 68 67 64 76 61 88 Z"
                    fill="url(#hairGrad)"
                  />
                  {/* Hair Specular Reflection */}
                  <path
                    d="M 78 48 Q 98 42 118 49"
                    fill="none"
                    stroke="#64748B"
                    strokeWidth="2"
                    strokeLinecap="round"
                    opacity="0.4"
                  />

                  {/* Reactive Eyebrows */}
                  <path d={faceRig.leftBrow} fill="none" stroke="#1E293B" strokeWidth="2.8" strokeLinecap="round" />
                  <path d={faceRig.rightBrow} fill="none" stroke="#1E293B" strokeWidth="2.8" strokeLinecap="round" />

                  {/* Blinking Eyes */}
                  <g className="animate-avatar-blink">
                    <ellipse cx="84" cy="99" rx="6.2" ry="4.5" fill="#FFFFFF" />
                    <circle cx="84.8" cy="99" r="3" fill="#0F172A" />
                    <circle cx="86" cy="97.8" r="1.1" fill="#FFFFFF" />

                    <ellipse cx="116" cy="99" rx="6.2" ry="4.5" fill="#FFFFFF" />
                    <circle cx="116.8" cy="99" r="3" fill="#0F172A" />
                    <circle cx="118" cy="97.8" r="1.1" fill="#FFFFFF" />
                  </g>

                  {/* Sleek Titanium Eyeglasses */}
                  <g stroke="#94A3B8" strokeWidth="1.6" fill="rgba(147, 197, 253, 0.08)">
                    <rect x="72" y="92" width="23" height="15" rx="4.5" />
                    <rect x="105" y="92" width="23" height="15" rx="4.5" />
                    <line x1="95" y1="99" x2="105" y2="99" />
                    <line x1="65" y1="98" x2="72" y2="98" />
                    <line x1="128" y1="98" x2="135" y2="98" />
                  </g>
                  {/* Lens Sheen */}
                  <line x1="76" y1="95" x2="80" y2="99" stroke="#FFFFFF" strokeWidth="1.2" opacity="0.45" strokeLinecap="round" />
                  <line x1="109" y1="95" x2="113" y2="99" stroke="#FFFFFF" strokeWidth="1.2" opacity="0.45" strokeLinecap="round" />

                  {/* Subtle Nose */}
                  <path d="M 100 102 L 98 113 Q 100 115 103 113" fill="none" stroke="#C58F70" strokeWidth="1.8" strokeLinecap="round" />

                  {/* Dynamic Lip-Sync Mouth */}
                  {faceRig.openH > 0 ? (
                    <g>
                      <path
                        d={`M 90 124 Q 100 ${123 - faceRig.openH * 0.3} 110 124 Q 100 ${125 + faceRig.openH * 1.65} 90 124 Z`}
                        fill="#7F1D1D"
                      />
                      <path
                        d={`M 92 124 Q 100 ${124 + faceRig.openH * 0.45} 108 124`}
                        fill="none"
                        stroke="#F8FAFC"
                        strokeWidth="1.5"
                        opacity="0.85"
                      />
                    </g>
                  ) : (
                    <path
                      d={faceRig.mouthPath}
                      fill="none"
                      stroke="#9A4A40"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                    />
                  )}
                </svg>

                {/* Live Voice Audio Spectrum Bars overlaid cleanly at bottom */}
                <div className="absolute right-0 bottom-2 left-0 flex items-end justify-center gap-1">
                  {[0, 1, 2, 3, 4].map((bar) => (
                    <span
                      key={bar}
                      style={{
                        animationDelay: `${bar * 0.11}s`,
                        height: activeSpeaking ? `${8 + ((bar * 5) % 9)}px` : '3px',
                      }}
                      className={`w-1 rounded-full transition-all ${
                        activeSpeaking
                          ? 'animate-voice-bar bg-blue-400 shadow-[0_0_8px_rgba(96,165,250,0.9)]'
                          : 'bg-slate-600/70'
                      }`}
                    />
                  ))}
                </div>
              </div>
            </div>

            {/* Live Status Pill */}
            <span className="absolute -bottom-2 inline-flex items-center gap-1 rounded-full border border-white/15 bg-[#0F172A] px-2.5 py-0.5 text-[10px] font-bold tracking-wide text-slate-200 shadow-md">
              <Radio
                className={`h-3 w-3 ${
                  activeSpeaking ? 'animate-pulse text-emerald-400' : 'text-blue-400'
                }`}
              />
              {streaming ? '思考播报中' : isSpeaking ? '语音播报中' : '在线聆听'}
            </span>
          </div>
        </div>

        {/* Right: Digital Human Controls, Emotion Linkage & Live Subtitles */}
        <div className="space-y-2.5 sm:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold tracking-tight text-white">
                  AI 数字人技术面试官
                </span>
                <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${meta.badge}`}>
                  神态：{meta.label}
                </span>
              </div>
              <p className="mt-0.5 text-[11px] text-slate-400">
                {targetRole} · 情绪由 Critic 实时驱动（当前均分 {avgScore}）
              </p>
            </div>

            {/* Voice Broadcast Controls */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleToggleVoice}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                  voiceEnabled
                    ? 'border-blue-400/35 bg-blue-500/15 text-blue-200 hover:bg-blue-500/25'
                    : 'border-white/10 bg-white/5 text-slate-400 hover:text-white'
                }`}
                title="开启/关闭数字人中文语音播报"
              >
                {voiceEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
                {voiceEnabled ? '语音开' : '已静音'}
              </button>

              <button
                type="button"
                onClick={() => setSpeechRate((r) => (r === 1 ? 1.2 : 1))}
                className="rounded-lg border border-white/10 bg-white/5 px-2 py-1 font-mono text-[10px] font-semibold text-slate-300 transition hover:bg-white/10"
                title="切换语速"
              >
                {speechRate.toFixed(1)}x
              </button>

              <button
                type="button"
                onClick={() => speakText(latestAssistantText)}
                disabled={!latestAssistantText || streaming}
                className="rounded-lg border border-white/10 bg-white/5 p-1 text-slate-300 transition hover:bg-white/10 hover:text-white disabled:opacity-40"
                title="重播面试官当前提问"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Live Caption Strip */}
          <div className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-xs leading-relaxed text-slate-200">
            <div className="mb-1 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-blue-300">
              <Mic className="h-3 w-3" />
              数字人实时字幕
            </div>
            <p className="line-clamp-2 text-[11.5px] text-slate-200/95">{captionPreview}</p>
          </div>

          {/* Critic -> Digital Human Directive Telemetry */}
          {(nextDirective || criticSummary) && (
            <div className="flex items-start gap-2 rounded-xl border border-indigo-400/20 bg-indigo-500/10 px-3 py-2 text-[11px] text-indigo-100">
              <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-300" />
              <div className="min-w-0">
                <span className="font-semibold text-indigo-200">后台 Critic 实时指令：</span>
                <span className="text-slate-200">
                  {nextDirective || criticSummary}
                </span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
