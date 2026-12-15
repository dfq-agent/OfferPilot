'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  BarChart3,
  Code2,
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
    { href: '/', label: '简历诊断', icon: FileSearch },
    { href: '/sandbox', label: '算法练习', icon: Code2 },
    { href: '/eval', label: '评测看板', icon: BarChart3 },
  ];

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-zinc-800/80 bg-[#09090b]/85 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-[1360px] items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-6">
            <Link href="/" className="flex shrink-0 items-center gap-2.5">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-zinc-100 text-xs font-black tracking-tighter text-zinc-950">
                OP
              </div>
              <span className="whitespace-nowrap text-sm font-semibold tracking-tight text-zinc-100">
                OfferPilot
              </span>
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
                    className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                      active
                        ? 'bg-zinc-800/90 text-white'
                        : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span className="hidden sm:inline">{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex shrink-0 items-center gap-3">
            <div
              className="hidden items-center gap-1.5 whitespace-nowrap text-[11px] text-zinc-400 md:flex"
              title="大模型服务连接状态"
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  llmReady ? 'bg-emerald-400' : 'bg-amber-400'
                }`}
              />
              {llmReady ? '模型已连接' : '本地演示'}
            </div>

            <button
              onClick={() => setShowAuthModal(true)}
              className="minimal-btn-secondary flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-medium"
            >
              <User className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
              <span className="max-w-[96px] truncate">{user?.name || '切换账号'}</span>
            </button>
          </div>
        </div>
      </header>

      {showAuthModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="minimal-card w-full max-w-md rounded-2xl p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4.5 w-4.5 text-zinc-200" />
                <h3 className="text-sm font-semibold text-white">账号管理与数据隔离</h3>
              </div>
              <button
                onClick={() => setShowAuthModal(false)}
                className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mb-4 rounded-xl bg-zinc-900/90 p-3 text-xs leading-relaxed text-zinc-400">
              默认启用体验账号免注册使用；注册个人账号后，你的简历诊断与模拟面试记录均按账号严格隔离。
            </p>

            <div className="mb-4 flex rounded-lg bg-zinc-900 p-1 text-xs font-medium">
              <button
                type="button"
                onClick={() => {
                  setAuthMode('login');
                  setAuthError('');
                }}
                className={`flex-1 rounded-md py-1.5 transition ${
                  authMode === 'login' ? 'bg-zinc-800 text-white' : 'text-zinc-400 hover:text-zinc-200'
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
                  authMode === 'register' ? 'bg-zinc-800 text-white' : 'text-zinc-400 hover:text-zinc-200'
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
                  className="minimal-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                  required
                />
              )}
              <input
                type="email"
                placeholder="邮箱地址"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="minimal-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                required
              />
              <input
                type="password"
                placeholder="密码（至少 4 位）"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="minimal-input w-full rounded-xl px-3.5 py-2.5 text-sm"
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
                className="minimal-btn-primary flex w-full items-center justify-center gap-1.5 rounded-xl py-2.5 text-sm font-semibold disabled:opacity-50"
              >
                <LogIn className="h-4 w-4" />
                {authMode === 'login' ? '登录' : '注册并登录'}
              </button>
            </form>

            <div className="mt-4 border-t border-zinc-800 pt-3">
              <button
                type="button"
                onClick={handleDemoSwitch}
                disabled={authLoading}
                className="minimal-btn-secondary flex w-full items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-medium"
              >
                <Sparkles className="h-3.5 w-3.5 text-zinc-400" />
                切回默认体验账号
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
