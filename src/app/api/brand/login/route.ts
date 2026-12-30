import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { loginBrand, type LoginError } from '@/lib/brand-login';
import { createSession, SESSION_COOKIE, SESSION_SEC } from '@/lib/brand-session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const STATUS: Record<LoginError, number> = { invalid: 401, not_brand: 403, busy: 429, unavailable: 503 };
const fail = (error: LoginError) => NextResponse.json({ error }, { status: STATUS[error] });

export async function POST(req: NextRequest) {
  // 다른 사이트가 방문자를 남의 계정으로 로그인시키지 못하게 한다.
  if (req.headers.get('sec-fetch-site') === 'cross-site') return new NextResponse('Forbidden', { status: 403 });
  let email = '';
  let password = '';
  try {
    const form = await req.formData();
    email = String(form.get('email') ?? '');
    password = String(form.get('password') ?? '');
  } catch {
    return fail('invalid');
  }
  if (!email.trim() || !password) return fail('invalid');

  const result = await loginBrand(email, password);
  if (!result.ok) return fail(result.error);

  const res = NextResponse.json({ ok: true });
  const https = req.nextUrl.protocol === 'https:' || req.headers.get('x-forwarded-proto') === 'https';
  res.cookies.set(SESSION_COOKIE, await createSession(result.email, result.brand), {
    path: '/', maxAge: SESSION_SEC, httpOnly: true, sameSite: 'lax', secure: https,
  });
  return res;
}
