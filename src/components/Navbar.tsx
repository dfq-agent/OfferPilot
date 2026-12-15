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
    { href: '/', code: '01', label: '简历诊断与数字人面', icon: FileSearch },
    { href: '/sandbox', code: '02', label: '代码手撕沙箱', icon: Code2 },
    { href: '/eval', code: '03', label: '实证评测看板', icon: BarChart3 },
  ];

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-white/[0.08] bg-[#05070C]/75 backdrop-blur-2xl">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-5 lg:gap-7">
            <Link href="/" className="group flex shrink-0 items-center gap-2.5">
              <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-cyan-400/30 bg-cyan-500/10 text-cyan-300 shadow-[0_0_24px_rgba(56,189,248,0.22)] transition group-hover:scale-[1.04]">
                <Cpu className="h-4.5 w-4.5" />
                <span className="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
              </div>
              <div className="whitespace-nowrap">
                <div className="flex items-center gap-2 text-[14px] font-bold tracking-[0.12em] text-white">
                  OFFERPILOT
                  <span className="rounded border border-white/15 bg-white/[0.06] px-1.5 py-0.5 font-mono text-[9.5px] font-semibold tracking-widest text-cyan-300">
                    3D STUDIO
                  </span>
                </div>
                <p className="hidden font-mono text-[10px] tracking-wider text-slate-500 xl:block">
                  MULTI-AGENT // MCP // DIGITAL HUMAN
                </p>
              </div>
            </Link>

            <nav className="flex items-center gap-1 rounded-xl border border-white/[0.08] bg-white/[0.03] p-1">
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
                        ? 'border border-cyan-400/30 bg-cyan-500/15 text-white shadow-[0_0_18px_rgba(56,189,248,0.16)]'
                        : 'border border-transparent text-slate-400 hover:bg-white/[0.05] hover:text-slate-100'
                    }`}
                  >
                    <Icon className={`h-3.5 w-3.5 shrink-0 ${active ? 'text-cyan-300' : 'text-slate-500'}`} />
                    <span className="hidden font-mono text-[10px] opacity-50 lg:inline">{item.code}</span>
                    <span className="hidden sm:inline">{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex shrink-0 items-center gap-2.5">
            <div
              className={`hidden items-center gap-2 whitespace-nowrap rounded-full border px-3 py-1 font-mono text-[10.5px] font-semibold tracking-wider lg:flex ${
                llmReady
                  ? 'border-emerald-400/30 bg-emerald-500/10 text-emerald-300'
                  : 'border-amber-400/30 bg-amber-500/10 text-amber-300'
              }`}
              title="服务器端大模型接入状态（API Key 仅保存在后端环境变量）"
            >
              <span className="relative flex h-2 w-2">
                {llmReady && (
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                )}
                <span
                  className={`relative inline-flex h-2 w-2 rounded-full ${
                    llmReady ? 'bg-emerald-400' : 'bg-amber-400'
                  }`}
                />
              </span>
              {llmReady ? 'DEEPSEEK // ONLINE' : 'LOCAL // DEMO'}
            </div>

            <button
              onClick={() => setShowAuthModal(true)}
              className="flex shrink-0 items-center gap-2 whitespace-nowrap rounded-xl border border-white/12 bg-white/[0.05] px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:border-cyan-400/40 hover:bg-white/10 hover:text-white"
            >
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-gradient-to-br from-cyan-400 to-indigo-500 text-[10px] font-black text-slate-950">
                {(user?.name || '体').slice(0, 1)}
              </span>
              <span className="max-w-[100px] truncate">{user?.name || '切换账号'}</span>
            </button>
          </div>
        </div>
      </header>

      {showAuthModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md">
          <div className="studio-card animate-fade-up w-full max-w-md overflow-hidden rounded-2xl border border-white/12">
            <div className="flex items-center justify-between border-b border-white/[0.08] bg-white/[0.03] px-6 py-4 text-white">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-cyan-400/30 bg-cyan-500/15">
                  <ShieldCheck className="h-4.5 w-4.5 text-cyan-300" />
                </div>
                <div>
                  <h3 className="text-sm font-bold">账号隔离与数据归属</h3>
                  <p className="font-mono text-[10px] tracking-wider text-slate-400">
                    HTTP-ONLY HMAC // IDOR PROTECTED
                  </p>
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
              <p className="mb-4 rounded-xl border border-white/[0.08] bg-white/[0.03] p-3 text-xs leading-relaxed text-slate-300">
                系统默认启用内置 Demo 账号方便 5 秒免注册体验；你也可以注册独立账号，所有简历诊断与面试档案均按
                <code className="mx-1 rounded bg-white/10 px-1.5 py-0.5 font-mono text-[11px] text-cyan-200">
                  userId
                </code>
                严格隔离。
              </p>

              <div className="mb-4 flex rounded-xl border border-white/[0.08] bg-white/[0.03] p-1 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('login');
                    setAuthError('');
                  }}
                  className={`flex-1 rounded-lg py-2 transition ${
                    authMode === 'login' ? 'bg-cyan-500/20 text-cyan-200 ring-1 ring-cyan-400/30' : 'text-slate-400'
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
                    authMode === 'register' ? 'bg-cyan-500/20 text-cyan-200 ring-1 ring-cyan-400/30' : 'text-slate-400'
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
                    className="hud-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                    required
                  />
                )}
                <input
                  type="email"
                  placeholder="邮箱地址"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="hud-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                  required
                />
                <input
                  type="password"
                  placeholder="密码（至少 4 位）"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="hud-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                  required
                />
                {authError && (
                  <div className="rounded-xl border border-rose-500/35 bg-rose-500/15 px-3 py-2 text-xs font-medium text-rose-200">
                    {authError}
                  </div>
                )}
                <button
                  type="submit"
                  disabled={authLoading}
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 py-2.5 text-sm font-bold text-slate-950 shadow-lg transition hover:brightness-110 disabled:opacity-50"
                >
                  <LogIn className="h-4 w-4" />
                  {authMode === 'login' ? '登录账号' : '注册并登录'}
                </button>
              </form>

              <div className="mt-4 border-t border-white/[0.08] pt-4">
                <button
                  type="button"
                  onClick={handleDemoSwitch}
                  disabled={authLoading}
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-cyan-400/25 bg-cyan-500/10 py-2.5 text-xs font-semibold text-cyan-200 transition hover:bg-cyan-500/20"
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
