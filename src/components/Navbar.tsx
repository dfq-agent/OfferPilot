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
    { href: '/', label: '简历诊断与模拟面', icon: FileSearch },
    { href: '/sandbox', label: '代码手撕沙箱', icon: Code2 },
    { href: '/eval', label: '实证评测看板', icon: BarChart3 },
  ];

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-slate-900/[0.07] bg-white/80 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-5 lg:gap-7">
            <Link href="/" className="group flex shrink-0 items-center gap-2.5">
              <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#0B0F1A] text-white shadow-sm ring-1 ring-slate-900/10 transition group-hover:scale-[1.03]">
                <Cpu className="h-4.5 w-4.5 text-blue-400" />
                <span className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-emerald-400" />
              </div>
              <div className="whitespace-nowrap">
                <div className="flex items-center gap-1.5 text-[15px] font-extrabold tracking-tight text-slate-950">
                  OfferPilot
                  <span className="rounded-md bg-slate-900 px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-blue-300">
                    STUDIO
                  </span>
                </div>
                <p className="hidden text-[11px] font-medium text-slate-500 xl:block">
                  多智能体简历优化 · 数字人面试 · 门控代码沙箱
                </p>
              </div>
            </Link>

            <nav className="flex items-center gap-1 rounded-xl border border-slate-900/[0.06] bg-slate-100/80 p-1">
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
                    className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                      active
                        ? 'bg-white text-slate-950 shadow-xs ring-1 ring-slate-900/[0.06]'
                        : 'text-slate-600 hover:text-slate-950'
                    }`}
                  >
                    <Icon className={`h-3.5 w-3.5 shrink-0 ${active ? 'text-blue-600' : 'text-slate-400'}`} />
                    <span className="hidden sm:inline">{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex shrink-0 items-center gap-2.5">
            <div
              className={`hidden items-center gap-2 whitespace-nowrap rounded-full border px-3 py-1 text-[11px] font-semibold lg:flex ${
                llmReady
                  ? 'border-emerald-200/80 bg-emerald-50/80 text-emerald-800'
                  : 'border-amber-200/80 bg-amber-50/80 text-amber-800'
              }`}
              title="服务器端大模型接入状态（API Key 仅保存在后端环境变量）"
            >
              <span className="relative flex h-2 w-2">
                {llmReady && (
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                )}
                <span
                  className={`relative inline-flex h-2 w-2 rounded-full ${
                    llmReady ? 'bg-emerald-500' : 'bg-amber-500'
                  }`}
                />
              </span>
              {llmReady ? 'DeepSeek 引擎在线' : '本地演示模式'}
            </div>

            <button
              onClick={() => setShowAuthModal(true)}
              className="flex shrink-0 items-center gap-2 whitespace-nowrap rounded-xl border border-slate-900/10 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 shadow-2xs transition hover:border-slate-900/20 hover:bg-slate-50"
            >
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-900 text-[10px] font-bold text-white">
                {(user?.name || '体').slice(0, 1)}
              </span>
              <span className="max-w-[100px] truncate">{user?.name || '切换账号'}</span>
            </button>
          </div>
        </div>
      </header>

      {showAuthModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="animate-fade-up w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="obsidian-grid flex items-center justify-between px-6 py-4 text-white">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-500/20 ring-1 ring-blue-400/30">
                  <ShieldCheck className="h-4.5 w-4.5 text-blue-300" />
                </div>
                <div>
                  <h3 className="text-sm font-bold">账号隔离与数据归属</h3>
                  <p className="text-[11px] text-slate-400">HTTP-Only 签名鉴权 · 严格防越权</p>
                </div>
              </div>
              <button
                onClick={() => setShowAuthModal(false)}
                className="rounded-lg p-1 text-slate-400 transition hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-6">
              <p className="mb-4 rounded-xl border border-slate-200/70 bg-slate-50 p-3 text-xs leading-relaxed text-slate-600">
                系统默认提供内置 Demo 账号方便 5 秒免注册体验；你也可以注册独立账号，所有简历诊断与面试档案均按
                <code className="mx-1 rounded bg-slate-200/80 px-1.5 py-0.5 font-mono text-[11px] text-slate-800">
                  userId
                </code>
                严格隔离。
              </p>

              <div className="mb-4 flex rounded-xl bg-slate-100 p-1 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('login');
                    setAuthError('');
                  }}
                  className={`flex-1 rounded-lg py-2 transition ${
                    authMode === 'login' ? 'bg-white text-slate-950 shadow-xs' : 'text-slate-500'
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
                  className={`flex-1 rounded-lg py-2 transition ${
                    authMode === 'register' ? 'bg-white text-slate-950 shadow-xs' : 'text-slate-500'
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
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-sm outline-none transition focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-500/15"
                    required
                  />
                )}
                <input
                  type="email"
                  placeholder="邮箱地址"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-sm outline-none transition focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-500/15"
                  required
                />
                <input
                  type="password"
                  placeholder="密码（至少 4 位）"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-sm outline-none transition focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-500/15"
                  required
                />
                {authError && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                    {authError}
                  </div>
                )}
                <button
                  type="submit"
                  disabled={authLoading}
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-slate-950 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 disabled:opacity-50"
                >
                  <LogIn className="h-4 w-4" />
                  {authMode === 'login' ? '登录账号' : '注册并登录'}
                </button>
              </form>

              <div className="mt-4 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={handleDemoSwitch}
                  disabled={authLoading}
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50/70 py-2.5 text-xs font-semibold text-blue-700 transition hover:bg-blue-100"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  一键切回内置 Demo 体验账号
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
