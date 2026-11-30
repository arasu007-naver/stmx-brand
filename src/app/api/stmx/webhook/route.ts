import { NextResponse } from 'next/server';
import { stmxFetch } from '@/lib/stmx-client';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function relay(method: string, body?: unknown) {
  let res: Response;
  try {
    res = await stmxFetch('/api/v1/webhook', {
      method,
      ...(body ? { body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } } : {}),
    });
  } catch {
    return NextResponse.json({ ok: false, error: '잠시 후 다시 시도해 주세요.' }, { status: 502 });
  }
  const raw = await res.text();
  if (res.status >= 500) return NextResponse.json({ ok: false, error: '잠시 후 다시 시도해 주세요.' }, { status: 502 });
  return new NextResponse(raw, { status: res.status, headers: { 'Content-Type': 'application/json; charset=utf-8' } });
}

export const GET = () => relay('GET');
export const DELETE = () => relay('DELETE');

export async function PUT(req: Request) {
  const base = process.env.PUBLIC_BASE_URL?.replace(/\/+$/, '');
  if (!base) return NextResponse.json({ ok: false, error: 'PUBLIC_BASE_URL이 설정되지 않았습니다.' }, { status: 400 });
  let rotate = false;
  try {
    const b = await req.json();
    rotate = b?.rotate_secret === true;
  } catch {
    /* empty body */
  }
  return relay('PUT', { webhook_url: `${base}/api/webhooks/stmx`, ...(rotate ? { rotate_secret: true } : {}) });
}
