'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Mic, Volume2, VolumeX } from 'lucide-react';
import type { AvatarEmotion } from '@/components/DigitalHumanStage';

interface InterviewerVideoFrameProps {
  targetRole: string;
  emotion: AvatarEmotion;
  speaking: boolean;
  thinking: boolean;
  latestSpeechText: string;
  compact?: boolean;
}

const EMOTION_SUBTLE: Record<AvatarEmotion, { text: string; ring: string }> = {
  approving: { text: '点头倾听', ring: 'rgba(52, 211, 153, 0.35)' },
  probing: { text: '追问细节', ring: 'rgba(255, 255, 255, 0.25)' },
  encouraging: { text: '引导思路', ring: 'rgba(161, 161, 170, 0.35)' },
  strict: { text: '深入核查', ring: 'rgba(251, 191, 36, 0.35)' },
};

export function InterviewerVideoFrame({
  targetRole,
  emotion,
  speaking,
  thinking,
  latestSpeechText,
  compact = false,
}: InterviewerVideoFrameProps) {
  // 默认静音（避免难听的浏览器机械朗读打扰，需语音时由用户手动开启）
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [ttsSpeaking, setTtsSpeaking] = useState(false);
  const lastSpokenRef = useRef('');
  const activeSpeaking = speaking || ttsSpeaking;
  const mood = EMOTION_SUBTLE[emotion] || EMOTION_SUBTLE.probing;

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

    const clean = latestSpeechText.replace(/[*#`>_~\[\]]/g, '').trim().slice(0, 320);
    if (!clean) return;
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(clean);
      u.lang = 'zh-CN';
      u.rate = 1.05;
      u.onstart = () => setTtsSpeaking(true);
      u.onend = () => setTtsSpeaking(false);
      u.onerror = () => setTtsSpeaking(false);
      window.speechSynthesis.speak(u);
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

  if (compact) {
    // 阶段二（在线写代码）：极简画中画连线条，把全部空间留给代码编辑器与对话
    return (
      <div className="flex items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-[#111114] px-3.5 py-2.5">
        <div className="flex items-center gap-2.5">
          <div className="relative flex h-8 w-8 items-center justify-center rounded-full bg-zinc-900 ring-1 ring-zinc-700">
            <span
              className={`h-2.5 w-2.5 rounded-full ${
                activeSpeaking ? 'animate-pulse bg-emerald-400' : 'bg-zinc-400'
              }`}
            />
          </div>
          <div>
            <div className="text-xs font-medium text-zinc-100">技术面试官</div>
            <div className="text-[11px] text-zinc-500">
              {activeSpeaking ? '正在点评代码...' : thinking ? '正在查看提交结果...' : '等待你提交代码'}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setVoiceEnabled((v) => !v)}
          className="rounded-lg border border-zinc-800 bg-zinc-900 p-1.5 text-zinc-400 transition hover:border-zinc-700 hover:text-zinc-200"
          title={voiceEnabled ? '关闭语音朗读' : '开启语音朗读'}
        >
          {voiceEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
        </button>
      </div>
    );
  }

  // 阶段一（视频面试沉浸态）：干净克制的远程会议画框，预留二次元 Live2D / VTuber 形象插槽，绝不重复文字
  return (
    <div className="relative flex h-[210px] w-full flex-col justify-between overflow-hidden rounded-2xl border border-zinc-800/90 bg-gradient-to-b from-[#131318] to-[#0c0c0f] p-4 sm:h-[236px]">
      {/* 顶部会议状态栏 */}
      <div className="relative z-10 flex items-center justify-between text-[11px]">
        <div className="inline-flex items-center gap-2 rounded-full bg-black/45 px-2.5 py-1 text-zinc-300 ring-1 ring-white/10">
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              activeSpeaking
                ? 'bg-emerald-400'
                : thinking
                ? 'animate-pulse bg-zinc-300'
                : 'bg-emerald-500/80'
            }`}
          />
          <span>
            {activeSpeaking ? '面试官正在发言' : thinking ? '面试官思考中' : '视频面试连线中'}
          </span>
        </div>

        <span className="rounded-full bg-black/40 px-2.5 py-1 text-[10px] text-zinc-500 ring-1 ring-white/[0.06]">
          虚拟形象插槽（支持后续接入 Live2D / 二次元形象）
        </span>
      </div>

      {/* 中央极简声场视觉（不丑陋、不抢戏，后续可直接替换为 Live2D Canvas） */}
      <div className="pointer-events-none relative z-10 flex flex-1 flex-col items-center justify-center">
        <div className="relative flex h-24 w-24 items-center justify-center">
          <div
            className="animate-voice-breathe absolute inset-0 rounded-full transition-all duration-500"
            style={{
              boxShadow: `0 0 0 1px ${mood.ring}, 0 0 42px -6px ${mood.ring}`,
            }}
          />
          <div className="flex h-16 w-16 items-center justify-center rounded-full border border-zinc-700/80 bg-zinc-900/90 shadow-inner">
            <div className="flex h-6 items-center gap-1">
              {[0.4, 0.9, 0.65, 1, 0.55].map((h, i) => (
                <span
                  key={i}
                  className="w-[3px] rounded-full bg-zinc-200 transition-all duration-200"
                  style={{
                    height: activeSpeaking
                      ? `${Math.max(6, Math.round(h * 22))}px`
                      : thinking
                      ? '8px'
                      : '4px',
                    opacity: activeSpeaking ? 0.95 : 0.4,
                  }}
                />
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* 底部名牌与音频开关 */}
      <div className="relative z-10 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 rounded-lg bg-black/50 px-2.5 py-1 text-xs ring-1 ring-white/[0.08]">
          <Mic className="h-3 w-3 text-zinc-400" />
          <span className="font-medium text-zinc-100">主面试官</span>
          <span className="text-zinc-500">·</span>
          <span className="max-w-[200px] truncate text-[11px] text-zinc-400">{targetRole}</span>
          <span className="hidden text-zinc-600 sm:inline">·</span>
          <span className="hidden text-[11px] text-zinc-400 sm:inline">{mood.text}</span>
        </div>

        <button
          type="button"
          onClick={() => setVoiceEnabled((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-black/50 px-2.5 py-1 text-[11px] text-zinc-400 ring-1 ring-white/[0.08] transition hover:text-zinc-100"
          title={voiceEnabled ? '关闭语音朗读' : '开启语音朗读（默认静音）'}
        >
          {voiceEnabled ? <Volume2 className="h-3.5 w-3.5 text-zinc-200" /> : <VolumeX className="h-3.5 w-3.5" />}
          <span>{voiceEnabled ? '语音已开' : '静音模式'}</span>
        </button>
      </div>
    </div>
  );
}
