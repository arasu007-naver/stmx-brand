import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { stmxFetch } from '@/lib/stmx-client';
import { validateCsv, MAX_CSV_BYTES } from '@/lib/csv-validate';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const BUSY = { ok: false, error: '잠시 후 다시 시도해 주세요.' };

export async function POST(req: Request) {
  let file: File | null = null;
  try {
    const fd = await req.formData();
    const v = fd.get('csv');
    if (v && typeof v !== 'string') file = v as File;
  } catch {
    /* 아래에서 400 */
  }
  if (!file) return NextResponse.json({ ok: false, error: 'CSV 파일(csv)이 필요합니다.' }, { status: 400 });
  if (file.size > MAX_CSV_BYTES)
    return NextResponse.json({ ok: false, error: '파일이 10MB를 넘습니다.' }, { status: 413 });
  const text = await file.text();
  const chk = validateCsv({ name: file.name, size: file.size, text });
  if (!chk.ok) return NextResponse.json({ ok: false, error: chk.error }, { status: 400 });

  let res: Response;
  try {
    const out = new FormData();
    out.append('csv', new Blob([text], { type: 'text/csv' }), file.name);
    res = await stmxFetch('/api/v1/style-id/jobs', { method: 'POST', body: out });
  } catch {
    return NextResponse.json(BUSY, { status: 502 });
  }
  const raw = await res.text();
  let body: Record<string, unknown> | null = null;
  try {
    body = JSON.parse(raw);
  } catch {
    /* ignore */
  }
  if (res.status === 202 && body && typeof body.job_id === 'string') {
    const data = {
      status: String(body.status ?? 'queued'),
      total: Number(body.total ?? 0),
      webhook: Boolean(body.webhook),
    };
    await db.job.upsert({ where: { id: body.job_id }, create: { id: body.job_id, ...data }, update: data });
    return NextResponse.json(body, { status: 202 });
  }
  if (res.status >= 400 && res.status < 500)
    return new NextResponse(raw, { status: res.status, headers: { 'Content-Type': 'application/json; charset=utf-8' } });
  return NextResponse.json({ ...BUSY, ...(body?.request_id ? { request_id: body.request_id } : {}) }, { status: 502 });
}
