import crypto from 'crypto';
import { cookies } from 'next/headers';
import { prisma } from './prisma';

const COOKIE_NAME = 'offerpilot_session';
const SECRET = process.env.SESSION_SECRET || 'offerpilot-dev-secret-2026';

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

export async function setSessionCookie(userId: string) {
  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, sign(userId), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 24 * 14,
  });
}

export async function clearSessionCookie() {
  const cookieStore = await cookies();
  cookieStore.delete(COOKIE_NAME);
}

export async function getCurrentUser() {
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
 * 若未登录，自动降级为内置 Demo 体验账号（实现 5 秒免注册即开即用，同时保持用户数据按 userId 隔离）
 */
export async function getOrCreateDemoUser() {
  const current = await getCurrentUser();
  if (current) return current;

  let demo = await prisma.user.findUnique({
    where: { email: 'demo@offerpilot.dev' },
    select: { id: true, email: true, name: true, role: true, createdAt: true },
  });

  if (!demo) {
    demo = await prisma.user.create({
      data: {
        email: 'demo@offerpilot.dev',
        name: '春招体验同学（Demo）',
        passwordHash: 'demo-seeded-account',
        role: 'demo',
      },
      select: { id: true, email: true, name: true, role: true, createdAt: true },
    });
  }

  await setSessionCookie(demo.id);
  return demo;
}
