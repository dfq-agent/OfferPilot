'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX, Sparkles } from 'lucide-react';

export type AvatarEmotion = 'approving' | 'probing' | 'strict' | 'encouraging';

interface DigitalHumanStageProps {
  targetRole: string;
  emotion: AvatarEmotion;
  speaking: boolean;
  thinking: boolean;
  latestSpeechText: string;
  avgScore: number;
  directive?: string;
}

const EMOTION_META: Record<
  AvatarEmotion,
  {
    label: string;
    aura: string;
    glowClass: string;
    badgeClass: string;
    rimColor: string;
  }
> = {
  approving: {
    label: '认可点头 · 思路扎实',
    aura: '#34d399',
    glowClass: 'bg-emerald-400/20',
    badgeClass: 'border-emerald-400/30 bg-emerald-500/10 text-emerald-300',
    rimColor: '#34d399',
  },
  probing: {
    label: '深度追问 · 考察原理',
    aura: '#38bdf8',
    glowClass: 'bg-sky-400/20',
    badgeClass: 'border-sky-400/30 bg-sky-500/10 text-sky-300',
    rimColor: '#38bdf8',
  },
  encouraging: {
    label: '温和引导 · 给予锚点',
    aura: '#818cf8',
    glowClass: 'bg-indigo-400/20',
    badgeClass: 'border-indigo-400/30 bg-indigo-500/10 text-indigo-300',
    rimColor: '#818cf8',
  },
  strict: {
    label: '严谨质疑 · 锁定漏洞',
    aura: '#fbbf24',
    glowClass: 'bg-amber-400/20',
    badgeClass: 'border-amber-400/30 bg-amber-500/10 text-amber-300',
    rimColor: '#fbbf24',
  },
};

export function DigitalHumanStage({
  targetRole,
  emotion,
  speaking,
  thinking,
  latestSpeechText,
  avgScore,
  directive,
}: DigitalHumanStageProps) {
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [ttsSpeaking, setTtsSpeaking] = useState(false);
  const [blink, setBlink] = useState(false);
  const [mouthOpen, setMouthOpen] = useState(0); // 0..1 lip-sync articulation
  const lastSpokenRef = useRef<string>('');
  const meta = EMOTION_META[emotion] || EMOTION_META.probing;

  const isActivelySpeaking = speaking || ttsSpeaking;

  // 自然周期眨眼
  useEffect(() => {
    let blinkTimer: ReturnType<typeof setTimeout>;
    const scheduleBlink = () => {
      const wait = 2600 + Math.random() * 2800;
      blinkTimer = setTimeout(() => {
        setBlink(true);
        setTimeout(() => {
          setBlink(false);
          scheduleBlink();
        }, 145);
      }, wait);
    };
    scheduleBlink();
    return () => clearTimeout(blinkTimer);
  }, []);

  // 口型同步动画驱动（SSE 流式输出或语音播报时按真实节奏开合）
  useEffect(() => {
    if (!isActivelySpeaking) {
      setMouthOpen(0);
      return;
    }
    const id = setInterval(() => {
      setMouthOpen(0.22 + Math.random() * 0.78);
    }, 105);
    return () => clearInterval(id);
  }, [isActivelySpeaking]);

  // 浏览器原生中文语音合成（零成本 TTS），当面试官生成完一句完整回复后自动朗读
  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (!voiceEnabled) {
      window.speechSynthesis.cancel();
      setTtsSpeaking(false);
      return;
    }
    if (speaking || !latestSpeechText.trim()) return;
    if (latestSpeechText === lastSpokenRef.current) return;

    lastSpokenRef.current = latestSpeechText;
    const cleanText = latestSpeechText
      .replace(/[*#`>_~\[\]]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 320);

    if (!cleanText) return;

    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(cleanText);
      utter.lang = 'zh-CN';
      utter.rate = 1.08;
      utter.pitch = 1.0;

      const voices = window.speechSynthesis.getVoices();
      const zhVoice =
        voices.find((v) => /zh[-_]CN/i.test(v.lang) && /(Xiaoxiao|Yunxi|Yunjian|Natural|Microsoft)/i.test(v.name)) ||
        voices.find((v) => /zh/i.test(v.lang));
      if (zhVoice) utter.voice = zhVoice;

      utter.onstart = () => setTtsSpeaking(true);
      utter.onend = () => setTtsSpeaking(false);
      utter.onerror = () => setTtsSpeaking(false);
      window.speechSynthesis.speak(utter);
    } catch {
      setTtsSpeaking(false);
    }
  }, [latestSpeechText, speaking, voiceEnabled]);

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const toggleVoice = () => {
    setVoiceEnabled((prev) => {
      const next = !prev;
      if (!next && typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        setTtsSpeaking(false);
      }
      return next;
    });
  };

  // 动态眉毛路径与微笑弧度（由 Critic 评分实时驱动微表情）
  const leftBrowPath =
    emotion === 'strict'
      ? 'M 94 98 Q 104 95 113 101'
      : emotion === 'approving'
      ? 'M 94 96 Q 104 91 113 95'
      : emotion === 'encouraging'
      ? 'M 94 97 Q 104 92 113 96'
      : 'M 94 97 Q 104 94 113 97';

  const rightBrowPath =
    emotion === 'strict'
      ? 'M 147 101 Q 156 95 166 98'
      : emotion === 'approving'
      ? 'M 147 95 Q 156 91 166 96'
      : emotion === 'encouraging'
      ? 'M 147 96 Q 156 92 166 97'
      : 'M 147 97 Q 156 94 166 97';

  const mouthY = 148;
  const mouthHeight = Math.round(mouthOpen * 11);
  const smileCurve =
    emotion === 'approving' ? 6 : emotion === 'encouraging' ? 4 : emotion === 'strict' ? -2 : 1;

  const captionSnippet = latestSpeechText
    .replace(/[*#`]/g, '')
    .replace(/\n+/g, ' ')
    .trim();

  return (
    <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-[#070b14]">
      {/* Subtle studio cyber grid + scanline */}
      <div
        className="pointer-events-none absolute inset-0 opacity-35"
        style={{
          backgroundImage:
            'linear-gradient(rgba(56,189,248,0.06) 1px, transparent 1px), linear-gradient(90deg, rgba(56,189,248,0.06) 1px, transparent 1px)',
          backgroundSize: '26px 26px',
        }}
      />
      <div
        className={`pointer-events-none absolute -top-12 left-1/2 h-44 w-72 -translate-x-1/2 rounded-full blur-3xl transition-colors duration-700 ${meta.glowClass}`}
      />
      {thinking && (
        <div className="animate-scan-beam pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-transparent via-sky-400/15 to-transparent" />
      )}

      {/* Top Studio HUD Header */}
      <div className="relative z-10 flex items-center justify-between border-b border-white/[0.06] px-4 py-2.5">
        <div className="flex items-center gap-2">
          <span
            className={`h-2 w-2 rounded-full ${
              isActivelySpeaking
                ? 'animate-ping bg-sky-400'
                : thinking
                ? 'animate-pulse bg-indigo-400'
                : 'bg-emerald-400'
            }`}
          />
          <span className="font-mono text-[10px] font-semibold tracking-widest text-slate-300 uppercase">
            DIGITAL INTERVIEWER · LIVE
          </span>
          <span className="hidden text-[11px] text-slate-500 sm:inline">
            | {targetRole}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-medium transition-colors duration-500 ${meta.badgeClass}`}
          >
            <Sparkles className="h-2.5 w-2.5" />
            {meta.label}
          </span>
          <button
            type="button"
            onClick={toggleVoice}
            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition ${
              voiceEnabled
                ? 'border-sky-400/30 bg-sky-500/15 text-sky-300 hover:bg-sky-500/25'
                : 'border-white/10 bg-white/5 text-slate-400 hover:text-slate-200'
            }`}
            title={voiceEnabled ? '点击静音（仅保留文字）' : '开启数字人实时语音播报'}
          >
            {voiceEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">{voiceEnabled ? '语音开' : '已静音'}</span>
          </button>
        </div>
      </div>

      {/* Main Digital Human Viewport */}
      <div className="relative z-10 grid items-center gap-4 px-4 py-3.5 sm:grid-cols-12">
        {/* Left/Center Holographic Portrait */}
        <div className="relative flex items-center justify-center sm:col-span-5">
          {/* Concentric reactive aura rings */}
          <div className="relative flex h-[178px] w-[178px] items-center justify-center">
            <svg
              viewBox="0 0 260 240"
              className="h-full w-full overflow-visible"
              aria-label="数字人面试官实时形象"
            >
              <defs>
                <radialGradient id="avatarHalo" cx="50%" cy="48%" r="52%">
                  <stop offset="0%" stopColor={meta.aura} stopOpacity="0.28" />
                  <stop offset="68%" stopColor={meta.aura} stopOpacity="0.06" />
                  <stop offset="100%" stopColor={meta.aura} stopOpacity="0" />
                </radialGradient>
                <linearGradient id="skinTone" x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor="#f5d7c4" />
                  <stop offset="100%" stopColor="#e2b49a" />
                </linearGradient>
                <linearGradient id="suitGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#1e293b" />
                  <stop offset="100%" stopColor="#0f172a" />
                </linearGradient>
                <linearGradient id="hairGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor="#1e293b" />
                  <stop offset="100%" stopColor="#090d18" />
                </linearGradient>
                <clipPath id="portraitFrame">
                  <circle cx="130" cy="120" r="102" />
                </clipPath>
              </defs>

              {/* Outer holographic HUD ring */}
              <circle
                cx="130"
                cy="120"
                r="112"
                fill="none"
                stroke={meta.aura}
                strokeOpacity={isActivelySpeaking ? 0.55 : 0.22}
                strokeWidth="1.2"
                strokeDasharray="16 8 4 8"
                className="animate-orbit-slow"
              />
              <circle
                cx="130"
                cy="120"
                r="103"
                fill="url(#avatarHalo)"
                stroke={meta.aura}
                strokeOpacity="0.38"
                strokeWidth="1.5"
              />

              {/* Stylized Tech Interviewer Portrait inside Circular Glass Frame */}
              <g clipPath="url(#portraitFrame)">
                {/* Dark studio backdrop inside portrait */}
                <rect x="20" y="15" width="220" height="220" fill="#0b1220" />
                <circle cx="130" cy="115" r="88" fill="url(#avatarHalo)" />

                <g className="animate-breathe">
                  {/* Shoulders & Modern Tech Blazer */}
                  <path
                    d="M 46 230 C 52 184, 84 168, 130 168 C 176 168, 208 184, 214 230 Z"
                    fill="url(#suitGrad)"
                    stroke={meta.rimColor}
                    strokeOpacity="0.35"
                    strokeWidth="1.2"
                  />
                  {/* Minimalist inner mock-neck shirt */}
                  <path
                    d="M 105 170 L 130 202 L 155 170 Z"
                    fill="#e2e8f0"
                    fillOpacity="0.92"
                  />
                  {/* Subtle lapel tech lines */}
                  <path d="M 105 170 L 118 218" stroke="#334155" strokeWidth="2" />
                  <path d="M 155 170 L 142 218" stroke="#334155" strokeWidth="2" />
                  {/* Collar LED pin */}
                  <circle cx="152" cy="192" r="2.6" fill={meta.aura} />

                  {/* Neck */}
                  <rect x="117" y="148" width="26" height="28" rx="10" fill="#d9a88c" />

                  {/* Ears + Sleek Tech Ear-piece */}
                  <ellipse cx="83" cy="116" rx="7" ry="11" fill="#e5b89e" />
                  <ellipse cx="177" cy="116" rx="7" ry="11" fill="#e5b89e" />
                  <rect x="174" y="112" width="6" height="12" rx="3" fill="#0f172a" stroke={meta.aura} strokeWidth="1" />

                  {/* Head / Face contour */}
                  <path
                    d="M 86 100 C 86 64, 174 64, 174 100 C 174 136, 156 162, 130 162 C 104 162, 86 136, 86 100 Z"
                    fill="url(#skinTone)"
                  />

                  {/* Subtle studio rim lighting along cheek */}
                  <path
                    d="M 171 98 C 171 131, 155 156, 132 160"
                    fill="none"
                    stroke={meta.rimColor}
                    strokeOpacity="0.45"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                  />

                  {/* Crisp Modern Hair */}
                  <path
                    d="M 82 104 C 79 68, 102 48, 132 48 C 164 48, 182 68, 178 104 C 174 86, 165 76, 149 74 C 134 72, 121 79, 106 80 C 94 81, 87 91, 82 104 Z"
                    fill="url(#hairGrad)"
                  />
                  {/* Hair sheen accent */}
                  <path
                    d="M 106 58 Q 130 51 154 60"
                    fill="none"
                    stroke="#38bdf8"
                    strokeOpacity="0.25"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />

                  {/* Ultra-minimalist Tech Glasses frame */}
                  <rect
                    x="92"
                    y="104"
                    width="30"
                    height="18"
                    rx="5"
                    fill="rgba(56,189,248,0.06)"
                    stroke="#334155"
                    strokeWidth="1.6"
                  />
                  <rect
                    x="138"
                    y="104"
                    width="30"
                    height="18"
                    rx="5"
                    fill="rgba(56,189,248,0.06)"
                    stroke="#334155"
                    strokeWidth="1.6"
                  />
                  <line x1="122" y1="112" x2="138" y2="112" stroke="#334155" strokeWidth="1.6" />

                  {/* Dynamic Eyebrows */}
                  <path
                    d={leftBrowPath}
                    fill="none"
                    stroke="#1e293b"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                  />
                  <path
                    d={rightBrowPath}
                    fill="none"
                    stroke="#1e293b"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                  />

                  {/* Eyes with natural blinking */}
                  {blink ? (
                    <>
                      <path d="M 99 113 Q 107 116 115 113" fill="none" stroke="#0f172a" strokeWidth="2.2" strokeLinecap="round" />
                      <path d="M 145 113 Q 153 116 161 113" fill="none" stroke="#0f172a" strokeWidth="2.2" strokeLinecap="round" />
                    </>
                  ) : (
                    <>
                      <ellipse cx="107" cy="113" rx="6.2" ry="4.6" fill="#ffffff" />
                      <circle cx="107.5" cy="113" r="3" fill="#0f172a" />
                      <circle cx="108.8" cy="111.7" r="1" fill="#38bdf8" />

                      <ellipse cx="153" cy="113" rx="6.2" ry="4.6" fill="#ffffff" />
                      <circle cx="152.5" cy="113" r="3" fill="#0f172a" />
                      <circle cx="153.8" cy="111.7" r="1" fill="#38bdf8" />
                    </>
                  )}

                  {/* Subtle Nose */}
                  <path
                    d="M 130 116 L 128 131 Q 130 133 133 131"
                    fill="none"
                    stroke="#c69275"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                  />

                  {/* Dynamic Lip-Sync Mouth */}
                  {isActivelySpeaking && mouthHeight > 2 ? (
                    <g>
                      <ellipse
                        cx="130"
                        cy={mouthY}
                        rx={9 + mouthOpen * 3}
                        ry={Math.max(2.5, mouthHeight / 2)}
                        fill="#7f1d1d"
                        stroke="#a85549"
                        strokeWidth="1.2"
                      />
                      <path
                        d={`M ${123} ${mouthY - mouthHeight / 3} Q 130 ${mouthY - mouthHeight / 3 + 1.5} ${137} ${mouthY - mouthHeight / 3}`}
                        stroke="#f8fafc"
                        strokeWidth="1.6"
                        strokeLinecap="round"
                      />
                    </g>
                  ) : (
                    <path
                      d={`M 118 ${mouthY} Q 130 ${mouthY + smileCurve} 142 ${mouthY}`}
                      fill="none"
                      stroke="#9a5547"
                      strokeWidth="2.3"
                      strokeLinecap="round"
                    />
                  )}
                </g>
              </g>
            </svg>
          </div>
        </div>

        {/* Right Telemetry + Equalizer + Live Subtitle */}
        <div className="space-y-2.5 sm:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-sm font-semibold text-white">
                数字人主面试官 · Staff Engineer
              </div>
              <div className="mt-0.5 text-[11px] text-slate-400">
                实时接收后台评分官 Critic 情绪与指令驱动 · 综合评分{' '}
                <span className="font-mono font-semibold text-sky-300">{avgScore}</span>
              </div>
            </div>

            {/* Live Audio Equalizer Waveform */}
            <div className="flex h-7 items-center gap-[3px] rounded-lg border border-white/10 bg-white/[0.03] px-2.5">
              {[0.35, 0.75, 0.5, 1, 0.6, 0.9, 0.45, 0.85, 0.55, 0.7].map((h, i) => (
                <span
                  key={i}
                  className="w-[2.5px] rounded-full transition-all duration-150"
                  style={{
                    backgroundColor: isActivelySpeaking ? meta.aura : 'rgba(148,163,184,0.35)',
                    height: isActivelySpeaking
                      ? `${Math.max(4, Math.round((h * 0.6 + mouthOpen * 0.4) * 20))}px`
                      : '4px',
                  }}
                />
              ))}
            </div>
          </div>

          {/* Synchronized Subtitle Box */}
          <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] px-3.5 py-2.5">
            <div className="mb-1 flex items-center justify-between text-[10px] font-medium tracking-wider text-slate-500 uppercase">
              <span>{isActivelySpeaking ? '正在语音播报' : thinking ? '多智能体协同思考中' : '实时字幕'}</span>
              <span className="font-mono text-sky-400/80">
                {isActivelySpeaking ? 'LIP-SYNC ACTIVE' : 'STANDBY'}
              </span>
            </div>
            <p className="line-clamp-3 text-xs leading-relaxed text-slate-200">
              {thinking && !captionSnippet
                ? '正在整合后台评分官 Critic 评分与源码证据，准备下一轮精准追问...'
                : captionSnippet || '你好，我是你的数字人技术面试官，请开始陈述你的核心项目。'}
            </p>
          </div>

          {directive && (
            <div className="flex items-center gap-2 rounded-lg border border-sky-400/20 bg-sky-500/[0.07] px-3 py-1.5 text-[11px] text-sky-200/90">
              <span className="shrink-0 font-mono text-[10px] font-bold text-sky-400">
                CRITIC→AVATAR
              </span>
              <span className="truncate">{directive}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
