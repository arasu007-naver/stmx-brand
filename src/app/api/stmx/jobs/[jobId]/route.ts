import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { stmxFetch, toItemRow, UUID_RE } from '@/lib/stmx-client';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const notFound = () => new NextResponse('Not Found', { status: 404 });

export async function GET(req: Request, { params }: { params: Promise<{ jobId: string }> }) {
  const { jobId } = await params;
  if (!UUID_RE.test(jobId)) return notFound();
  const inUrl = new URL(req.url);
  const q = new URLSearchParams();
  for (const k of ['offset', 'limit', 'status', 'format']) {
    const v = inUrl.searchParams.get(k);
    if (v !== null) q.set(k, v);
  }
  const wantCsv = q.get('format') === 'csv';
  let res: Response;
  try {
    res = await stmxFetch(`/api/v1/style-id/jobs/${jobId}${q.size ? `?${q}` : ''}`);
  } catch {
    return NextResponse.json({ ok: false, error: '잠시 후 다시 시도해 주세요.' }, { status: 502 });
  }
  if (res.status >= 500)
    return NextResponse.json({ ok: false, error: '잠시 후 다시 시도해 주세요.' }, { status: 502 });

  if (wantCsv && res.ok) {
    return new NextResponse(await res.text(), {
      status: res.status,
      headers: {
        'Content-Type': res.headers.get('content-type') ?? 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="style-id-${jobId}.csv"`,
      },
    });
  }
  const raw = await res.text();
  let body: any;
  try {
    body = JSON.parse(raw);
  } catch {
    return new NextResponse(raw, { status: res.status });
  }
  if (!res.ok) return NextResponse.json(body, { status: res.status });

  const job = body.job;
  let webhookReceivedAt: Date | null = null;
  if (job && typeof job.job_id === 'string') {
    const data = {
      status: String(job.status),
      total: Number(job.total ?? 0),
      done: Number(job.done ?? 0),
      failed: Number(job.failed ?? 0),
      finishedAt: job.finished_at ? new Date(job.finished_at) : null,
    };
    const row = await db.job.upsert({
      where: { id: job.job_id },
      create: { id: job.job_id, createdAt: job.created_at ? new Date(job.created_at) : new Date(), ...data },
      update: data,
    });
    webhookReceivedAt = row.webhookReceivedAt;
    for (const it of Array.isArray(body.items) ? body.items : []) {
      if (typeof it?.seq !== 'number') continue;
      const r = toItemRow(it);
      const { seq, ...rest } = r;
      await db.jobItem.upsert({
        where: { jobId_seq: { jobId, seq } },
        create: { jobId, seq, ...rest },
        update: rest,
      });
    }
  }
  return NextResponse.json({ ...body, local: { webhook_received_at: webhookReceivedAt?.toISOString() ?? null } });
}
