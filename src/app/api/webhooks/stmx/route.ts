import { after, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { verifyWebhook } from '@/lib/webhook-verify';
import { processWebhook, type WebhookBody } from '@/lib/webhook-process';
import { UUID_RE } from '@/lib/stmx-client';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const secret = process.env.STMX_WEBHOOK_SECRET;
  if (!secret) {
    console.error('webhook secret not configured');
    return NextResponse.json({ ok: false, error: 'webhook secret not configured' }, { status: 503 });
  }
  const rawBody = await req.text();
  const tol = Number(process.env.STMX_WEBHOOK_TOLERANCE_SEC);
  const v = verifyWebhook({
    secret,
    timestamp: req.headers.get('x-stmx-timestamp'),
    signature: req.headers.get('x-stmx-signature'),
    rawBody,
    nowSec: Math.floor(Date.now() / 1000),
    toleranceSec: Number.isFinite(tol) && tol > 0 ? tol : 30000,
  });
  if (!v.ok) {
    console.warn(`webhook rejected: ${v.reason}`);
    return NextResponse.json({ ok: false, error: 'invalid signature' }, { status: 401 });
  }
  let body: WebhookBody;
  try {
    body = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ ok: false, error: 'invalid json' }, { status: 400 });
  }
  if (
    !body ||
    body.event !== 'style_id.job.finished' ||
    typeof body.job_id !== 'string' ||
    !UUID_RE.test(body.job_id) ||
    typeof body.finished_at !== 'string' ||
    Number.isNaN(Date.parse(body.finished_at))
  )
    return NextResponse.json({ ok: false, error: 'invalid payload' }, { status: 400 });

  const dup = await db.webhookEvent.findUnique({
    where: { jobId_event_finishedAt: { jobId: body.job_id, event: body.event, finishedAt: body.finished_at } },
    select: { id: true },
  });
  if (dup) return NextResponse.json({ ok: true, duplicate: true });

  const delivery = req.headers.get('x-stmx-delivery');
  after(() => processWebhook(body, delivery).catch(() => console.error('webhook processing failed')));
  return NextResponse.json({ ok: true });
}
