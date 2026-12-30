import { NextResponse, type NextRequest } from 'next/server';
import { findSession, SESSION_COOKIE } from '@/lib/brand-session';
import { db } from '@/lib/db';
import { UUID_RE } from '@/lib/stmx-client';

export const dynamic = 'force-dynamic';

const DEDUPE_WINDOW_MS = 5_000;

function optStr(v: unknown, maxLen = 512): string | null {
  if (typeof v !== 'string') return null;
  const s = v.trim();
  return s ? s.slice(0, maxLen) : null;
}

export async function POST(req: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'invalid json' }, { status: 400 });
  }

  const clickId = optStr(body.clickId ?? body.click_id, 64);
  if (!clickId || !UUID_RE.test(clickId)) {
    return NextResponse.json({ error: 'invalid click_id' }, { status: 400 });
  }

  const path = optStr(body.path, 512) ?? '/shop';
  const rawProductId = optStr(body.productId ?? body.product_id, 64);
  const utmSource = optStr(body.utmSource ?? body.utm_source, 128);
  const utmMedium = optStr(body.utmMedium ?? body.utm_medium, 128);
  const utmCampaign = optStr(body.utmCampaign ?? body.utm_campaign, 128);
  const utmContent = optStr(body.utmContent ?? body.utm_content, 128);
  const referrer = optStr(body.referrer, 512) ?? optStr(req.headers.get('referer'), 512);
  const userAgent = optStr(req.headers.get('user-agent'), 512);

  // Dedupe rapid double-renders (e.g. React StrictMode or quick reload)
  const cutoff = new Date(Date.now() - DEDUPE_WINDOW_MS);
  const recent = await db.demoClickLog.findFirst({
    where: { clickId, path, createdAt: { gte: cutoff } },
    orderBy: { createdAt: 'desc' },
  });
  if (recent) {
    return NextResponse.json({ ok: true, id: recent.id, deduplicated: true });
  }

  let productId: string | null = null;
  if (rawProductId) {
    const exists = await db.demoProduct.findUnique({ where: { id: rawProductId }, select: { id: true } });
    if (exists) productId = exists.id;
  }

  const created = await db.demoClickLog.create({
    data: {
      clickId,
      productId,
      path,
      utmSource,
      utmMedium,
      utmCampaign,
      utmContent,
      referrer,
      userAgent,
    },
  });

  return NextResponse.json({ ok: true, id: created.id, deduplicated: false }, { status: 201 });
}

export async function GET(req: NextRequest) {
  const session = await findSession(req.cookies.get(SESSION_COOKIE)?.value);
  if (!session) return NextResponse.json({ error: 'login required' }, { status: 401 });
  const limitParam = Number(req.nextUrl.searchParams.get('limit') ?? '50');
  const limit = Number.isFinite(limitParam) ? Math.min(Math.max(Math.trunc(limitParam), 1), 200) : 50;
  const logs = await db.demoClickLog.findMany({
    where: { product: { brandSlug: session.brandSlug } },
    orderBy: { createdAt: 'desc' },
    take: limit,
    include: { product: { select: { id: true, name: true } } },
  });
  return NextResponse.json({ ok: true, count: logs.length, logs });
}
