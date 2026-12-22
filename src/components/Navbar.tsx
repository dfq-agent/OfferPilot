'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  BookOpen,
  Briefcase,
  CheckCircle2,
  Code2,
  Download,
  FileText,
  KeyRound,
  Loader2,
  Lock,
  LogIn,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sprout,
  Trash2,
  Upload,
  User,
  X,
  Zap,
} from 'lucide-react';
import { useWorkspace } from '@/components/WorkspaceProvider';
import {
  CLIENT_PROVIDER_PRESETS,
  getByokHeaders,
  type ByokSettings,
} from '@/lib/client-settings';

interface UserInfo {
  id: string;
  email: string;
  name: string;
  role: string;
}

export function Navbar() {
  const pathname = usePathname();
  const { userMode, setUserMode, byok, setByok } = useWorkspace();

  const [user, setUser] = useState<UserInfo | null>(null);
  const [llmReady, setLlmReady] = useState(true);

  // 隐私与账号弹窗
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authMode, setAuthMode] = useState<'register' | 'login'>('register');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [authError, setAuthError] = useState('');
  const [authNotice, setAuthNotice] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  // 自带模型设置弹窗
  const [showModelModal, setShowModelModal] = useState(false);
  const [draftByok, setDraftByok] = useState<ByokSettings>(byok);
  const [testLoading, setTestLoading] = useState(false);
  const [testMsg, setTestMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const loadMe = async () => {
    try {
      const res = await fetch('/api/auth/me');
      if (res.ok) {
        const data = await res.json();
        setUser(data.user);
        setLlmReady(Boolean(data.llmReady));
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadMe();
  }, []);

  useEffect(() => {
    setDraftByok(byok);
  }, [byok]);

  const isGuest = !user || user.role === 'guest';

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
    setAuthLoading(true);
    setAuthError('');
    setAuthNotice('');
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = await fetch('/api/workspace/export', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(parsed),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '导入失败');
      setAuthNotice(
        `导入成功：简历 ${data.imported.documents} 份、防穿帮卡 ${data.imported.claims} 条、投递 ${data.imported.applications} 条`
      );
      setTimeout(() => window.location.reload(), 900);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'JSON 文件格式无效');
    } finally {
      setAuthLoading(false);
      if (importInputRef.current) importInputRef.current.value = '';
    }
  };

  const handleTestByok = async () => {
    setTestLoading(true);
    setTestMsg(null);
    try {
      const headers = getByokHeaders({ ...draftByok, enabled: true });
      if (!headers['x-op-api-key']) {
        setTestMsg({ ok: false, text: '请先填写 API Key 再测试连通性' });
        return;
      }
      const res = await fetch('/api/llm/test', {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...headers },
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setTestMsg({
          ok: true,
          text: `连通成功！响应耗时 ${data.latencyMs}ms（模型回复：${data.reply || 'OK'}）`,
        });
      } else {
        setTestMsg({ ok: false, text: data.error || '连接失败，请核对 Key 与端点' });
      }
    } catch {
      setTestMsg({ ok: false, text: '网络请求失败，请检查端点是否支持公网 HTTPS 访问' });
    } finally {
      setTestLoading(false);
    }
  };

  const handleSaveByok = () => {
    setByok(draftByok);
    setShowModelModal(false);
  };

  const navItems = [
    { href: '/', label: '简历工坊', icon: FileText },
    { href: '/defense', label: '防穿帮账本', icon: ShieldAlert },
    { href: '/learn', label: '扫盲与八股', icon: BookOpen },
    { href: '/apply', label: '投递作战台', icon: Briefcase },
    { href: '/sandbox', label: '手撕 / ACM', icon: Code2 },
  ];

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-zinc-800/80 bg-[#09090b]/90 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-2 px-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-2 sm:gap-5">
            <Link href="/" className="flex shrink-0 items-center gap-2">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-zinc-100 text-xs font-black tracking-tighter text-zinc-950">
                OP
              </div>
              <span className="hidden whitespace-nowrap text-sm font-semibold tracking-tight text-zinc-100 sm:inline">
                OfferPilot
              </span>
            </Link>

            <nav className="flex items-center gap-0.5 overflow-x-auto no-scrollbar sm:gap-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active =
                  item.href === '/'
                    ? pathname === '/' || pathname.startsWith('/interview')
                    : pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2 py-1.5 text-xs font-medium transition sm:px-2.5 ${
                      active
                        ? 'bg-zinc-800 text-white shadow-sm'
                        : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {/* 新手 / 进阶双模式切换 */}
            <div
              className="flex items-center rounded-lg border border-zinc-800 bg-zinc-900/90 p-0.5 text-[11px]"
              title="随时切换：新手模式自带名词秒懂和大白话引导；进阶模式直出大厂严苛追问"
            >
              <button
                type="button"
                onClick={() => setUserMode('beginner')}
                className={`flex items-center gap-1 rounded-md px-2 py-1 font-medium transition ${
                  userMode === 'beginner'
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Sprout className="h-3 w-3" />
                <span className="hidden md:inline">新手</span>
              </button>
              <button
                type="button"
                onClick={() => setUserMode('advanced')}
                className={`flex items-center gap-1 rounded-md px-2 py-1 font-medium transition ${
                  userMode === 'advanced'
                    ? 'bg-indigo-500/25 text-indigo-300'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Zap className="h-3 w-3" />
                <span className="hidden md:inline">进阶</span>
              </button>
            </div>

            {/* 模型设置按钮（自带 Key / 免费引擎） */}
            <button
              type="button"
              onClick={() => {
                setDraftByok(byok);
                setTestMsg(null);
                setShowModelModal(true);
              }}
              className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-2 py-1.5 text-xs font-medium transition sm:px-2.5 ${
                byok.enabled && byok.apiKey
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
                  : 'border-zinc-800 bg-zinc-900/80 text-zinc-300 hover:border-zinc-700 hover:text-white'
              }`}
              title="默认免费直接用，也可以填入自己的 DeepSeek / Claude / GPT 密钥"
            >
              <KeyRound className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden lg:inline">
                {byok.enabled && byok.apiKey ? `自有模型` : llmReady ? '免费模型' : '模型设置'}
              </span>
            </button>

            {/* 隐私空间 & 档案备份按钮 */}
            <button
              type="button"
              onClick={() => {
                setShowAuthModal(true);
                setConfirmClearAll(false);
                setAuthError('');
                setAuthNotice('');
              }}
              className="minimal-btn-secondary flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2 py-1.5 text-xs font-medium sm:px-2.5"
              title="独立隐私空间 · 备份档案 · 绑定账号"
            >
              {isGuest ? (
                <Lock className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
              ) : (
                <User className="h-3.5 w-3.5 shrink-0 text-zinc-300" />
              )}
              <span className="hidden max-w-[84px] truncate sm:inline">
                {isGuest ? '隐私与备份' : user?.name || '我的账号'}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* 自带模型设置弹窗 */}
      {showModelModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setShowModelModal(false)}
        >
          <div
            className="minimal-card max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <KeyRound className="h-4.5 w-4.5 text-emerald-400" />
                <h3 className="text-sm font-semibold text-white">AI 模型引擎设置</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowModelModal(false)}
                className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mb-4 rounded-xl border border-zinc-800 bg-zinc-950/70 p-3 text-xs leading-relaxed text-zinc-300">
              默认已内置<strong>免费公共模型</strong>，开箱直接可用。如果你有自己的{' '}
              <strong>DeepSeek / 硅基流动 / 通义千问 / Claude / GPT</strong> 密钥，可在下方开启：
              <span className="text-emerald-300">密钥仅存在你当前浏览器本地，绝不写入服务器数据库</span>
              ，且不受全站公共限额限制。
            </div>

            <label className="mb-4 flex cursor-pointer items-center justify-between rounded-xl border border-zinc-800 bg-zinc-900/60 px-3.5 py-2.5">
              <div>
                <div className="text-xs font-semibold text-white">使用我自己的模型 API 密钥</div>
                <div className="text-[11px] text-zinc-400">关闭后立刻切回全站默认免费模型</div>
              </div>
              <input
                type="checkbox"
                checked={draftByok.enabled}
                onChange={(e) => setDraftByok({ ...draftByok, enabled: e.target.checked })}
                className="h-4 w-4 accent-emerald-500"
              />
            </label>

            <div className={`space-y-3 ${draftByok.enabled ? '' : 'pointer-events-none opacity-45'}`}>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                  快捷厂商预设（推荐国内直连）
                </label>
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {CLIENT_PROVIDER_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() =>
                        setDraftByok({
                          ...draftByok,
                          presetId: preset.id,
                          provider: preset.protocol,
                          baseUrl: preset.baseUrl,
                          model: preset.defaultModel,
                        })
                      }
                      className={`rounded-lg border px-2.5 py-2 text-left transition ${
                        draftByok.presetId === preset.id
                          ? 'border-emerald-500/50 bg-emerald-500/10 text-white'
                          : 'border-zinc-800 bg-zinc-900/60 text-zinc-300 hover:border-zinc-700'
                      }`}
                    >
                      <div className="text-[11.5px] font-semibold">{preset.name}</div>
                      <div className="mt-0.5 text-[10px] text-zinc-400">{preset.note}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] text-zinc-400">协议格式</label>
                  <select
                    value={draftByok.provider}
                    onChange={(e) =>
                      setDraftByok({
                        ...draftByok,
                        provider: e.target.value === 'anthropic' ? 'anthropic' : 'openai',
                      })
                    }
                    className="minimal-input w-full rounded-lg px-3 py-2 text-xs"
                  >
                    <option value="openai">OpenAI 兼容格式（DeepSeek/Qwen/GPT）</option>
                    <option value="anthropic">Anthropic 原生格式（Claude）</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-zinc-400">模型名称</label>
                  <input
                    type="text"
                    value={draftByok.model}
                    onChange={(e) => setDraftByok({ ...draftByok, model: e.target.value })}
                    placeholder="如 deepseek-chat / claude-sonnet-4-20250514"
                    className="minimal-input w-full rounded-lg px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">
                  接口 Base URL（仅允许公网 HTTPS）
                </label>
                <input
                  type="url"
                  value={draftByok.baseUrl}
                  onChange={(e) => setDraftByok({ ...draftByok, baseUrl: e.target.value })}
                  placeholder="https://api.deepseek.com/v1"
                  className="minimal-input w-full rounded-lg px-3 py-2 text-xs"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">
                  API Key（仅保存在当前浏览器）
                </label>
                <input
                  type="password"
                  value={draftByok.apiKey}
                  onChange={(e) => setDraftByok({ ...draftByok, apiKey: e.target.value })}
                  placeholder="sk-..."
                  className="minimal-input w-full rounded-lg px-3 py-2 text-xs"
                />
              </div>
            </div>

            {testMsg && (
              <div
                className={`mt-3 rounded-lg border px-3 py-2 text-xs ${
                  testMsg.ok
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                    : 'border-rose-500/40 bg-rose-500/10 text-rose-300'
                }`}
              >
                {testMsg.text}
              </div>
            )}

            <div className="mt-5 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleTestByok}
                disabled={testLoading || !draftByok.enabled}
                className="minimal-btn-secondary flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium disabled:opacity-40"
              >
                {testLoading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                )}
                测试连通性
              </button>
              <button
                type="button"
                onClick={handleSaveByok}
                className="minimal-btn-primary rounded-xl px-4 py-2 text-xs font-semibold"
              >
                保存设置
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 隐私空间、整包档案备份与账号同步弹窗 */}
      {showAuthModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setShowAuthModal(false)}
        >
          <div
            className="minimal-card max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4.5 w-4.5 text-emerald-400" />
                <h3 className="text-sm font-semibold text-white">独立隐私空间 · 备份与账号</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowAuthModal(false)}
                className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mb-4 rounded-xl border border-emerald-500/20 bg-emerald-500/[0.06] p-3 text-xs leading-relaxed text-zinc-300">
              当前浏览器已自动分配<strong>独立匿名加密空间</strong>，其他同学绝对看不到你的简历、投递和面试记录。你可以随时导出整包档案 JSON 到自己电脑，或绑定邮箱跨设备同步。
            </p>

            {/* 档案迁移导出 / 导入 */}
            <div className="mb-4 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleExportArchive}
                className="minimal-btn-secondary flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-medium"
              >
                <Download className="h-3.5 w-3.5 text-emerald-400" />
                导出整包档案 JSON
              </button>
              <button
                type="button"
                onClick={() => importInputRef.current?.click()}
                className="minimal-btn-secondary flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-medium"
              >
                <Upload className="h-3.5 w-3.5 text-zinc-300" />
                导入恢复档案
              </button>
              <input
                ref={importInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleImportArchive}
                className="hidden"
              />
            </div>

            <div className="mb-3 flex rounded-lg bg-zinc-900 p-1 text-xs font-medium">
              <button
                type="button"
                onClick={() => {
                  setAuthMode('register');
                  setAuthError('');
                }}
                className={`flex-1 rounded-md py-1.5 transition ${
                  authMode === 'register'
                    ? 'bg-zinc-800 text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {isGuest ? '绑定邮箱跨设备同步' : '注册新账号'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode('login');
                  setAuthError('');
                }}
                className={`flex-1 rounded-md py-1.5 transition ${
                  authMode === 'login'
                    ? 'bg-zinc-800 text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                已有账号登录
              </button>
            </div>

            <form onSubmit={handleAuthSubmit} className="space-y-2.5">
              {authMode === 'register' && (
                <input
                  type="text"
                  placeholder="称呼（选填，如：林同学）"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="minimal-input w-full rounded-xl px-3.5 py-2 text-sm"
                />
              )}
              <input
                type="email"
                placeholder="常用邮箱"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="minimal-input w-full rounded-xl px-3.5 py-2 text-sm"
                required
              />
              <input
                type="password"
                placeholder="设置密码（至少 4 位）"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="minimal-input w-full rounded-xl px-3.5 py-2 text-sm"
                required
              />
              {authError && (
                <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
                  {authError}
                </p>
              )}
              {authNotice && (
                <p className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
                  {authNotice}
                </p>
              )}
              <button
                type="submit"
                disabled={authLoading}
                className="minimal-btn-primary flex w-full items-center justify-center gap-1.5 rounded-xl py-2.5 text-sm font-semibold disabled:opacity-50"
              >
                <LogIn className="h-4 w-4" />
                {authMode === 'login' ? '登录并同步记录' : '绑定并保留当前全部数据'}
              </button>
            </form>

            <div className="mt-4 space-y-2 border-t border-zinc-800 pt-3">
              <button
                type="button"
                onClick={handleClearMyData}
                disabled={authLoading}
                className={`flex w-full items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-medium transition ${
                  confirmClearAll
                    ? 'border-rose-500/60 bg-rose-500/20 text-rose-200 hover:bg-rose-500/30'
                    : 'border-zinc-800 bg-zinc-900/70 text-rose-300/90 hover:border-rose-500/40 hover:bg-rose-500/10'
                }`}
              >
                <Trash2 className="h-3.5 w-3.5" />
                {confirmClearAll
                  ? '再次点击确认：彻底删除全部简历、账本与投递记录'
                  : '一键彻底清空我的全部数据'}
              </button>

              <button
                type="button"
                onClick={handleNewGuestSpace}
                disabled={authLoading}
                className="minimal-btn-secondary flex w-full items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-medium"
              >
                <RefreshCw className="h-3.5 w-3.5 text-zinc-400" />
                退出并开启全新空白隐私空间
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
