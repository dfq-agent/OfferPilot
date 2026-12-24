'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Briefcase,
  CheckCircle2,
  Compass,
  Download,
  KeyRound,
  Loader2,
  Lock,
  Moon,
  Sparkles,
  Sun,
  Target,
  Trash2,
  Upload,
  User,
  X,
} from 'lucide-react';
import { useWorkspace } from '@/components/WorkspaceProvider';
import {
  ASR_PROVIDER_PRESETS,
  CLIENT_PROVIDER_PRESETS,
  DEFAULT_ASR,
  loadAsrSettings,
  saveAsrSettings,
  type AsrSettings,
  type ByokSettings,
} from '@/lib/client-settings';

interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: string;
}

export function Navbar() {
  const pathname = usePathname();
  const {
    theme,
    toggleTheme,
    byok,
    setByok,
    activeTarget,
    setBattlePanelOpen,
  } = useWorkspace();

  const [user, setUser] = useState<SessionUser | null>(null);
  const [llmReady, setLlmReady] = useState(true);

  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authMode, setAuthMode] = useState<'register' | 'login'>('register');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');
  const [authNotice, setAuthNotice] = useState('');
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  const [showModelModal, setShowModelModal] = useState(false);
  const [draftByok, setDraftByok] = useState<ByokSettings>(byok);
  const [draftAsr, setDraftAsr] = useState<AsrSettings>(DEFAULT_ASR);
  const [testingKey, setTestingKey] = useState(false);
  const [testMsg, setTestMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    setDraftByok(byok);
  }, [byok]);

  useEffect(() => {
    setDraftAsr(loadAsrSettings());
  }, []);

  const loadMe = async () => {
    try {
      const res = await fetch('/api/auth/me');
      if (res.ok) {
        const data = await res.json();
        setUser(data.user || null);
        setLlmReady(Boolean(data.llmConfigured));
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadMe();
  }, []);

  const isGuest = !user || user.role === 'guest' || user.email.endsWith('@offerpilot.local');

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthNotice('');
    setAuthLoading(true);
    try {
      const payload =
        authMode === 'register'
          ? { mode: authMode, email: email.trim(), password, name: name.trim() }
          : { mode: authMode, email: email.trim(), password };
      const res = await fetch('/api/auth/session', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || '操作失败，请检查输入');
      } else {
        setUser(data.user);
        setShowAuthModal(false);
        window.location.reload();
      }
    } catch {
      setAuthError('网络异常，请重试');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleNewGuestSpace = async () => {
    setAuthLoading(true);
    setAuthError('');
    try {
      const res = await fetch('/api/auth/session', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ mode: 'guest' }),
      });
      if (res.ok) {
        setShowAuthModal(false);
        window.location.href = '/';
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const handleClearMyData = async () => {
    if (!confirmClearAll) {
      setConfirmClearAll(true);
      return;
    }
    setAuthLoading(true);
    setAuthError('');
    try {
      const res = await fetch('/api/resume/documents', { method: 'DELETE' });
      if (res.ok) {
        setConfirmClearAll(false);
        setAuthNotice('已彻底清空你的全部简历、定制版、账本、投递与面试记录');
        setTimeout(() => {
          setShowAuthModal(false);
          window.location.href = '/';
        }, 650);
      } else {
        setAuthError('清空失败，请稍后重试');
      }
    } catch {
      setAuthError('网络异常，请稍后重试');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleExportArchive = async () => {
    setAuthError('');
    setAuthNotice('');
    try {
      const res = await fetch('/api/workspace/export');
      if (!res.ok) throw new Error('导出失败');
      const data = await res.json();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `OfferPilot-求职档案-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setAuthNotice('已下载整包求职档案 JSON（含简历、定制版、防穿帮账本、投递记录）');
    } catch {
      setAuthError('导出档案失败，请稍后重试');
    }
  };

  const handleImportArchive = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAuthError('');
    setAuthNotice('');
    setAuthLoading(true);
    try {
      const text = await file.text();
      const json = JSON.parse(text);
      const res = await fetch('/api/workspace/export', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(json),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '导入失败');
      setAuthNotice(data.message || '档案导入成功，即将刷新页面...');
      setTimeout(() => window.location.reload(), 900);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'JSON 档案格式有误');
    } finally {
      setAuthLoading(false);
      e.target.value = '';
    }
  };

  const handleTestKey = async () => {
    setTestingKey(true);
    setTestMsg(null);
    try {
      const res = await fetch('/api/llm/test', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          provider: draftByok.provider,
          baseUrl: draftByok.baseUrl,
          model: draftByok.model,
          apiKey: draftByok.apiKey,
        }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setTestMsg({ ok: true, text: `连通成功！延迟 ${data.latencyMs}ms（回复：${data.reply}）` });
      } else {
        setTestMsg({ ok: false, text: data.error || '连接失败，请核对地址、模型名与密钥' });
      }
    } catch {
      setTestMsg({ ok: false, text: '测试请求异常，请检查网络' });
    } finally {
      setTestingKey(false);
    }
  };

  const handleSaveModel = () => {
    setByok(draftByok);
    saveAsrSettings(draftAsr);
    setShowModelModal(false);
  };

  const applyActive = pathname.startsWith('/apply');
  const jobsActive = pathname.startsWith('/jobs');

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-[#E5E3DA] bg-[#F7F6F1]/92 backdrop-blur-md dark:border-[#20362F] dark:bg-[#0C1411]/92">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6">
          {/* 左侧：极简品牌 + 单枚「当前目标公司」小胶囊 */}
          <div className="flex min-w-0 items-center gap-3 sm:gap-5">
            <Link href="/" className="flex shrink-0 items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#0F3D2E] text-sm font-black tracking-tight text-[#E8F7B4] shadow-xs dark:bg-[#1F7A5C] dark:text-[#E8F7B4]">
                OP
              </div>
              <span className="whitespace-nowrap text-base font-bold tracking-tight text-[#14261E] dark:text-white">
                OfferPilot
              </span>
            </Link>

            <div className="hidden h-4 w-px bg-[#D9D6CA] sm:block dark:bg-[#20362F]" />

            {/* 极简目标公司小胶囊（点击直达全链路考情与目标设置弹窗） */}
            <button
              type="button"
              onClick={() => setBattlePanelOpen(true)}
              className={`flex min-w-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition sm:text-sm ${
                activeTarget
                  ? 'border-[#0F3D2E]/25 bg-[#EBF4F0] text-[#0F3D2E] hover:bg-[#DCECE5] dark:border-[#26916D]/40 dark:bg-[#1F7A5C]/20 dark:text-[#9DE0C3]'
                  : 'border-dashed border-[#C7C4B8] bg-white/80 text-[#5A6B62] hover:border-[#0F3D2E] hover:text-[#0F3D2E] dark:border-[#2D4A40] dark:bg-[#121E1A] dark:text-[#9DB2A7]'
              }`}
              title="设定或查看目标公司考情与 2026 近期面经"
            >
              {activeTarget ? (
                <>
                  <Target className="h-3.5 w-3.5 shrink-0" />
                  <span className="max-w-[140px] truncate sm:max-w-[260px]">
                    {activeTarget.intel?.canonicalCompany || activeTarget.company || '中小厂'} ·{' '}
                    {activeTarget.role}
                  </span>
                </>
              ) : (
                <>
                  <Sparkles className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">设定目标公司与 JD</span>
                </>
              )}
            </button>
          </div>

          {/* 右侧：每日直投岗 + 投递台 + 浅深色切换 + 模型 + 隐私 */}
          <div className="flex shrink-0 items-center gap-2">
            <Link
              href="/jobs"
              className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border px-3 py-2 text-xs font-semibold transition sm:text-sm ${
                jobsActive
                  ? 'border-[#0F3D2E] bg-[#0F3D2E] text-[#E8F7B4] dark:border-[#26916D] dark:bg-[#164A39]'
                  : 'border-[#CBE0D5] bg-[#EBF4F0] text-[#0F3D2E] hover:bg-[#DCECE5] dark:border-[#1F7A5C]/45 dark:bg-[#1F7A5C]/20 dark:text-[#9DE0C3]'
              }`}
              title="每日 07:30 自动同步官方单岗直投库（AI Agent 实习 / Android 27 届）"
            >
              <Compass className="h-4 w-4 shrink-0" />
              <span className="hidden sm:inline">每日直投岗</span>
            </Link>

            <Link
              href="/apply"
              className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border px-3 py-2 text-xs font-semibold transition sm:text-sm ${
                applyActive
                  ? 'border-[#0F3D2E] bg-[#0F3D2E] text-[#E8F7B4] dark:border-[#26916D] dark:bg-[#164A39]'
                  : 'border-[#D9D6CA] bg-white text-[#3D5248] hover:border-[#0F3D2E]/40 hover:text-[#0F3D2E] dark:border-[#20362F] dark:bg-[#121E1A] dark:text-[#C5D4CD]'
              }`}
              title="Boss 前 17 字破冰句与每日投递打卡"
            >
              <Briefcase className="h-4 w-4 shrink-0" />
              <span className="hidden sm:inline">投递作战台</span>
            </Link>

            <button
              type="button"
              onClick={toggleTheme}
              className="minimal-btn-secondary flex h-9 w-9 items-center justify-center rounded-xl"
              title={theme === 'light' ? '切换深色护眼模式' : '切换暖米白纸感模式'}
            >
              {theme === 'light' ? (
                <Moon className="h-4 w-4 text-[#3D5248]" />
              ) : (
                <Sun className="h-4 w-4 text-[#E8F7B4]" />
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setDraftByok(byok);
                setDraftAsr(loadAsrSettings());
                setTestMsg(null);
                setShowModelModal(true);
              }}
              className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border px-3 py-2 text-xs font-semibold transition sm:text-sm ${
                byok.enabled && byok.apiKey
                  ? 'border-[#0F3D2E]/35 bg-[#EBF4F0] text-[#0F3D2E] dark:border-[#26916D]/50 dark:bg-[#1F7A5C]/20 dark:text-[#9DE0C3]'
                  : 'border-[#D9D6CA] bg-white text-[#3D5248] hover:border-[#0F3D2E]/40 dark:border-[#20362F] dark:bg-[#121E1A] dark:text-[#C5D4CD]'
              }`}
              title="默认驱动：DeepSeek-Flash，也可填入自有 API Key"
            >
              <KeyRound className="h-4 w-4 shrink-0" />
              <span className="hidden lg:inline">
                {byok.enabled && byok.apiKey ? '自有模型' : llmReady ? 'DeepSeek-Flash' : '模型设置'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setShowAuthModal(true);
                setConfirmClearAll(false);
                setAuthError('');
                setAuthNotice('');
              }}
              className="minimal-btn-secondary flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-2 text-xs font-semibold sm:text-sm"
              title="独立隐私空间 · 备份档案 · 绑定账号"
            >
              {isGuest ? (
                <Lock className="h-4 w-4 shrink-0 text-[#0F3D2E] dark:text-[#9DE0C3]" />
              ) : (
                <User className="h-4 w-4 shrink-0 text-[#3D5248] dark:text-[#C5D4CD]" />
              )}
              <span className="hidden max-w-[96px] truncate md:inline">
                {isGuest ? '隐私与备份' : user?.name || '我的账号'}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* 自带模型设置弹窗 */}
      {showModelModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F231B]/45 p-4 backdrop-blur-sm"
          onClick={() => setShowModelModal(false)}
        >
          <div
            className="minimal-card max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-[#14261E] dark:text-white">模型引擎设置</h2>
                <p className="mt-0.5 text-xs text-[#65786E] dark:text-[#889E94]">
                  默认使用高速 DeepSeek-Flash，也可填入自己的 API Key（仅保存在本机浏览器）
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowModelModal(false)}
                className="rounded-lg p-1.5 text-[#65786E] hover:bg-[#F1EFE8] hover:text-[#14261E] dark:hover:bg-[#1D302A] dark:hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mb-4 flex items-center justify-between rounded-xl border border-[#E5E3DA] bg-[#F7F6F1] px-4 py-3 text-sm dark:border-[#20362F] dark:bg-[#182823]">
              <div>
                <div className="font-semibold text-[#14261E] dark:text-white">启用我自己的模型密钥</div>
                <div className="text-xs text-[#65786E] dark:text-[#889E94]">
                  关闭时自动使用站点默认 DeepSeek-Flash（零配置直接用）
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDraftByok((p) => ({ ...p, enabled: !p.enabled }))}
                className={`relative h-6 w-11 rounded-full transition ${
                  draftByok.enabled ? 'bg-[#0F3D2E] dark:bg-[#1F7A5C]' : 'bg-[#CFCDC2] dark:bg-[#2D4A40]'
                }`}
              >
                <span
                  className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-all ${
                    draftByok.enabled ? 'left-5.5' : 'left-0.5'
                  }`}
                />
              </button>
            </div>

            <div className="space-y-3.5 text-sm">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#3D5248] dark:text-[#C5D4CD]">
                  选择模型服务商（支持国内直连与国际主流）
                </label>
                <select
                  value={draftByok.presetId}
                  onChange={(e) => {
                    const preset = CLIENT_PROVIDER_PRESETS.find((p) => p.id === e.target.value);
                    if (preset) {
                      setDraftByok((prev) => ({
                        ...prev,
                        presetId: preset.id,
                        provider: preset.protocol,
                        baseUrl: preset.baseUrl,
                        model: preset.defaultModel,
                        enabled: true,
                      }));
                    }
                  }}
                  className="minimal-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                >
                  {CLIENT_PROVIDER_PRESETS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#3D5248] dark:text-[#C5D4CD]">
                  接口地址（仅允许合规 HTTPS）
                </label>
                <input
                  value={draftByok.baseUrl}
                  onChange={(e) => setDraftByok((p) => ({ ...p, baseUrl: e.target.value }))}
                  className="minimal-input w-full rounded-xl px-3.5 py-2.5 font-mono text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#3D5248] dark:text-[#C5D4CD]">
                    模型名称
                  </label>
                  <input
                    value={draftByok.model}
                    onChange={(e) => setDraftByok((p) => ({ ...p, model: e.target.value }))}
                    placeholder="deepseek-flash"
                    className="minimal-input w-full rounded-xl px-3.5 py-2.5 font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#3D5248] dark:text-[#C5D4CD]">
                    接口协议
                  </label>
                  <select
                    value={draftByok.provider}
                    onChange={(e) =>
                      setDraftByok((p) => ({
                        ...p,
                        provider: e.target.value as 'openai' | 'anthropic',
                      }))
                    }
                    className="minimal-input w-full rounded-xl px-3.5 py-2.5 text-xs"
                  >
                    <option value="openai">OpenAI 兼容（DeepSeek/GPT等）</option>
                    <option value="anthropic">Anthropic 原生（Claude）</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#3D5248] dark:text-[#C5D4CD]">
                  API Key（仅存在本机浏览器，绝不写入数据库）
                </label>
                <input
                  type="password"
                  value={draftByok.apiKey}
                  onChange={(e) =>
                    setDraftByok((p) => ({
                      ...p,
                      apiKey: e.target.value,
                      enabled: e.target.value.trim().length > 0 ? true : p.enabled,
                    }))
                  }
                  placeholder="sk-..."
                  className="minimal-input w-full rounded-xl px-3.5 py-2.5 font-mono text-xs"
                />
              </div>

              {testMsg && (
                <div
                  className={`rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                    testMsg.ok
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-200'
                      : 'border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-500/35 dark:bg-rose-500/15 dark:text-rose-200'
                  }`}
                >
                  {testMsg.text}
                </div>
              )}

              <div className="flex items-center justify-between gap-2 pt-2">
                <button
                  type="button"
                  disabled={testingKey || !draftByok.apiKey.trim()}
                  onClick={handleTestKey}
                  className="minimal-btn-secondary flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold disabled:opacity-40"
                >
                  {testingKey && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  测试连通性
                </button>
                <button
                  type="button"
                  onClick={handleSaveModel}
                  className="minimal-btn-primary rounded-xl px-5 py-2 text-sm font-semibold"
                >
                  保存设置
                </button>
              </div>

              {/* 可选：高精度大模型语音识别设置（硅基流动 SenseVoiceSmall / Groq Whisper） */}
              <div className="mt-4 space-y-3 border-t border-[#E5E3DA] pt-4 dark:border-[#20362F]">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-sm font-bold text-[#14261E] dark:text-white">
                      高精度语音识别（模拟面试口述）
                    </div>
                    <div className="text-xs text-[#65786E] dark:text-[#889E94]">
                      不填也能用浏览器实时语音 + DeepSeek 自动纠错；填入硅基流动 Key 后切为 SenseVoiceSmall 大模型级中英混说识别
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDraftAsr((p) => ({ ...p, enabled: !p.enabled }))}
                    className={`relative h-6 w-11 shrink-0 rounded-full transition ${
                      draftAsr.enabled ? 'bg-[#0F3D2E] dark:bg-[#1F7A5C]' : 'bg-[#CFCDC2] dark:bg-[#2D4A40]'
                    }`}
                  >
                    <span
                      className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-all ${
                        draftAsr.enabled ? 'left-5.5' : 'left-0.5'
                      }`}
                    />
                  </button>
                </div>

                {draftAsr.enabled && (
                  <div className="space-y-2.5 rounded-xl border border-[#E5E3DA] bg-[#F7F6F1] p-3.5 dark:border-[#20362F] dark:bg-[#182823]">
                    <select
                      value={draftAsr.presetId}
                      onChange={(e) => {
                        const preset = ASR_PROVIDER_PRESETS.find((p) => p.id === e.target.value);
                        if (preset) {
                          setDraftAsr((prev) => ({
                            ...prev,
                            presetId: preset.id,
                            baseUrl: preset.baseUrl,
                            model: preset.defaultModel,
                            enabled: true,
                          }));
                        }
                      }}
                      className="minimal-input w-full rounded-xl px-3 py-2 text-xs"
                    >
                      {ASR_PROVIDER_PRESETS.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                    <input
                      type="password"
                      value={draftAsr.apiKey}
                      onChange={(e) =>
                        setDraftAsr((p) => ({
                          ...p,
                          apiKey: e.target.value,
                          enabled: e.target.value.trim().length > 0 ? true : p.enabled,
                        }))
                      }
                      placeholder="填入硅基流动 / Groq / OpenAI API Key（仅存本机浏览器）"
                      className="minimal-input w-full rounded-xl px-3 py-2 font-mono text-xs"
                    />
                    <div className="flex items-center justify-between text-[11px] text-[#65786E] dark:text-[#889E94]">
                      <span>模型：{draftAsr.model}</span>
                      <a
                        href="https://cloud.siliconflow.cn/"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-semibold text-[#0F3D2E] hover:underline dark:text-[#9DE0C3]"
                      >
                        去硅基流动获取 Key ↗
                      </a>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 隐私空间、整包备份与跨设备账号弹窗 */}
      {showAuthModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F231B]/45 p-4 backdrop-blur-sm"
          onClick={() => setShowAuthModal(false)}
        >
          <div
            className="minimal-card max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-[#14261E] dark:text-white">
                  {isGuest ? '独立隐私空间与数据备份' : '个人求职空间'}
                </h2>
                <p className="mt-0.5 text-xs text-[#65786E] dark:text-[#889E94]">
                  你的简历、面试复盘与投递记录默认严格隔离，仅当前浏览器可见
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAuthModal(false)}
                className="rounded-lg p-1.5 text-[#65786E] hover:bg-[#F1EFE8] hover:text-[#14261E] dark:hover:bg-[#1D302A] dark:hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mb-4 space-y-2.5 rounded-xl border border-[#CBE0D5] bg-[#EBF4F0]/80 p-3.5 text-xs text-[#14261E] dark:border-[#1F7A5C]/40 dark:bg-[#1F7A5C]/15 dark:text-[#E9F1ED]">
              <div className="flex items-center gap-1.5 font-bold text-[#0F3D2E] dark:text-[#9DE0C3]">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                每人独立加密会话，别人绝对看不到你的简历
              </div>
              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleExportArchive}
                  className="minimal-btn-secondary flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold"
                >
                  <Download className="h-3.5 w-3.5" />
                  导出档案 JSON
                </button>
                <button
                  type="button"
                  onClick={() => importInputRef.current?.click()}
                  className="minimal-btn-secondary flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold"
                >
                  <Upload className="h-3.5 w-3.5" />
                  恢复档案 JSON
                </button>
                <input
                  ref={importInputRef}
                  type="file"
                  accept="application/json"
                  onChange={handleImportArchive}
                  className="hidden"
                />
              </div>
            </div>

            {authNotice && (
              <p className="mb-3 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800 dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-200">
                {authNotice}
              </p>
            )}

            <div className="mb-3 border-t border-[#E5E3DA] pt-3.5 dark:border-[#20362F]">
              <div className="mb-2.5 text-xs font-semibold text-[#3D5248] dark:text-[#C5D4CD]">
                跨电脑/手机同步（可选绑定邮箱账号）
              </div>
              <div className="mb-3 grid grid-cols-2 gap-1.5 rounded-xl bg-[#F1EFE8] p-1 text-xs dark:bg-[#182823]">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('register');
                    setAuthError('');
                  }}
                  className={`rounded-lg py-1.5 font-semibold transition ${
                    authMode === 'register'
                      ? 'bg-white text-[#14261E] shadow-xs dark:bg-[#121E1A] dark:text-white'
                      : 'text-[#65786E] hover:text-[#14261E] dark:text-[#889E94]'
                  }`}
                >
                  绑定新账号
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('login');
                    setAuthError('');
                  }}
                  className={`rounded-lg py-1.5 font-semibold transition ${
                    authMode === 'login'
                      ? 'bg-white text-[#14261E] shadow-xs dark:bg-[#121E1A] dark:text-white'
                      : 'text-[#65786E] hover:text-[#14261E] dark:text-[#889E94]'
                  }`}
                >
                  已有账号登录
                </button>
              </div>

              <form onSubmit={handleAuthSubmit} className="space-y-2.5">
                {authMode === 'register' && (
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="你的称呼（选填）"
                    className="minimal-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                  />
                )}
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="邮箱地址"
                  className="minimal-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="密码（至少 6 位）"
                  className="minimal-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                />
                {authError && <p className="text-xs font-medium text-rose-600 dark:text-rose-400">{authError}</p>}
                <button
                  type="submit"
                  disabled={authLoading}
                  className="minimal-btn-primary w-full rounded-xl py-2.5 text-sm font-semibold disabled:opacity-50"
                >
                  {authLoading
                    ? '处理中...'
                    : authMode === 'register'
                    ? '绑定账号并保留当前数据'
                    : '登录同步空间'}
                </button>
              </form>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E3DA] pt-3.5 dark:border-[#20362F]">
              <button
                type="button"
                disabled={authLoading}
                onClick={handleClearMyData}
                className={`flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                  confirmClearAll
                    ? 'border-rose-500 bg-rose-50 text-rose-700 dark:bg-rose-500/20 dark:text-rose-200'
                    : 'border-[#E5E3DA] text-[#65786E] hover:border-rose-300 hover:text-rose-600 dark:border-[#20362F]'
                }`}
              >
                <Trash2 className="h-3.5 w-3.5" />
                {confirmClearAll ? '再次点击确认彻底清空' : '清空我的全部记录'}
              </button>
              <button
                type="button"
                disabled={authLoading}
                onClick={handleNewGuestSpace}
                className="text-xs font-medium text-[#65786E] underline-offset-4 hover:text-[#14261E] hover:underline dark:text-[#889E94] dark:hover:text-white"
              >
                换一个空白访客空间
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
