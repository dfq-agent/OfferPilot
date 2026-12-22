import { NextResponse } from 'next/server';

export async function POST() {
  return NextResponse.json({ error: '该接口已下线' }, { status: 404 });
}
