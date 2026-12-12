import http from 'node:http';
import { randomBytes, randomUUID } from 'node:crypto';
import { parseMockCsv, csvEscape, isPrivateHost, type MockRow } from './csv';
import { signWebhook } from './sign';

const env = (k: string) => process.env[k];
const num = (k: string): number | null => {
  const v = env(k);
  if (v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};
const MAX_BYTES = 10 * 1024 * 1024;
const STYLES: Record<string, { name: string; sub_title: string; definition: string }> = {
  ECSM: { name: '클래식 모던', sub_title: 'Classic Modern', definition: '정제된 실루엣의 모던 클래식 스타일' },
  ICSR: { name: '캐주얼 리브', sub_title: 'Casual Relax', definition: '편안한 일상 캐주얼 스타일' },
  ETDM: { name: '트렌디 대담', sub_title: 'Trendy Daring', definition: '대담한 트렌드 지향 스타일' },
  ITCR: { name: '내추럴 크래프트', sub_title: 'Natural Craft', definition: '자연스러운 소재감 중심 스타일' },
};
const STYLE_IDS = Object.keys(STYLES);

type Item = {
  seq: number; ref: string | null; status: string; prime_group: string | null; prime_target: string | null;
  style_id: string | null; style_ids: string[]; candidates: { style_id: string; style: unknown }[];
  axes?: Record<string, string>; error?: string; elapsed_ms: number; finished_at: string | null;
  [k: string]: unknown;
};
type Job = {
  id: string; status: string; total: number; created_at: string; finished_at: string | null;
  items: Item[]; webhook: boolean; failWebhook: boolean;
};
const jobs = new Map<string, Job>();
let webhookUrl: string | null = null;
let webhookSecret: string | null = null;
let failedFirstDone = false;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const itemDelay = () => num('MOCK_STMX_ITEM_DELAY_MS') ?? 500 + Math.random() * 1500;
const stageDelay = () => num('MOCK_STMX_STAGE_DELAY_MS') ?? 1000;

function counts(j: Job) {
  const done = j.items.filter((i) => i.status === 'done').length;
  const failed = j.items.filter((i) => i.status === 'failed').length;
  return { done, failed, pending: j.total - done - failed };
}
const jobView = (j: Job) => ({
  job_id: j.id, status: j.status, total: j.total, ...counts(j), created_at: j.created_at, finished_at: j.finished_at,
});
function itemView(i: Item) {
  // 시험용: 공개 필드 외의 비공개 필드도 일부러 포함한다 (예제 앱이 걸러내는지 확인)
  return { ...i, result: { observation: 'PRIVATE_OBSERVATION', score: 0.99 }, prompt: 'PRIVATE_PROMPT', image_path: 'private/x.jpg' };
}
function summary(j: Job) {
  return {
    job_id: j.id, status: j.status, total: j.total,
    style_id_count: j.items.filter((i) => i.status === 'done' && i.style_id).length,
    error_count: j.items.filter((i) => i.status === 'failed').length,
    finished_at: j.finished_at,
  };
}

function makeItem(seq: number, r: MockRow): Item {
  return {
    seq, ref: r.ref, status: 'queued', prime_group: null, prime_target: r.primeTarget, style_id: null,
    style_ids: [], candidates: [], elapsed_ms: 0, finished_at: null,
  };
}

async function runJob(j: Job) {
  await sleep(stageDelay());
  j.status = 'priming';
  j.items.forEach((i) => (i.status = 'prime'));
  await sleep(stageDelay());
  j.status = 'running';
  for (const it of j.items) {
    it.status = 'running';
    const d = itemDelay();
    await sleep(d);
    if (it.seq % 7 === 0) {
      it.status = 'failed'; it.error = '이미지를 불러오지 못했습니다.'; it.prime_group = 'not_found';
    } else {
      const sid = STYLE_IDS[it.seq % STYLE_IDS.length];
      it.status = 'done'; it.prime_group = 'found'; it.style_id = sid;
      it.style_ids = it.seq % 3 === 0 ? [sid, STYLE_IDS[(it.seq + 1) % STYLE_IDS.length]] : [sid];
      it.candidates = it.style_ids.map((s, k) => ({ style_id: s, style: k === 1 && it.seq % 2 ? null : STYLES[s] }));
      it.axes = { E: 'E', C: 'C' };
    }
    it.elapsed_ms = Math.round(d);
    it.finished_at = new Date().toISOString();
  }
  const f = j.items.filter((i) => i.status === 'failed').length;
  j.status = f === 0 ? 'done' : f === j.total ? 'failed' : 'partial';
  j.finished_at = new Date().toISOString();
  if (webhookUrl) void deliverWebhook(j);
}

const BACKOFF = [60_000, 300_000, 900_000, 3_600_000, 10_800_000];
async function deliverWebhook(j: Job) {
  const url = webhookUrl!;
  const secret = webhookSecret ?? env('MOCK_STMX_WEBHOOK_SECRET') ?? '';
  const body = JSON.stringify({
    event: 'style_id.job.finished', ...summary(j), created_at: j.created_at,
    result_url: `/api/v1/style-id/jobs/${j.id}`, stream_url: `/api/v1/job-stream/${j.id}`,
  });
  for (let attempt = 0; attempt < 6; attempt++) {
    let ok = false;
    const forceFail = attempt === 0 && !failedFirstDone && (env('MOCK_STMX_FAIL_FIRST_WEBHOOK') === '1' || j.failWebhook);
    if (forceFail) failedFirstDone = true;
    else {
      const ts = Math.floor(Date.now() / 1000);
      try {
        const res = await fetch(url, {
          method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(10_000), body,
          headers: {
            'Content-Type': 'application/json', 'User-Agent': 'STMX-Webhook/1',
            'X-STMX-Event': 'style_id.job.finished', 'X-STMX-Delivery': randomUUID(),
            'X-STMX-Timestamp': String(ts), 'X-STMX-Signature': signWebhook(secret, ts, body),
          },
        });
        ok = res.status >= 200 && res.status < 300;
      } catch { ok = false; }
    }
    if (ok || attempt === 5) return;
    const fixed = num('MOCK_STMX_WEBHOOK_BACKOFF_MS');
    await sleep(fixed ?? BACKOFF[attempt] * (0.9 + Math.random() * 0.2));
  }
}

// ---------- HTTP ----------
const json = (res: http.ServerResponse, status: number, body: unknown) => {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(body));
};
const err = (res: http.ServerResponse, status: number, error: string) =>
  json(res, status, { request_id: randomUUID(), ok: false, error });

class TooLarge extends Error {}
function readBody(req: http.IncomingMessage): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let n = 0;
    req.on('data', (c: Buffer) => {
      n += c.length;
      if (n > MAX_BYTES + 64 * 1024) { reject(new TooLarge()); req.resume(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function authOk(req: http.IncomingMessage): boolean {
  const m = /^Bearer\s+(\S+)$/.exec(req.headers.authorization ?? '');
  if (!m) return false;
  const want = env('MOCK_STMX_API_KEY');
  if (want && want !== '*') return m[1] === want;
  return m[1].startsWith('stmx_live_');
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function validWebhookUrl(u: string): boolean {
  if (u.length > 2048) return false;
  let p: URL;
  try { p = new URL(u); } catch { return false; }
  if (p.username || p.password) return false;
  if (p.protocol === 'http:') return p.hostname === 'localhost' || p.hostname === '127.0.0.1';
  return p.protocol === 'https:' && !isPrivateHost(p.hostname);
}

async function handleCreate(req: http.IncomingMessage, res: http.ServerResponse, url: URL) {
  const ct = (req.headers['content-type'] ?? '').toLowerCase();
  const isMulti = ct.startsWith('multipart/form-data');
  if (!isMulti && !ct.startsWith('text/csv')) return err(res, 415, 'multipart/form-data 또는 text/csv만 지원합니다.');
  if (Number(req.headers['content-length'] ?? 0) > MAX_BYTES + 64 * 1024) return err(res, 413, '파일이 10MB를 넘습니다.');
  let buf: Buffer;
  try { buf = await readBody(req); } catch { return err(res, 413, '파일이 10MB를 넘습니다.'); }
  let text: string;
  if (isMulti) {
    try {
      const fd = await new Request('http://x/', { method: 'POST', headers: { 'content-type': req.headers['content-type']! }, body: new Uint8Array(buf) }).formData();
      const f = fd.get('csv') ?? fd.get('file');
      if (!f || typeof f === 'string') return err(res, 400, 'CSV 파일(csv)이 필요합니다.');
      if (f.size > MAX_BYTES) return err(res, 413, '파일이 10MB를 넘습니다.');
      text = await f.text();
    } catch { return err(res, 400, 'multipart 본문을 읽을 수 없습니다.'); }
  } else {
    if (buf.length > MAX_BYTES) return err(res, 413, '파일이 10MB를 넘습니다.');
    text = buf.toString('utf8');
  }
  const p = parseMockCsv(text);
  if (!p.ok) return err(res, p.status, p.error);
  const id = randomUUID();
  const job: Job = {
    id, status: 'queued', total: p.rows.length, created_at: new Date().toISOString(), finished_at: null,
    items: p.rows.map((r, i) => makeItem(i + 1, r)), webhook: !!webhookUrl, failWebhook: url.searchParams.get('fail_webhook') === '1',
  };
  jobs.set(id, job);
  void runJob(job);
  json(res, 202, {
    request_id: id, ok: true, job_id: id, status: 'queued', total: job.total, max_items: 1000,
    status_url: `/api/v1/style-id/jobs/${id}`, stream_url: `/api/v1/job-stream/${id}`, webhook: job.webhook,
  });
}

function handleGetJob(res: http.ServerResponse, id: string, url: URL) {
  const j = UUID.test(id) ? jobs.get(id) : undefined;
  if (!j) return err(res, 404, '작업을 찾을 수 없습니다.');
  const offset = Math.max(0, Number(url.searchParams.get('offset') ?? 0) || 0);
  const limit = Math.min(500, Math.max(1, Number(url.searchParams.get('limit') ?? 100) || 100));
  const st = url.searchParams.get('status');
  let items = j.items.filter((i) => !st || i.status === st);
  items = items.slice(offset, offset + limit);
  if (url.searchParams.get('format') === 'csv') {
    const head = 'seq,ref,status,prime_group,prime_target,style_id,candidates,error';
    const lines = items.map((i) =>
      [i.seq, i.ref, i.status, i.prime_group, i.prime_target, i.style_id, i.style_ids.join('|'), i.error].map(csvEscape).join(','));
    res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8' });
    return void res.end('﻿' + [head, ...lines].join('\r\n') + '\r\n');
  }
  json(res, 200, { request_id: j.id, job: jobView(j), items: items.map(itemView) });
}

function handleStream(req: http.IncomingMessage, res: http.ServerResponse, id: string, url: URL) {
  const j = UUID.test(id) ? jobs.get(id) : undefined;
  if (!j) return err(res, 404, '작업을 찾을 수 없습니다.');
  const lastId = (req.headers['last-event-id'] as string | undefined) ?? url.searchParams.get('last_event_id') ?? null;
  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive', 'X-Accel-Buffering': 'no',
  });
  res.write('retry: 3000\n\n');
  const send = (event: string, data: unknown, evId?: string) => {
    res.write(`${evId ? `id: ${evId}\n` : ''}event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    lastWrite = Date.now();
  };
  let lastWrite = Date.now();
  const sent = new Map<number, string>(); // seq → finished_at 이미 보낸 item
  const started = Date.now();
  const budget = num('MOCK_STMX_STREAM_BUDGET_MS') ?? 270_000;
  const pollMs = num('MOCK_STMX_STREAM_POLL_MS') ?? 2000;
  const pingMs = num('MOCK_STMX_PING_MS') ?? 15_000;
  let lastJob = '';
  const tick = () => {
    const jv = jobView(j);
    const s = JSON.stringify(jv);
    if (s !== lastJob) { lastJob = s; send('job', jv); }
    for (const it of j.items) {
      if (!it.finished_at || sent.has(it.seq)) continue;
      if (lastId && it.finished_at < lastId && !sent.has(it.seq)) { sent.set(it.seq, it.finished_at); continue; }
      sent.set(it.seq, it.finished_at);
      send('item', itemView(it), it.finished_at);
    }
    if (j.finished_at) {
      send('done', summary(j));
      return stop();
    }
    if (Date.now() - started >= budget) {
      send('timeout', { reconnect: true });
      return stop();
    }
    if (Date.now() - lastWrite >= pingMs) { res.write(': ping\n\n'); lastWrite = Date.now(); }
  };
  const timer = setInterval(tick, pollMs);
  function stop() { clearInterval(timer); res.end(); }
  req.on('close', () => clearInterval(timer));
  tick();
}

async function handleWebhook(req: http.IncomingMessage, res: http.ServerResponse) {
  if (req.method === 'GET') return json(res, 200, { request_id: randomUUID(), webhook_url: webhookUrl, has_secret: !!webhookSecret });
  if (req.method === 'DELETE') { webhookUrl = null; webhookSecret = null; return json(res, 200, { request_id: randomUUID(), ok: true }); }
  if (req.method !== 'PUT') return err(res, 405, 'Method Not Allowed');
  let b: { webhook_url?: unknown; rotate_secret?: unknown };
  try { b = JSON.parse((await readBody(req)).toString('utf8')); } catch { return err(res, 400, 'JSON 본문이 필요합니다.'); }
  if (typeof b.webhook_url !== 'string' || !validWebhookUrl(b.webhook_url))
    return err(res, 400, 'webhook_url은 https 공개 주소여야 합니다 (Mock은 localhost http 허용).');
  const first = !webhookSecret;
  webhookUrl = b.webhook_url;
  if (first || b.rotate_secret === true) webhookSecret = env('MOCK_STMX_WEBHOOK_SECRET') || `whsec_${randomBytes(32).toString('hex')}`;
  json(res, 200, { request_id: randomUUID(), webhook_url: webhookUrl, webhook_secret: first || b.rotate_secret === true ? webhookSecret : undefined });
}

const seenOrders = new Map<string, string>(); // external_order_id → order_id

async function handleCommerceOrder(req: http.IncomingMessage, res: http.ServerResponse) {
  const request_id = randomUUID();
  let b: Record<string, unknown>;
  try { b = JSON.parse((await readBody(req)).toString('utf8')); } catch { b = {}; }
  if (!b || typeof b !== 'object' || Array.isArray(b)) b = {};
  const details: string[] = [];
  const eid = b.external_order_id;
  if (typeof eid !== 'string' || eid.length < 1 || eid.length > 120) details.push('external_order_id');
  const gmv = b.net_gmv_amount;
  if (typeof gmv !== 'number' || !Number.isInteger(gmv) || gmv < 0) details.push('net_gmv_amount');
  if (typeof b.purchased_at !== 'string' || Number.isNaN(Date.parse(b.purchased_at))) details.push('purchased_at');
  if (details.length) return json(res, 400, { request_id, error: 'INVALID_REQUEST', details });
  const click = b.click_id;
  const commission = {
    status: 'pending', rate_bps: 1500, platform_cut_bps: 1800, gross_amount: Math.floor((gmv as number) * 0.15),
    creator_net_amount: Math.floor((gmv as number) * 0.15 * 0.82), pending_until: new Date(Date.now() + 30 * 86400_000).toISOString(),
  };
  const attributedBody = (order_id: string, duplicate: boolean) => ({
    request_id, order_id, attributed: true, duplicate, creator_id: randomUUID(), affiliate_link_id: randomUUID(), commission,
  });
  const existing = seenOrders.get(eid as string);
  if (existing) return json(res, 200, attributedBody(existing, true));
  if (click === undefined || click === null || click === '')
    return json(res, 200, { request_id, attributed: false, order_id: null, reason: 'no_click_id' });
  if (typeof click !== 'string' || !UUID.test(click))
    return json(res, 200, { request_id, attributed: false, order_id: null, reason: 'click_not_found' });
  const order_id = randomUUID();
  seenOrders.set(eid as string, order_id);
  json(res, 201, attributedBody(order_id, false));
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? '/', 'http://mock');
    const p = url.pathname;
    if (!p.startsWith('/api/v1/')) return err(res, 404, 'Not Found');
    if (!authOk(req)) return err(res, 401, '유효한 API 키가 필요합니다.');
    if (p === '/api/v1/me' && req.method === 'GET') return json(res, 200, { request_id: randomUUID(), ok: true, name: 'mock-brand' });
    if (p === '/api/v1/style-id/jobs' && req.method === 'POST') return await handleCreate(req, res, url);
    if (p === '/api/v1/style-id/jobs' && req.method === 'GET') {
      const limit = Math.min(100, Math.max(1, Number(url.searchParams.get('limit') ?? 20) || 20));
      const list = [...jobs.values()].reverse().slice(0, limit).map(jobView);
      return json(res, 200, { request_id: randomUUID(), jobs: list });
    }
    let m = /^\/api\/v1\/style-id\/jobs\/([^/]+)$/.exec(p);
    if (m && req.method === 'GET') return handleGetJob(res, m[1], url);
    m = /^\/api\/v1\/job-stream\/([^/]+)$/.exec(p);
    if (m && req.method === 'GET') return handleStream(req, res, m[1], url);
    if (p === '/api/v1/commerce/orders' && req.method === 'POST') return await handleCommerceOrder(req, res);
    if (p === '/api/v1/webhook') return await handleWebhook(req, res);
    return err(res, 404, 'Not Found');
  } catch {
    if (!res.headersSent) err(res, 500, 'internal error');
    else res.end();
  }
});

const port = num('MOCK_STMX_PORT') ?? 4010;
server.listen(port, () => console.log(`mock-stmx listening on :${port}`));
