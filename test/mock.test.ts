import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { startMock, AUTH, csvForm, SAMPLE, waitFor, listen } from './helpers';
import { verifyWebhook } from '@/lib/webhook-verify';

let mock: Awaited<ReturnType<typeof startMock>>;
beforeAll(async () => { mock = await startMock(4111, { MOCK_STMX_STREAM_BUDGET_MS: '600' }); });
afterAll(() => mock.stop());

const post = (fd: BodyInit, headers: Record<string, string> = {}) =>
  fetch(`${mock.base}/api/v1/style-id/jobs`, { method: 'POST', body: fd, headers: { ...AUTH, ...headers } });

describe('mock-stmx', () => {
  it('401 without bearer / bad format', async () => {
    expect((await fetch(`${mock.base}/api/v1/me`)).status).toBe(401);
    expect((await fetch(`${mock.base}/api/v1/me`, { headers: { Authorization: 'Bearer nope' } })).status).toBe(401);
    expect((await fetch(`${mock.base}/api/v1/me`, { headers: AUTH })).status).toBe(200);
  });

  it('accepts text/csv with korean aliases; rejects bad inputs', async () => {
    const ok = await post('상품번호,상품명,상품이미지url\n1,a,https://x.com/1.jpg', { 'Content-Type': 'text/csv' });
    expect(ok.status).toBe(202);
    expect((await post('a,b\n1,2', { 'Content-Type': 'text/csv' })).status).toBe(400);
    expect((await post('{}', { 'Content-Type': 'application/json' })).status).toBe(415);
    const loc = await post('image_url\nhttp://localhost/a.jpg\n', { 'Content-Type': 'text/csv' });
    expect(loc.status).toBe(400);
    expect((await loc.json()).error).toContain('CSV 2행');
    const many = 'image_url\n' + Array.from({ length: 1001 }, (_, i) => `https://x.com/${i}.jpg`).join('\n');
    const r = await post(many, { 'Content-Type': 'text/csv' });
    expect(r.status).toBe(413);
    expect((await r.json()).error).toContain('1001개');
    const big = 'image_url\n' + 'x'.repeat(10 * 1024 * 1024 + 10);
    expect((await post(big, { 'Content-Type': 'text/csv' })).status).toBe(413);
  });

  it('runs a sample job: job→item→done, csv, Last-Event-ID, list', async () => {
    const res = await post(csvForm(SAMPLE, 'sample-products.csv'));
    expect(res.status).toBe(202);
    const { job_id, stream_url } = await res.json();
    expect(job_id).toMatch(/^[0-9a-f-]{36}$/);
    await waitFor(async () => {
      const j = await (await fetch(`${mock.base}/api/v1/style-id/jobs/${job_id}`, { headers: AUTH })).json();
      return j.job.finished_at ? j : null;
    });
    const jr = await (await fetch(`${mock.base}/api/v1/style-id/jobs/${job_id}?limit=500`, { headers: AUTH })).json();
    expect(jr.job.status).toBe('partial');
    expect(jr.job.failed).toBe(3);
    expect(jr.items[6].status).toBe('failed');
    const csv = await (await fetch(`${mock.base}/api/v1/style-id/jobs/${job_id}?format=csv`, { headers: AUTH })).text();
    expect(csv).toContain('seq,ref,status,prime_group,prime_target,style_id,candidates,error');
    const sse = await (await fetch(`${mock.base}${stream_url}`, { headers: AUTH })).text();
    expect(sse.startsWith('retry: 3000')).toBe(true);
    expect(sse.indexOf('event: job')).toBeLessThan(sse.indexOf('event: item'));
    expect(sse.indexOf('event: item')).toBeLessThan(sse.indexOf('event: done'));
    const mid = jr.items[9].finished_at;
    const part = await (await fetch(`${mock.base}${stream_url}`, { headers: { ...AUTH, 'Last-Event-ID': mid } })).text();
    expect((part.match(/event: item/g) ?? []).length).toBe(25 - 9);
    const list = await (await fetch(`${mock.base}/api/v1/style-id/jobs?limit=5`, { headers: AUTH })).json();
    expect(list.jobs.length).toBeGreaterThan(0);
    expect((await fetch(`${mock.base}/api/v1/style-id/jobs/00000000-0000-4000-8000-000000000000`, { headers: AUTH })).status).toBe(404);
  });

  it('sends timeout event when budget exhausted', async () => {
    const slow = await startMock(4112, { MOCK_STMX_ITEM_DELAY_MS: '300', MOCK_STMX_STREAM_BUDGET_MS: '400' });
    try {
      const { job_id } = await (await fetch(`${slow.base}/api/v1/style-id/jobs`, { method: 'POST', body: csvForm(SAMPLE), headers: AUTH })).json();
      const sse = await (await fetch(`${slow.base}/api/v1/job-stream/${job_id}`, { headers: AUTH })).text();
      expect(sse).toContain('event: timeout');
      expect(sse).toContain('"reconnect":true');
    } finally {
      slow.stop();
    }
  });

  it('webhook registration validation', async () => {
    const put = (u: string) => fetch(`${mock.base}/api/v1/webhook`, { method: 'PUT', headers: { ...AUTH, 'Content-Type': 'application/json' }, body: JSON.stringify({ webhook_url: u }) });
    expect((await put('http://10.0.0.1/x')).status).toBe(400);
    expect((await put('http://example.com/x')).status).toBe(400);
    expect((await put('https://10.0.0.1/x')).status).toBe(400);
    const ok = await put('http://localhost:3000/api/webhooks/stmx');
    expect(ok.status).toBe(200);
    expect((await ok.json()).webhook_secret).toBe('whsec_test');
    await fetch(`${mock.base}/api/v1/webhook`, { method: 'DELETE', headers: AUTH });
  });

  it('delivers signed webhooks, retries with new delivery id when first attempt fails', async () => {
    const m = await startMock(4113, { MOCK_STMX_FAIL_FIRST_WEBHOOK: '1', MOCK_STMX_WEBHOOK_BACKOFF_MS: '100' });
    const got: { h: Record<string, string>; body: string }[] = [];
    const { server, port } = await listen((req, res) => {
      let b = '';
      req.on('data', (c) => (b += c));
      req.on('end', () => { got.push({ h: req.headers as Record<string, string>, body: b }); res.end('{}'); });
    });
    try {
      await fetch(`${m.base}/api/v1/webhook`, { method: 'PUT', headers: { ...AUTH, 'Content-Type': 'application/json' }, body: JSON.stringify({ webhook_url: `http://localhost:${port}/api/webhooks/stmx` }) });
      const r = await (await fetch(`${m.base}/api/v1/style-id/jobs`, { method: 'POST', body: csvForm('image_url\nhttps://x.com/a.jpg\nhttps://x.com/b.jpg\n'), headers: AUTH })).json();
      expect(r.webhook).toBe(true);
      await waitFor(async () => got.length >= 1);
      const d = got[0];
      for (const k of ['x-stmx-event', 'x-stmx-delivery', 'x-stmx-timestamp', 'x-stmx-signature', 'user-agent', 'content-type']) expect(d.h[k]).toBeTruthy();
      expect(verifyWebhook({ secret: 'whsec_test', timestamp: d.h['x-stmx-timestamp'], signature: d.h['x-stmx-signature'], rawBody: d.body, nowSec: Math.floor(Date.now() / 1000), toleranceSec: 30000 }).ok).toBe(true);
      const b = JSON.parse(d.body);
      expect(b).toMatchObject({ event: 'style_id.job.finished', job_id: r.job_id, status: 'done', total: 2, style_id_count: 2, error_count: 0 });
      expect(b.result_url).toBe(`/api/v1/style-id/jobs/${r.job_id}`);
    } finally {
      server.close();
      m.stop();
    }
  });
});

describe('mock-stmx commerce orders', () => {
  const A = '11111111-1111-4111-8111-111111111111';
  const order = (b: unknown) =>
    fetch(`${mock.base}/api/v1/commerce/orders`, { method: 'POST', body: JSON.stringify(b), headers: { ...AUTH, 'Content-Type': 'application/json' } });
  const base = { net_gmv_amount: 1000, currency: 'KRW', purchased_at: new Date().toISOString() };

  it('401 without bearer', async () => {
    expect((await fetch(`${mock.base}/api/v1/commerce/orders`, { method: 'POST', body: '{}' })).status).toBe(401);
  });
  it('201 attributed, 200 duplicate, 200 unattributed, 400 invalid', async () => {
    const r = await order({ ...base, external_order_id: 'O-1', click_id: A });
    expect(r.status).toBe(201);
    const j = await r.json();
    expect(j).toMatchObject({ attributed: true, duplicate: false, commission: { status: 'pending' } });
    expect(j.order_id).toBeTruthy();
    const d = await order({ ...base, external_order_id: 'O-1', click_id: A });
    expect(d.status).toBe(200);
    expect(await d.json()).toMatchObject({ duplicate: true, order_id: j.order_id });
    const n = await order({ ...base, external_order_id: 'O-2', click_id: null });
    expect(n.status).toBe(200);
    expect(await n.json()).toMatchObject({ attributed: false, order_id: null, reason: 'no_click_id' });
    expect((await (await order({ ...base, external_order_id: 'O-3' })).json()).reason).toBe('no_click_id');
    expect((await (await order({ ...base, external_order_id: 'O-4', click_id: 'zzz' })).json()).reason).toBe('click_not_found');
    const bad = await order({ click_id: A });
    expect(bad.status).toBe(400);
    expect(await bad.json()).toMatchObject({ error: 'INVALID_REQUEST' });
  });
});
