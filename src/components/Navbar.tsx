'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  BookOpen,
  Briefcase,
  CheckCircle2,
  Download,
  FileText,
  KeyRound,
  Loader2,
  Lock,
  LogIn,
  Moon,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sun,
  Trash2,
  Upload,
  User,
  X,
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
  const { theme, toggleTheme, byok, setByok } = useWorkspace();

  const [user, setUser] = useState<UserInfo | null>(null);
  const [llmReady, setLlmReady] = useState(true);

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

  // 4 个极致聚焦的高频主工作区（彻底砍掉站内玩具代码编辑器）
  const navItems = [
    { href: '/', label: '简历工坊', icon: FileText },
    { href: '/defense', label: '防穿帮账本', icon: ShieldAlert },
    { href: '/learn', label: '备考清单', icon: BookOpen },
    { href: '/apply', label: '投递作战台', icon: Briefcase },
  ];

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-slate-200/90 bg-white/95 backdrop-blur-md dark:border-slate-800 dark:bg-slate-950/90">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3 sm:gap-7">
            <Link href="/" className="flex shrink-0 items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-sm font-black tracking-tight text-white shadow-sm">
                OP
              </div>
              <span className="hidden whitespace-nowrap text-base font-bold tracking-tight text-slate-900 sm:inline dark:text-white">
                OfferPilot
              </span>
            </Link>

            <nav className="hidden items-center gap-1.5 md:flex">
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
                    className={`flex shrink-0 items-center gap-2 whitespace-nowrap rounded-xl px-3.5 py-2 text-sm font-semibold transition ${
                      active
                        ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/70 dark:text-blue-300'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800/80 dark:hover:text-white'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {/* 浅色 / 深色一键切换（默认明亮浅色） */}
            <button
              type="button"
              onClick={toggleTheme}
              className="minimal-btn-secondary flex h-9 w-9 items-center justify-center rounded-xl"
              title={theme === 'light' ? '切换深色护眼模式' : '切换明亮浅色模式'}
            >
              {theme === 'light' ? (
                <Moon className="h-4 w-4 text-slate-600" />
              ) : (
                <Sun className="h-4 w-4 text-amber-400" />
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setDraftByok(byok);
                setTestMsg(null);
                setShowModelModal(true);
              }}
              className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border px-3 py-2 text-xs font-semibold transition sm:text-sm ${
                byok.enabled && byok.apiKey
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-300'
                  : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
              }`}
              title="全站默认驱动：DeepSeek-Flash，也可填入自己的 DeepSeek / Claude / GPT 密钥"
            >
              <KeyRound className="h-4 w-4 shrink-0" />
              <span className="hidden md:inline">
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
                <Lock className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <User className="h-4 w-4 shrink-0 text-slate-600 dark:text-slate-300" />
              )}
              <span className="hidden max-w-[96px] truncate sm:inline">
                {isGuest ? '隐私与备份' : user?.name || '我的账号'}
              </span>
            </button>
          </div>
        </div>

        {/* 移动端专属 4 栏紧凑导航条，杜绝小屏横向溢出 */}
        <nav className="grid grid-cols-4 gap-1 border-t border-slate-100 px-2 py-1.5 md:hidden dark:border-slate-800/80">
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
                className={`flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[11px] font-semibold transition ${
                  active
                    ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/70 dark:text-blue-300'
                    : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </header>

      {/* 自带模型设置弹窗 */}
      {showModelModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
          onClick={() => setShowModelModal(false)}
        >
          <div
            className="minimal-card max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <KeyRound className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                <h3 className="text-base font-bold text-slate-900 dark:text-white">AI 模型引擎设置</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowModelModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mb-4 rounded-xl border border-blue-200 bg-blue-50/70 p-3.5 text-sm leading-relaxed text-slate-700 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-slate-200">
              默认已接入 <strong>DeepSeek 最新高速引擎（deepseek-flash）</strong>，开箱免费可用。如有自己的{' '}
              <strong>DeepSeek / 硅基流动 / 通义千问 / Claude / GPT</strong> 密钥，可在下方开启：
              <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                密钥仅存你当前浏览器本地，绝不写入服务器数据库
              </span>。
            </div>

            <label className="mb-4 flex cursor-pointer items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-900/60">
              <div>
                <div className="text-sm font-semibold text-slate-900 dark:text-white">使用我自己的模型 API 密钥</div>
                <div className="text-xs text-slate-500 dark:text-slate-400">关闭后立刻切回全站默认 deepseek-flash</div>
              </div>
              <input
                type="checkbox"
                checked={draftByok.enabled}
                onChange={(e) => setDraftByok({ ...draftByok, enabled: e.target.checked })}
                className="h-4.5 w-4.5 accent-blue-600"
              />
            </label>

            <div className={`space-y-3.5 ${draftByok.enabled ? '' : 'pointer-events-none opacity-45'}`}>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  快捷厂商预设（推荐国内直连）
                </label>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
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
                      className={`rounded-xl border px-3 py-2.5 text-left transition ${
                        draftByok.presetId === preset.id
                          ? 'border-blue-500 bg-blue-50 text-blue-950 dark:bg-blue-500/15 dark:text-white'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
                      }`}
                    >
                      <div className="text-xs font-bold">{preset.name}</div>
                      <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{preset.note}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">协议格式</label>
                  <select
                    value={draftByok.provider}
                    onChange={(e) =>
                      setDraftByok({
                        ...draftByok,
                        provider: e.target.value === 'anthropic' ? 'anthropic' : 'openai',
                      })
                    }
                    className="minimal-input w-full rounded-xl px-3 py-2 text-sm"
                  >
                    <option value="openai">OpenAI 兼容（DeepSeek/Qwen/GPT）</option>
                    <option value="anthropic">Anthropic 原生（Claude）</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">模型名称</label>
                  <input
                    type="text"
                    value={draftByok.model}
                    onChange={(e) => setDraftByok({ ...draftByok, model: e.target.value })}
                    placeholder="如 deepseek-flash / deepseek-v4-pro"
                    className="minimal-input w-full rounded-xl px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  接口 Base URL（仅允许公网 HTTPS）
                </label>
                <input
                  type="url"
                  value={draftByok.baseUrl}
                  onChange={(e) => setDraftByok({ ...draftByok, baseUrl: e.target.value })}
                  placeholder="https://api.deepseek.com/v1"
                  className="minimal-input w-full rounded-xl px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  API Key（仅保存在当前浏览器）
                </label>
                <input
                  type="password"
                  value={draftByok.apiKey}
                  onChange={(e) => setDraftByok({ ...draftByok, apiKey: e.target.value })}
                  placeholder="sk-..."
                  className="minimal-input w-full rounded-xl px-3 py-2 text-sm"
                />
              </div>
            </div>

            {testMsg && (
              <div
                className={`mt-3 rounded-xl border px-3.5 py-2.5 text-sm ${
                  testMsg.ok
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-500/10 dark:text-emerald-300'
                    : 'border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-500/40 dark:bg-rose-500/10 dark:text-rose-300'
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
                className="minimal-btn-secondary flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-medium disabled:opacity-40"
              >
                {testLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                )}
                测试连通性
              </button>
              <button
                type="button"
                onClick={handleSaveByok}
                className="minimal-btn-primary rounded-xl px-5 py-2 text-sm font-semibold"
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
          onClick={() => setShowAuthModal(false)}
        >
          <div
            className="minimal-card max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                <h3 className="text-base font-bold text-slate-900 dark:text-white">独立隐私空间 · 备份与账号</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowAuthModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-sm leading-relaxed text-slate-700 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-slate-200">
              当前浏览器已自动分配<strong>独立匿名加密空间</strong>，其他同学绝对看不到你的简历和面试记录。可随时导出整包档案 JSON 到自己电脑，或绑定邮箱换设备同步。
            </p>

            <div className="mb-4 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={handleExportArchive}
                className="minimal-btn-secondary flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-semibold"
              >
                <Download className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                导出整包档案 JSON
              </button>
              <button
                type="button"
                onClick={() => importInputRef.current?.click()}
                className="minimal-btn-secondary flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-semibold"
              >
                <Upload className="h-4 w-4 text-blue-600 dark:text-blue-400" />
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

            <div className="mb-3 flex rounded-xl bg-slate-100 p-1 text-xs font-semibold dark:bg-slate-900">
              <button
                type="button"
                onClick={() => {
                  setAuthMode('register');
                  setAuthError('');
                }}
                className={`flex-1 rounded-lg py-2 transition ${
                  authMode === 'register'
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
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
                className={`flex-1 rounded-lg py-2 transition ${
                  authMode === 'login'
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                }`}
              >
                已有账号登录
              </button>
            </div>

            <form onSubmit={handleAuthSubmit} className="space-y-3">
              {authMode === 'register' && (
                <input
                  type="text"
                  placeholder="称呼（选填，如：林同学）"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="minimal-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                />
              )}
              <input
                type="email"
                placeholder="常用邮箱"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="minimal-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                required
              />
              <input
                type="password"
                placeholder="设置密码（至少 4 位）"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="minimal-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                required
              />
              {authError && (
                <p className="rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
                  {authError}
                </p>
              )}
              {authNotice && (
                <p className="rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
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

            <div className="mt-4 space-y-2 border-t border-slate-200 pt-3.5 dark:border-slate-800">
              <button
                type="button"
                onClick={handleClearMyData}
                disabled={authLoading}
                className={`flex w-full items-center justify-center gap-1.5 rounded-xl border py-2.5 text-xs font-semibold transition ${
                  confirmClearAll
                    ? 'border-rose-400 bg-rose-600 text-white hover:bg-rose-700'
                    : 'border-rose-200 bg-rose-50/70 text-rose-700 hover:bg-rose-100 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300'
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
                className="minimal-btn-secondary flex w-full items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-semibold"
              >
                <RefreshCw className="h-3.5 w-3.5 text-slate-500" />
                退出并开启全新空白隐私空间
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
