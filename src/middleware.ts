import { NextResponse, type NextRequest } from 'next/server';
import { checkBasicAuth } from '@/lib/basic-auth';

const PUBLIC_PATHS = new Set(['/api/webhooks/stmx', '/api/stmx-webhook']);

export function middleware(req: NextRequest) {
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
