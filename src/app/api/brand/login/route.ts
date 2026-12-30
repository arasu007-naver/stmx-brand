import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { loginBrand } from '@/lib/brand-login';
import { createSession, SESSION_COOKIE, SESSION_SEC } from '@/lib/brand-session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const go = (to: string) => new NextResponse(null, { status: 303, headers: { Location: to } });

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
    return go('/login?error=invalid');
  }
  if (!email.trim() || !password) return go('/login?error=invalid');

  const result = await loginBrand(email, password);
  if (!result.ok) return go(`/login?error=${result.error}`);

  const res = go('/shop');
  const https = req.nextUrl.protocol === 'https:' || req.headers.get('x-forwarded-proto') === 'https';
  res.cookies.set(SESSION_COOKIE, await createSession(result.email, result.brand), {
    path: '/', maxAge: SESSION_SEC, httpOnly: true, sameSite: 'lax', secure: https,
  });
  return res;
}
