'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Code2,
  FileSearch,
  Lock,
  LogIn,
  RefreshCw,
  ShieldCheck,
  Trash2,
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
      const res = await fetch('/api/resume/analyze', { method: 'DELETE' });
      if (res.ok) {
        setConfirmClearAll(false);
        setAuthNotice('已彻底清空你的全部简历与面试记录');
        setTimeout(() => {
          setShowAuthModal(false);
          window.location.href = '/';
        }, 600);
      } else {
        setAuthError('清空失败，请稍后重试');
      }
    } catch {
      setAuthError('网络异常，请稍后重试');
    } finally {
      setAuthLoading(false);
    }
  };

  const navItems = [
    { href: '/', label: '简历优化与模拟面', icon: FileSearch },
    { href: '/sandbox', label: '算法手撕练习', icon: Code2 },
  ];

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-zinc-800/80 bg-[#09090b]/85 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-[1360px] items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-4 sm:gap-6">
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
                    className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-medium transition sm:px-3 ${
                      active
                        ? 'bg-zinc-800/90 text-white'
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

          <div className="flex shrink-0 items-center gap-2.5">
            <div
              className="hidden items-center gap-1.5 whitespace-nowrap text-[11px] text-zinc-400 md:flex"
              title="每位同学的浏览器自动分配独立加密空间，互不可见"
            >
              <Lock className={`h-3 w-3 ${llmReady ? 'text-emerald-400' : 'text-amber-400'}`} />
              <span>{llmReady ? '独立隐私空间' : '规则诊断模式'}</span>
            </div>

            <button
              type="button"
              onClick={() => {
                setShowAuthModal(true);
                setConfirmClearAll(false);
                setAuthError('');
                setAuthNotice('');
              }}
              className="minimal-btn-secondary flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-medium"
            >
              <User className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
              <span className="max-w-[96px] truncate">
                {isGuest ? '隐私与账号' : user?.name || '我的账号'}
              </span>
            </button>
          </div>
        </div>
      </header>

      {showAuthModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="minimal-card w-full max-w-md rounded-2xl p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4.5 w-4.5 text-emerald-400" />
                <h3 className="text-sm font-semibold text-white">隐私空间与账号同步</h3>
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
              当前浏览器已自动分配<strong>独立匿名加密空间</strong>，其他同学绝对看不到你的简历和面试记录。如需换电脑同步记录，可绑定邮箱保存（会完整保留当前记录）。
            </p>

            <div className="mb-4 flex rounded-lg bg-zinc-900 p-1 text-xs font-medium">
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
                {isGuest ? '绑定邮箱保存记录' : '注册新账号'}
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
                {authMode === 'login' ? '登录并同步记录' : '绑定并保存当前记录'}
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
                  ? '再次点击确认：彻底删除我的全部简历与面试记录'
                  : '一键清空我的全部简历与面试记录'}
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
