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
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex h-15 max-w-[1440px] items-center justify-between gap-2 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-4 lg:gap-6">
            <Link href="/" className="flex shrink-0 items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-700 text-white shadow-sm">
                <Cpu className="h-5 w-5" />
              </div>
              <div className="whitespace-nowrap">
                <div className="flex items-center gap-1.5 text-base font-bold tracking-tight text-slate-900">
                  OfferPilot
                  <span className="rounded-md bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700">
                    Multi-Agent
                  </span>
                </div>
                <p className="hidden text-[11px] text-slate-500 xl:block">
                  多智能体简历优化与全真代码面试系统
                </p>
              </div>
            </Link>

            <nav className="flex items-center gap-1">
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
                    className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-medium transition lg:px-3 lg:text-sm ${
                      active
                        ? 'bg-blue-50 text-blue-700'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="hidden sm:inline">{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <div
              className={`hidden items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-medium lg:flex ${
                llmReady
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                  : 'border-amber-200 bg-amber-50 text-amber-700'
              }`}
              title="服务器端大模型接入状态（API Key 仅保存在后端环境变量）"
            >
              <span
                className={`h-2 w-2 shrink-0 rounded-full ${
                  llmReady ? 'bg-emerald-500' : 'bg-amber-500'
                }`}
              />
              {llmReady ? 'DeepSeek 实时驱动' : '本地演示模式'}
            </div>

            <button
              onClick={() => setShowAuthModal(true)}
              className="flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 shadow-2xs transition hover:border-blue-300 hover:text-blue-700"
            >
              <User className="h-3.5 w-3.5 shrink-0 text-blue-600" />
              <span className="max-w-[110px] truncate">{user?.name || '切换账号'}</span>
            </button>
          </div>
        </div>
      </header>

      {showAuthModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-blue-600" />
                <h3 className="text-base font-bold text-slate-900">账号隔离与数据归属</h3>
              </div>
              <button
                onClick={() => setShowAuthModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mb-4 rounded-lg bg-slate-50 p-3 text-xs leading-relaxed text-slate-600">
              系统默认启用内置 Demo 账号方便 5 秒免注册体验；你也可以注册独立账号，所有简历诊断与面试记录均按
              <code className="mx-1 rounded bg-slate-200/70 px-1 py-0.5 text-[11px]">userId</code>
              严格防越权隔离。
            </p>

            <div className="mb-4 flex rounded-lg bg-slate-100 p-1 text-xs font-medium">
              <button
                type="button"
                onClick={() => {
                  setAuthMode('login');
                  setAuthError('');
                }}
                className={`flex-1 rounded-md py-1.5 transition ${
                  authMode === 'login' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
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
                className={`flex-1 rounded-md py-1.5 transition ${
                  authMode === 'register' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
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
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
                  required
                />
              )}
              <input
                type="email"
                placeholder="邮箱地址"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
                required
              />
              <input
                type="password"
                placeholder="密码（至少 4 位）"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
                required
              />
              {authError && <p className="text-xs text-rose-600">{authError}</p>}
              <button
                type="submit"
                disabled={authLoading}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-blue-600 py-2 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-50"
              >
                <LogIn className="h-4 w-4" />
                {authMode === 'login' ? '登录账号' : '注册并登录'}
              </button>
            </form>

            <div className="mt-4 border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={handleDemoSwitch}
                disabled={authLoading}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 py-2 text-xs font-semibold text-blue-700 transition hover:bg-blue-100"
              >
                <Sparkles className="h-3.5 w-3.5" />
                一键切回内置 Demo 体验账号
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
