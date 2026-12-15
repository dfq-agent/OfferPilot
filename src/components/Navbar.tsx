'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  BarChart3,
  Code2,
  Cpu,
  FileSearch,
  LogIn,
  ShieldCheck,
  Sparkles,
  User,
  X,
} from 'lucide-react';

interface UserInfo {
  id: string;
  email: string;
  name: string;
  role: string;
}

export function Navbar() {
  const pathname = usePathname();
  const [user, setUser] = useState<UserInfo | null>(null);
  const [llmReady, setLlmReady] = useState(false);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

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

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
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
        setAuthError(data.error || '认证失败');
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

  const handleDemoSwitch = async () => {
    setAuthLoading(true);
    try {
      const res = await fetch('/api/auth/session', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ mode: 'demo' }),
      });
      if (res.ok) {
        setShowAuthModal(false);
        window.location.reload();
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const navItems = [
    { href: '/', label: '简历诊断与出题', icon: FileSearch },
    { href: '/sandbox', label: '代码手撕沙箱', icon: Code2 },
    { href: '/eval', label: '评测与反馈看板', icon: BarChart3 },
  ];

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-white/[0.07] bg-[#06080f]/80 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6">
          {/* Brand + Nav */}
          <div className="flex min-w-0 items-center gap-5 lg:gap-8">
            <Link href="/" className="group flex shrink-0 items-center gap-2.5">
              <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-sky-400/30 bg-gradient-to-br from-sky-500/20 via-blue-600/20 to-indigo-600/20 text-sky-300 shadow-[0_0_20px_-6px_rgba(56,189,248,0.65)] transition group-hover:border-sky-400/60">
                <Cpu className="h-4.5 w-4.5" />
              </div>
              <div className="whitespace-nowrap">
                <div className="flex items-center gap-2 text-sm font-bold tracking-tight text-white">
                  OfferPilot
                  <span className="rounded border border-white/10 bg-white/[0.05] px-1.5 py-0.5 font-mono text-[9px] font-semibold tracking-wider text-sky-300 uppercase">
                    Studio
                  </span>
                </div>
                <p className="hidden text-[11px] text-slate-500 xl:block">
                  多智能体简历优化与数字人模拟面试系统
                </p>
              </div>
            </Link>

            <nav className="flex items-center gap-1 rounded-xl border border-white/[0.07] bg-white/[0.03] p-1">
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
                    className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                      active
                        ? 'bg-white/10 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]'
                        : 'text-slate-400 hover:bg-white/[0.04] hover:text-slate-200'
                    }`}
                  >
                    <Icon className={`h-3.5 w-3.5 shrink-0 ${active ? 'text-sky-400' : ''}`} />
                    <span className="hidden sm:inline">{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>

          {/* Right Engine Telemetry & Account */}
          <div className="flex shrink-0 items-center gap-2.5">
            <div
              className={`hidden items-center gap-2 whitespace-nowrap rounded-full border px-3 py-1 text-[11px] font-medium lg:flex ${
                llmReady
                  ? 'border-emerald-400/20 bg-emerald-500/[0.08] text-emerald-300'
                  : 'border-amber-400/20 bg-amber-500/[0.08] text-amber-300'
              }`}
              title="服务器端大模型接入状态（API Key 仅保存在后端环境变量）"
            >
              <span className="relative flex h-2 w-2 shrink-0">
                {llmReady && (
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
                )}
                <span
                  className={`relative inline-flex h-2 w-2 rounded-full ${
                    llmReady ? 'bg-emerald-400' : 'bg-amber-400'
                  }`}
                />
              </span>
              {llmReady ? 'DeepSeek Engine Online' : '本地演示模式'}
            </div>

            <button
              onClick={() => setShowAuthModal(true)}
              className="flex shrink-0 items-center gap-2 whitespace-nowrap rounded-xl border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-sky-400/40 hover:bg-white/[0.08] hover:text-white"
            >
              <User className="h-3.5 w-3.5 shrink-0 text-sky-400" />
              <span className="max-w-[110px] truncate">{user?.name || '切换账号'}</span>
            </button>
          </div>
        </div>
      </header>

      {showAuthModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md">
          <div className="studio-card w-full max-w-md rounded-2xl p-6">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-sky-400" />
                <h3 className="text-base font-semibold text-white">账号隔离与数据归属</h3>
              </div>
              <button
                onClick={() => setShowAuthModal(false)}
                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mb-4 rounded-xl border border-white/[0.07] bg-white/[0.03] p-3 text-xs leading-relaxed text-slate-400">
              默认启用内置体验账号方便 5 秒直达；你也可注册独立账号，所有简历诊断与模拟面试档案均按
              <code className="mx-1 rounded bg-white/10 px-1.5 py-0.5 font-mono text-[11px] text-sky-300">
                userId
              </code>
              严格防越权隔离。
            </p>

            <div className="mb-4 flex rounded-xl border border-white/[0.07] bg-black/40 p-1 text-xs font-medium">
              <button
                type="button"
                onClick={() => {
                  setAuthMode('login');
                  setAuthError('');
                }}
                className={`flex-1 rounded-lg py-1.5 transition ${
                  authMode === 'login' ? 'bg-white/10 text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                邮箱登录
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode('register');
                  setAuthError('');
                }}
                className={`flex-1 rounded-lg py-1.5 transition ${
                  authMode === 'register' ? 'bg-white/10 text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                注册新账号
              </button>
            </div>

            <form onSubmit={handleAuthSubmit} className="space-y-3">
              {authMode === 'register' && (
                <input
                  type="text"
                  placeholder="你的称呼（如：裴同学）"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="studio-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                  required
                />
              )}
              <input
                type="email"
                placeholder="邮箱地址"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="studio-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                required
              />
              <input
                type="password"
                placeholder="密码（至少 4 位）"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="studio-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                required
              />
              {authError && (
                <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
                  {authError}
                </p>
              )}
              <button
                type="submit"
                disabled={authLoading}
                className="studio-btn-primary flex w-full items-center justify-center gap-1.5 rounded-xl py-2.5 text-sm font-semibold text-white disabled:opacity-50"
              >
                <LogIn className="h-4 w-4" />
                {authMode === 'login' ? '登录账号' : '注册并登录'}
              </button>
            </form>

            <div className="mt-4 border-t border-white/[0.07] pt-3">
              <button
                type="button"
                onClick={handleDemoSwitch}
                disabled={authLoading}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] py-2 text-xs font-medium text-slate-300 transition hover:border-sky-400/30 hover:text-sky-300"
              >
                <Sparkles className="h-3.5 w-3.5 text-sky-400" />
                一键切回内置体验账号
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
