import { NextResponse, type NextRequest } from 'next/server';
import { checkBasicAuth } from '@/lib/basic-auth';

const PUBLIC_PATHS = new Set(['/api/webhooks/stmx', '/api/stmx-webhook', '/login', '/api/brand/login', '/api/brand/logout', '/icon.png', '/apple-icon.png']);

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CLICK_COOKIE = 'stmx_click_id';
const CLICK_TIME_COOKIE = 'stmx_click_time';
const CLICK_WINDOW_SEC = 604800; // 7 days (matches vtron attribution window)

function shopResponse(req: NextRequest) {
  const res = NextResponse.next();
  const id = req.nextUrl.searchParams.get(CLICK_COOKIE) ?? req.nextUrl.searchParams.get('click_id');
  if (id && UUID_RE.test(id)) {
    const https = req.nextUrl.protocol === 'https:' || req.headers.get('x-forwarded-proto') === 'https';
    res.cookies.set(CLICK_COOKIE, id, { path: '/', maxAge: CLICK_WINDOW_SEC, httpOnly: true, sameSite: 'lax', secure: https });
    res.cookies.set(CLICK_TIME_COOKIE, new Date().toISOString(), { path: '/', maxAge: CLICK_WINDOW_SEC, httpOnly: false, sameSite: 'lax', secure: https });
  }
  return res;
}

export function middleware(req: NextRequest) {
  const path = req.nextUrl.pathname;
  if (
    path === '/' ||
    path === '/shop' ||
    path.startsWith('/shop/') ||
    path === '/products' ||
    path.startsWith('/products/')
  ) {
    return shopResponse(req);
  }
  if (PUBLIC_PATHS.has(req.nextUrl.pathname)) return NextResponse.next();
  const r = checkBasicAuth(
    req.headers.get('authorization'),
    process.env.DEMO_BASIC_AUTH_USER,
    process.env.DEMO_BASIC_AUTH_PASSWORD,
  );
  if (r === 'ok') return NextResponse.next();
  if (r === 'not_configured') {
    console.error('basic auth not configured');
    return new NextResponse('basic auth not configured', { status: 503 });
  }
  return new NextResponse('Unauthorized', {
    status: 401,
    headers: { 'WWW-Authenticate': 'Basic realm="stmx-brand-demo"' },
  });
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
