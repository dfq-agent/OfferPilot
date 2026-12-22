import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import {
  clearSessionCookie,
  createFreshGuestUser,
  getCurrentUser,
  isGuestEmail,
  LEGACY_SHARED_DEMO_EMAIL,
  setSessionCookie,
} from '@/lib/auth';

const AuthSchema = z.object({
  mode: z.enum(['guest', 'demo', 'login', 'register']),
  email: z.string().email('请输入正确的邮箱格式').optional(),
  password: z.string().min(4, '密码至少需要 4 位').optional(),
  name: z.string().max(30, '昵称不能超过 30 个字').optional(),
});

export async function POST(req: Request) {
  try {
    const body = AuthSchema.parse(await req.json());

    // 无论是 guest 还是兼容旧客户端的 demo，一律创建全新的浏览器独立匿名空间，彻底杜绝共享账号串数据
    if (body.mode === 'guest' || body.mode === 'demo') {
      const guest = await createFreshGuestUser();
      return NextResponse.json({
        user: { id: guest.id, email: guest.email, name: guest.name, role: guest.role },
      });
    }

    if (!body.email || !body.password) {
      return NextResponse.json({ error: '请填写邮箱和密码' }, { status: 400 });
    }

    const normalizedEmail = body.email.trim().toLowerCase();
    if (normalizedEmail === LEGACY_SHARED_DEMO_EMAIL || isGuestEmail(normalizedEmail)) {
      return NextResponse.json({ error: '该邮箱为系统保留地址，请使用你的常用邮箱' }, { status: 400 });
    }

    if (body.mode === 'register') {
      const existing = await prisma.user.findUnique({ where: { email: normalizedEmail } });
      if (existing) {
        return NextResponse.json({ error: '该邮箱已注册，请直接登录' }, { status: 409 });
      }
      const passwordHash = await bcrypt.hash(body.password, 10);
      const displayName = body.name?.trim() || normalizedEmail.split('@')[0];

      // 如果当前浏览器处于独立匿名空间，直接原地升级该账号，完整保留刚刚诊断过的简历与面试记录
      const current = await getCurrentUser();
      if (current && current.role === 'guest' && isGuestEmail(current.email)) {
        const upgraded = await prisma.user.update({
          where: { id: current.id },
          data: {
            email: normalizedEmail,
            name: displayName,
            passwordHash,
            role: 'user',
          },
          select: { id: true, email: true, name: true, role: true },
        });
        await setSessionCookie(upgraded.id);
        return NextResponse.json({ user: upgraded, migratedGuestData: true });
      }

      const user = await prisma.user.create({
        data: {
          email: normalizedEmail,
          name: displayName,
          passwordHash,
          role: 'user',
        },
        select: { id: true, email: true, name: true, role: true },
      });
      await setSessionCookie(user.id);
      return NextResponse.json({ user });
    }

    // login
    const user = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (!user) {
      return NextResponse.json({ error: '账号不存在，请先注册' }, { status: 401 });
    }
    const ok = await bcrypt.compare(body.password, user.passwordHash);
    if (!ok) {
      return NextResponse.json({ error: '密码错误' }, { status: 401 });
    }
    await setSessionCookie(user.id);
    return NextResponse.json({
      user: { id: user.id, email: user.email, name: user.name, role: user.role },
    });
  } catch (err) {
    if (err instanceof z.ZodError) {
      const msg = err.issues.map((i) => i.message).join('；') || '输入信息格式不正确';
      return NextResponse.json({ error: msg }, { status: 400 });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : '认证请求失败' },
      { status: 400 }
    );
  }
}

export async function DELETE() {
  await clearSessionCookie();
  return NextResponse.json({ ok: true });
}
