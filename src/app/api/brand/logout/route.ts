import { NextResponse, type NextRequest } from 'next/server';
import { deleteSession, SESSION_COOKIE } from '@/lib/brand-session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  await deleteSession(req.cookies.get(SESSION_COOKIE)?.value);
  const res = new NextResponse(null, { status: 303, headers: { Location: '/login' } });
  res.cookies.delete(SESSION_COOKIE);
  return res;
}
