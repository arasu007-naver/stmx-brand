import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { startMock, csvForm, SAMPLE, waitFor } from './helpers';
import { POST as upload } from '@/app/api/stmx/jobs/route';
import { GET as getJob } from '@/app/api/stmx/jobs/[jobId]/route';
import { GET as stream } from '@/app/api/stmx/jobs/[jobId]/stream/route';
import { publish } from '@/lib/job-events';
import { db } from '@/lib/db';

let mock: Awaited<ReturnType<typeof startMock>>;
beforeAll(async () => {
  mock = await startMock(4121, { MOCK_STMX_ITEM_DELAY_MS: '40', MOCK_STMX_STREAM_BUDGET_MS: '60000' });
  process.env.STMX_API_BASE_URL = mock.base;
  process.env.STMX_API_KEY = 'stmx_live_test';
});
afterAll(() => mock.stop());

const up = (fd: FormData) => upload(new Request('http://x/api/stmx/jobs', { method: 'POST', body: fd }));
const p = (jobId: string) => ({ params: Promise.resolve({ jobId }) });
const NONE = '00000000-0000-4000-8000-000000000000';

describe('proxy routes', () => {
  it('upload → 202, Job stored; mock 400 passes through without Job', async () => {
    const r = await up(csvForm(SAMPLE, 'sample-products.csv'));
    expect(r.status).toBe(202);
    const b = await r.json();
    expect(b.job_id).toMatch(/^[0-9a-f-]{36}$/);
    expect(b.stream_url).toContain(b.job_id);
    expect(await db.job.findUnique({ where: { id: b.job_id } })).toMatchObject({ total: 25 });

    const before = await db.job.count();
    const bad = await up(csvForm('image_url\nhttp://localhost/a.jpg\n'));
    expect(bad.status).toBe(400);
    expect((await bad.json()).error).toContain('CSV 2행');
    expect(await db.job.count()).toBe(before);

    expect((await up(csvForm('a,b\n1,2'))).status).toBe(400);
    expect((await up(csvForm('image_url\nx', 'a.txt'))).status).toBe(400);
  });

  it('job proxy: json w/ local field + db items w/o private fields; csv; 404s', async () => {
    const { job_id } = await (await up(csvForm('image_url\nhttps://x.com/1.jpg\nhttps://x.com/2.jpg\n'))).json();
    const j = await waitFor(async () => {
      const r = await getJob(new Request(`http://x/api/stmx/jobs/${job_id}`), p(job_id));
      const b = await r.json();
      return b.job.finished_at ? b : null;
    });
    expect(j.local).toEqual({ webhook_received_at: null });
    const items = await db.jobItem.findMany({ where: { jobId: job_id } });
    expect(items).toHaveLength(2);
    expect(JSON.stringify(items)).not.toContain('PRIVATE');
    const csv = await getJob(new Request(`http://x/api/stmx/jobs/${job_id}?format=csv`), p(job_id));
    expect(csv.headers.get('content-disposition')).toBe(`attachment; filename="style-id-${job_id}.csv"`);
    expect(await csv.text()).toContain('seq,ref,status,prime_group,prime_target,style_id,candidates,error');
    const nf = await getJob(new Request('http://x'), p(NONE));
    expect(nf.status).toBe(404);
    expect((await nf.json()).error).toBe('작업을 찾을 수 없습니다.');
    expect((await getJob(new Request('http://x'), p('nope'))).status).toBe(404);
  });

  it('stream relay: headers, bytes, Last-Event-ID, webhook_received injection, 404', async () => {
    const { job_id } = await (await up(csvForm(SAMPLE, 'a.csv'))).json();
    const res = await stream(new Request(`http://x/s`), p(job_id));
    expect(res.headers.get('content-type')).toBe('text/event-stream; charset=utf-8');
    expect(res.headers.get('cache-control')).toBe('no-cache, no-transform');
    expect(res.headers.get('x-accel-buffering')).toBe('no');
    setTimeout(() => publish(job_id, { type: 'webhook_received', job_id, status: 'partial', total: 25, style_id_count: 1, error_count: 1, finished_at: null, received_at: new Date().toISOString() }), 300);
    const text = await res.text();
    expect(text).toContain('event: job');
    expect(text).toContain('event: item');
    expect(text).toContain('event: done');
    expect(text).toContain('event: webhook_received\ndata: {"type":"webhook_received"');
    // 삽입은 이벤트 경계에서만: webhook_received 앞은 빈 줄
    expect(text).toMatch(/\n\nevent: webhook_received/);

    const rows = await (await fetch(`${mock.base}/api/v1/style-id/jobs/${job_id}?limit=500`, { headers: { Authorization: 'Bearer stmx_live_test' } })).json();
    const mid = rows.items[9].finished_at;
    const r2 = await stream(new Request(`http://x/s?last_event_id=${encodeURIComponent(mid)}`), p(job_id));
    expect(((await r2.text()).match(/event: item/g) ?? []).length).toBe(16);
    const r3 = await stream(new Request(`http://x/s`, { headers: { 'Last-Event-ID': mid } }), p(job_id));
    expect(((await r3.text()).match(/event: item/g) ?? []).length).toBe(16);

    const nf = await stream(new Request('http://x/s'), p(NONE));
    expect(nf.status).toBe(404);
    expect((await nf.json()).ok).toBe(false);
    expect((await stream(new Request('http://x/s'), p('nope'))).status).toBe(404);
  });
});
