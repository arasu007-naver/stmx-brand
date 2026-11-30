import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { randomUUID } from 'node:crypto';

const pending: Promise<unknown>[] = [];
vi.mock('next/server', async (orig) => ({
  ...(await orig<typeof import('next/server')>()),
  after: (fn: () => unknown) => { pending.push(Promise.resolve().then(fn)); },
}));

import { POST } from '@/app/api/stmx-webhook/route';
import { POST as LEGACY_POST } from '@/app/api/webhooks/stmx/route';
import { db } from '@/lib/db';
import { signWebhook } from '../mock-stmx/sign';

const SECRET = 'whsec_test';
const JOB = randomUUID();
const body = (o: Record<string, unknown> = {}) => JSON.stringify({
  event: 'style_id.job.finished', job_id: JOB, status: 'partial', total: 2, style_id_count: 1, error_count: 1,
  created_at: '2026-01-01T00:00:00.000Z', finished_at: '2026-01-01T00:01:00.000Z',
  result_url: `/api/v1/style-id/jobs/${JOB}`, stream_url: `/api/v1/job-stream/${JOB}`, ...o,
});
function send(raw: string, o: { ts?: number; sig?: string | null; delivery?: string; legacy?: boolean } = {}) {
  const ts = o.ts ?? Math.floor(Date.now() / 1000);
  const headers: Record<string, string> = { 'x-stmx-timestamp': String(ts), 'x-stmx-delivery': o.delivery ?? randomUUID() };
  if (o.sig !== null) headers['x-stmx-signature'] = o.sig ?? signWebhook(SECRET, ts, raw);
  return (o.legacy ? LEGACY_POST : POST)(new Request('http://localhost/api/stmx-webhook', { method: 'POST', body: raw, headers }));
}
const flush = async () => { await Promise.all(pending.splice(0)); };

let fetchCalls: string[] = [];
let fetchImpl: (u: string) => Promise<Response>;
const itemsRes = () => Response.json({ job: {}, items: [
  { seq: 1, ref: 'a', status: 'done', style_id: 'ECSM', style_ids: ['ECSM'], candidates: [{ style_id: 'ECSM', style: { name: 'N', definition: 'D' } }], prompt: 'SECRET_PROMPT', result: { observation: 'x' }, finished_at: '2026-01-01T00:00:30.000Z' },
  { seq: 2, ref: 'b', status: 'failed', error: 'bad', finished_at: '2026-01-01T00:00:40.000Z' },
] });

beforeAll(() => { process.env.STMX_API_BASE_URL = 'http://stmx.test'; process.env.STMX_API_KEY = 'stmx_live_test'; });
beforeEach(() => {
  process.env.STMX_WEBHOOK_SECRET = SECRET;
  fetchCalls = [];
  fetchImpl = async () => itemsRes();
  vi.stubGlobal('fetch', (u: string | URL) => { fetchCalls.push(String(u)); return fetchImpl(String(u)); });
});
afterEach(() => vi.unstubAllGlobals());

describe('POST /api/stmx-webhook', () => {
  it('503 when secret missing, nothing logged about the value', async () => {
    delete process.env.STMX_WEBHOOK_SECRET;
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const r = await send(body());
    expect(r.status).toBe(503);
    expect(JSON.stringify(spy.mock.calls)).not.toContain(SECRET);
    spy.mockRestore();
  });

  it('401 for missing/bad signature and stale timestamp; 400 for wrong event', async () => {
    expect((await send(body(), { sig: null })).status).toBe(401);
    expect((await send(body(), { sig: 'sha256=' + '0'.repeat(64) })).status).toBe(401);
    expect((await send(body(), { ts: Math.floor(Date.now() / 1000) - 30100 })).status).toBe(401);
    expect((await send(body({ event: 'other' }))).status).toBe(400);
    expect((await send(body({ job_id: 'nope' }))).status).toBe(400);
    expect((await send('not json')).status).toBe(400);
  });

  it('stores event, job, items; dedups by (job,event,finished_at) ignoring delivery id; new finished_at stores again', async () => {
    const r = await send(body());
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ ok: true });
    await flush();
    expect(await db.webhookEvent.count({ where: { jobId: JOB } })).toBe(1);
    const job = await db.job.findUnique({ where: { id: JOB } });
    expect(job).toMatchObject({ status: 'partial', styleIdCount: 1, errorCount: 1 });
    expect(job?.webhookReceivedAt).toBeTruthy();
    const items = await db.jobItem.findMany({ where: { jobId: JOB }, orderBy: { seq: 'asc' } });
    expect(items[0].styleId).toBe('ECSM');
    expect(JSON.stringify(items)).not.toContain('SECRET_PROMPT');
    expect(JSON.stringify(items)).not.toContain('observation');
    expect(fetchCalls[0]).toBe(`http://stmx.test/api/v1/style-id/jobs/${JOB}?offset=0&limit=500`);

    const d = await send(body());
    expect(await d.json()).toEqual({ ok: true, duplicate: true });
    await flush();
    expect(await db.webhookEvent.count({ where: { jobId: JOB } })).toBe(1);

    const l = await send(body(), { legacy: true });
    expect(await l.json()).toEqual({ ok: true, duplicate: true });
    expect(await db.webhookEvent.count({ where: { jobId: JOB } })).toBe(1);

    const n = await send(body({ finished_at: '2026-01-01T00:05:00.000Z' }));
    expect(n.status).toBe(200);
    await flush();
    expect(await db.webhookEvent.count({ where: { jobId: JOB } })).toBe(2);
  });

  it('does not fetch foreign result_url', async () => {
    const j2 = randomUUID();
    for (const result_url of [`/api/v1/style-id/jobs/${randomUUID()}`, `http://evil.test/api/v1/style-id/jobs/${j2}`, `https://stmx.test/api/v1/style-id/jobs/${j2}`]) {
      expect((await send(body({ job_id: j2, result_url, finished_at: new Date().toISOString() }))).status).toBe(200);
      await flush();
    }
    expect(fetchCalls).toEqual([]);
    expect(await db.job.count({ where: { id: j2 } })).toBe(1);
  });

  it('responds before slow result_url fetch completes', async () => {
    const j3 = randomUUID();
    fetchImpl = () => new Promise((r) => setTimeout(() => r(itemsRes()), 5000));
    const t = Date.now();
    const r = await send(body({ job_id: j3, result_url: `/api/v1/style-id/jobs/${j3}` }));
    expect(r.status).toBe(200);
    expect(Date.now() - t).toBeLessThan(2000);
    await flush();
  }, 20000);
});
