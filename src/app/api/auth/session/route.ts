import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { clearSessionCookie, setSessionCookie } from '@/lib/auth';

const AuthSchema = z.object({
  mode: z.enum(['demo', 'login', 'register']),
  email: z.string().email('请输入正确的邮箱格式').optional(),
  password: z.string().min(4, '密码至少需要 4 位').optional(),
  name: z.string().max(30, '昵称不能超过 30 个字').optional(),
});

export async function POST(req: Request) {
  try {
    const body = AuthSchema.parse(await req.json());

    if (body.mode === 'demo') {
      const demo = await prisma.user.findUnique({
        where: { email: 'demo@offerpilot.dev' },
        select: { id: true, email: true, name: true, role: true },
      });
      if (!demo) {
        return NextResponse.json({ error: 'Demo 账号未初始化' }, { status: 500 });
      }
      await setSessionCookie(demo.id);
      return NextResponse.json({ user: demo });
    }

    if (!body.email || !body.password) {
      return NextResponse.json({ error: '请填写邮箱和密码' }, { status: 400 });
    }

    if (body.mode === 'register') {
      const existing = await prisma.user.findUnique({ where: { email: body.email } });
      if (existing) {
        return NextResponse.json({ error: '该邮箱已注册，请直接登录' }, { status: 409 });
      }
      const passwordHash = await bcrypt.hash(body.password, 10);
      const user = await prisma.user.create({
        data: {
          email: body.email,
          name: body.name?.trim() || body.email.split('@')[0],
          passwordHash,
          role: 'user',
        },
        select: { id: true, email: true, name: true, role: true },
      });
      await setSessionCookie(user.id);
      return NextResponse.json({ user });
    }

    // login
    const user = await prisma.user.findUnique({ where: { email: body.email } });
    if (!user) {
      return NextResponse.json({ error: '账号不存在' }, { status: 401 });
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
