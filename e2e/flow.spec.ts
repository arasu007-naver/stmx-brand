import { test, expect } from '@playwright/test';
import path from 'node:path';
import fs from 'node:fs';
import { E2E } from '../playwright.config';

process.env.DATABASE_URL = 'file:./e2e.db';
const SAMPLE = path.join(process.cwd(), 'sample-products.csv');

test('인증 없이는 401', async () => {
  for (const p of ['/upload', '/settings', '/api/stmx/jobs', '/sample-products.csv', '/jobs/00000000-0000-4000-8000-000000000000']) {
    const r = await fetch(E2E.app + p);
    expect(r.status).toBe(401);
    expect(r.headers.get('www-authenticate')).toBe('Basic realm="stmx-brand-demo"');
    const bad = await fetch(E2E.app + p, { headers: { Authorization: 'Basic ' + Buffer.from('demo:wrong').toString('base64') } });
    expect(bad.status).toBe(401);
  }
  const wh = await fetch(E2E.app + '/api/stmx-webhook', { method: 'POST', body: '{}' });
  expect(wh.status).toBe(401);
  expect(wh.headers.get('www-authenticate')).toBeNull();
});

test('선행 검사 실패 시 네트워크 요청 없음', async ({ page }) => {
  const reqs: string[] = [];
  page.on('request', (r) => { if (r.url().includes('/api/stmx/jobs')) reqs.push(r.url()); });
  await page.goto('/upload');
  await page.setInputFiles('[data-testid=csv-input]', { name: 'bad.csv', mimeType: 'text/csv', buffer: Buffer.from('a,b\n1,2\n') });
  await expect(page.getByTestId('upload-error')).toContainText('이미지 열');
  await page.getByTestId('upload-btn').click();
  await expect(page.getByTestId('upload-error')).toBeVisible();
  expect(reqs).toEqual([]);
});

test('웹훅 등록 → 샘플 업로드 → 스트림 → 완료 → 웹훅 수신 → DB 일치', async ({ page }) => {
  const seen: string[] = [];
  page.on('request', (r) => seen.push(r.url() + JSON.stringify(r.headers()) + (r.postData() ?? '')));
  page.on('response', async (r) => {
    seen.push(r.url() + JSON.stringify(r.headers()));
    if (r.url().includes('/stream')) return; // SSE 본문은 아래 서버 측 검사로 대체
    try { seen.push(await r.text()); } catch { /* 본문 없음 */ }
  });

  // dev 서버의 첫 컴파일 지연이 스트림 시험 시간 예산에 영향을 주지 않도록 먼저 예열한다
  await page.goto('/jobs/00000000-0000-4000-8000-000000000000');
  await page.goto('/settings');
  await page.getByTestId('register').click();
  await expect(page.getByTestId('secret-value')).toHaveText(/^whsec_/);
  await expect(page.getByTestId('webhook-url')).toContainText('/api/stmx-webhook');

  await page.goto('/upload');
  await page.setInputFiles('[data-testid=csv-input]', SAMPLE);
  await expect(page.getByTestId('check-ok')).toContainText('25');
  await page.getByTestId('upload-btn').click();
  await page.waitForURL(/\/jobs\/[0-9a-f-]{36}$/);
  const jobId = page.url().split('/').pop()!;

  // 진행 중 버블이 아래에 추가된다
  await expect(page.getByTestId('bubble-item').first()).toBeVisible();
  await expect(page.getByTestId('bubble-done')).toHaveCount(1, { timeout: 60_000 });
  await expect(page.getByTestId('bubble-done')).toContainText('status=partial');
  await expect(page.getByTestId('bubble-done')).toContainText('style_id_count=22');
  await expect(page.getByTestId('bubble-done')).toContainText('error_count=3');
  await expect(page.getByTestId('bubble-done')).toContainText('total=25');
  await expect(page.getByTestId('progress-text')).toHaveText('25/25');
  expect(await page.getByTestId('progress').evaluate((e: HTMLProgressElement) => [e.value, e.max])).toEqual([25, 25]);
  // timeout 예산(2.5s)을 넘겨도 seq 중복 없음
  const seqs = await page.locator('[data-testid^=bubble-][data-seq]').evaluateAll((els) => els.map((e) => e.getAttribute('data-seq')));
  expect(new Set(seqs).size).toBe(seqs.length);
  expect(seqs).toHaveLength(25);
  await expect(page.getByTestId('error-list').locator('li')).toHaveCount(3);
  await expect(page.getByTestId('error-list')).toContainText('이미지를 불러오지 못했습니다.');
  await expect(page.getByText('재연결 중').first()).toBeVisible();

  // 웹훅 수신 표시 (done 이후면 시각만) + 완료 배너 중복 없음
  await expect(page.getByTestId('webhook-at')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId('bubble-done')).toHaveCount(1);

  // 결과 CSV
  const dl = page.waitForEvent('download');
  await page.getByTestId('csv-download').click();
  const csv = fs.readFileSync(await (await dl).path()!, 'utf8');
  expect(csv).toContain('seq,ref,status,prime_group,prime_target,style_id,candidates,error');

  // DB의 style_id가 화면과 일치
  const { PrismaClient } = await import('@prisma/client');
  const db = new PrismaClient();
  const items = await db.jobItem.findMany({ where: { jobId }, orderBy: { seq: 'asc' } });
  expect(items).toHaveLength(25);
  const shown = await page.locator('[data-testid=bubble-item]').evaluateAll((els) =>
    els.map((e) => [e.getAttribute('data-seq'), e.querySelector('[data-testid=style-id]')?.textContent]));
  for (const [seq, sid] of shown) expect(items.find((i) => String(i.seq) === seq)?.styleId).toBe(sid);
  expect(await db.webhookEvent.count({ where: { jobId } })).toBe(1);
  expect(JSON.stringify(items).includes('PRIVATE')).toBe(false);
  await db.$disconnect();

  // 비공개 필드·API 키는 브라우저에 나타나지 않는다
  const html = await page.content();
  expect(html.includes('PRIVATE')).toBe(false);
  expect(seen.join('\n').includes(E2E.key)).toBe(false);
});

test('SSE 불가 시 폴링 폴백으로 완료', async ({ page }) => {
  await page.route('**/api/stmx/jobs/*/stream*', (r) => r.fulfill({ status: 503, body: 'x' }));
  await page.goto('/upload');
  await page.setInputFiles('[data-testid=csv-input]', SAMPLE);
  await page.getByTestId('upload-btn').click();
  await page.waitForURL(/\/jobs\//);
  await expect(page.getByTestId('bubble-done')).toHaveCount(1, { timeout: 80_000 });
  const seqs = await page.locator('[data-testid^=bubble-][data-seq]').evaluateAll((els) => els.map((e) => e.getAttribute('data-seq')));
  expect(new Set(seqs).size).toBe(seqs.length);
  expect(seqs).toHaveLength(25);
});

test('없는 job은 404', async ({ request }) => {
  const nf = await request.get('/api/stmx/jobs/00000000-0000-4000-8000-000000000000');
  expect(nf.status()).toBe(404);
  expect((await nf.json()).ok).toBe(false);
  expect((await request.get('/api/stmx/jobs/not-a-uuid/stream')).status()).toBe(404);
});
