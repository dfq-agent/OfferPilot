import crypto from 'crypto';
import { cookies } from 'next/headers';
import { prisma } from './prisma';

const COOKIE_NAME = 'offerpilot_session';
const SECRET = process.env.SESSION_SECRET || 'offerpilot-dev-secret-2026';
export const LEGACY_SHARED_DEMO_EMAIL = 'demo@offerpilot.dev';

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: string;
  createdAt: Date;
}

function sign(payload: string): string {
  const hmac = crypto.createHmac('sha256', SECRET).update(payload).digest('hex');
  return `${payload}.${hmac}`;
}

function verify(token: string): string | null {
  const idx = token.lastIndexOf('.');
  if (idx === -1) return null;
  const payload = token.slice(0, idx);
  const sig = token.slice(idx + 1);
  const expected = crypto.createHmac('sha256', SECRET).update(payload).digest('hex');
  if (sig.length !== expected.length) return null;
  const ok = crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
  return ok ? payload : null;
}

export function isGuestEmail(email: string): boolean {
  return email.endsWith('@guest.offerpilot.local');
}

export async function setSessionCookie(userId: string) {
  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, sign(userId), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 24 * 30,
  });
}

export async function clearSessionCookie() {
  const cookieStore = await cookies();
  cookieStore.delete(COOKIE_NAME);
}

export async function getCurrentUser(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const raw = cookieStore.get(COOKIE_NAME)?.value;
  if (!raw) return null;
  const userId = verify(raw);
  if (!userId) return null;
  return prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, email: true, name: true, role: true, createdAt: true },
  });
}

/**
 * 为当前浏览器分配一个完全独立的匿名隔离账号，避免多同学访问时串看到彼此的简历与面试记录
 */
export async function createFreshGuestUser(): Promise<SessionUser> {
  const guestToken = crypto.randomBytes(6).toString('hex');
  const guest = await prisma.user.create({
    data: {
      email: `guest_${guestToken}@guest.offerpilot.local`,
      name: `访客_${guestToken.slice(0, 4).toUpperCase()}`,
      passwordHash: `guest-isolated-${crypto.randomBytes(16).toString('hex')}`,
      role: 'guest',
    },
    select: { id: true, email: true, name: true, role: true, createdAt: true },
  });
  await setSessionCookie(guest.id);
  return guest;
}

/**
 * 获取当前会话用户；若未登录或仍停留在旧版共享 Demo 账号，则自动分配独立匿名隔离账号
 */
export async function getOrCreateSessionUser(): Promise<SessionUser> {
  const current = await getCurrentUser();
  if (current && current.email !== LEGACY_SHARED_DEMO_EMAIL && current.role !== 'demo') {
    return current;
  }
  return createFreshGuestUser();
}

/** 兼容旧引用别名：统一走按浏览器严格隔离的匿名会话 */
export const getOrCreateDemoUser = getOrCreateSessionUser;
