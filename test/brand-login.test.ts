import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type http from 'node:http';
import { NextRequest } from 'next/server';
import { db } from '@/lib/db';
import { registeredBrands } from '@/lib/brands';
import { brandPageLinks } from '@/lib/creator-links';
import { paging } from '@/lib/paging';
import { createSession, findSession, SESSION_COOKIE } from '@/lib/brand-session';
import { POST as login } from '@/app/api/brand/login/route';
import { POST as logout } from '@/app/api/brand/logout/route';
import { GET as getClicks } from '@/app/shop/api/clicks/route';
import { middleware } from '@/middleware';
import { handler, KEYS, PASSWORD } from './fake-supabase';
import { listen } from './helpers';

const BASE = 'https://brand.test';
let server: http.Server;
let url = '';

beforeAll(async () => {
  const s = await listen(handler);
  server = s.server;
  url = `http://localhost:${s.port}`;
});
afterAll(() => server.close());
beforeEach(async () => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = url;
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = KEYS.public;
  process.env.SUPABASE_SERVICE_ROLE_KEY = KEYS.service;
  await db.brandSession.deleteMany();
});

const post = (email: string, password: string, headers: Record<string, string> = {}) =>
  login(new NextRequest(`${BASE}/api/brand/login`, { method: 'POST', headers, body: new URLSearchParams({ email, password }) }));

describe('브랜드 로그인', () => {
  it('담당자는 상품 목록으로 가고, DB 에는 토큰의 해시만 남는다', async () => {
    const r = await post(' rosa.k@stmx.ai ', PASSWORD);
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ ok: true });
    expect(r.headers.get('set-cookie')).toMatch(/Max-Age=43200.*Secure.*HttpOnly.*SameSite=lax/i);
    const token = r.cookies.get(SESSION_COOKIE)!.value;
    expect(await findSession(token)).toMatchObject({ email: 'rosa.k@stmx.ai', brandId: 'b-rosak', brandSlug: 'rosa-k', brandName: 'ROSA.K' });
    expect((await db.brandSession.findFirstOrThrow()).tokenHash).not.toBe(token);
  });

  it.each([
    ['rosa.k@stmx.ai', 'wrong', 'invalid', 401],
    ['', '', 'invalid', 401],
    ['biz@stmx.ai', PASSWORD, 'not_brand', 403],
    ['xrosa.k@stmx.ai', PASSWORD, 'not_brand', 403],
    ['busy@stmx.ai', PASSWORD, 'busy', 429],
    ['down@stmx.ai', PASSWORD, 'unavailable', 503],
  ])('%s / %s 는 %s 로 거절한다', async (email, password, error, status) => {
    const r = await post(email, password);
    expect(r.status).toBe(status);
    expect(await r.json()).toEqual({ error });
    expect(r.headers.get('set-cookie')).toBeNull();
    expect(await db.brandSession.count()).toBe(0);
  });

  it('환경 변수가 없거나 brands 를 못 읽으면 들이지 않는다', async () => {
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'wrong';
    expect((await post('rosa.k@stmx.ai', PASSWORD)).status).toBe(503);
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    expect((await post('rosa.k@stmx.ai', PASSWORD)).status).toBe(503);
  });

  it('다른 사이트에서 보낸 로그인은 403', async () => {
    expect((await post('rosa.k@stmx.ai', PASSWORD, { 'sec-fetch-site': 'cross-site' })).status).toBe(403);
  });

  it('로그아웃하면 토큰이 무효가 되고, 만료된 세션은 쓸 수 없다', async () => {
    const brand = { id: 'b', slug: 'rosa-k', name: 'ROSA.K' };
    const token = await createSession('a@b.c', brand);
    const r = await logout(new NextRequest(`${BASE}/api/brand/logout`, { method: 'POST', headers: { cookie: `${SESSION_COOKIE}=${token}` } }));
    expect(r.headers.get('location')).toBe('/login');
    expect(await findSession(token)).toBeNull();

    const old = await createSession('a@b.c', brand);
    await db.brandSession.updateMany({ data: { expiresAt: new Date(Date.now() - 1) } });
    expect(await findSession(old)).toBeNull();
    expect(await findSession(undefined)).toBeNull();
  });

  it('클릭 기록은 로그인한 브랜드의 것만 준다', async () => {
    await db.demoClickLog.deleteMany();
    for (const [id, brandSlug] of [['T-ROSAK', 'rosa-k'], ['T-OTHER', 'other']]) {
      await db.demoProduct.upsert({ where: { id }, update: {}, create: { id, brandSlug, name: id, imageUrl: 'x', price: 1, kind: 'etc' } });
      await db.demoClickLog.create({ data: { clickId: id, productId: id, path: '/' } });
    }
    const get = (cookie = '') => getClicks(new NextRequest(`${BASE}/shop/api/clicks`, { headers: { cookie } }));
    expect((await get()).status).toBe(401);
    const token = await createSession('o@b.c', { id: 'b-other', slug: 'other', name: '다른 브랜드' });
    const j = (await (await get(`${SESSION_COOKIE}=${token}`)).json()) as { logs: { productId: string }[] };
    expect(j.logs.map((l) => l.productId)).toEqual(['T-OTHER']);
    await db.demoClickLog.deleteMany();
    await db.demoProduct.deleteMany({ where: { id: { in: ['T-ROSAK', 'T-OTHER'] } } });
  });

  it('목록 링크는 올바른 코드만 쓰고, 조회에 실패하면 빈 목록이다', async () => {
    expect([...(await brandPageLinks('b-rosak'))]).toEqual([['stmxdemo-01', 'https://stmx.ai/go/AbCd1234']]);
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'wrong';
    expect((await brandPageLinks('b-rosak')).size).toBe(0);
  });

  it('첫 화면의 브랜드는 담당자가 있는 브랜드뿐이고 이메일은 주지 않는다', async () => {
    expect(await registeredBrands()).toEqual([
      { id: 'b-rosak', slug: 'rosa-k', name: 'ROSA.K' },
      { id: 'b-other', slug: 'other', name: '다른 브랜드' },
    ]);
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'wrong';
    expect(await registeredBrands()).toBeNull();
  });

  it.each([
    [174, undefined, 1, 8, [1, 2, 3, 4, 5]],
    [174, '5', 5, 8, [3, 4, 5, 6, 7]],
    [174, '99', 8, 8, [4, 5, 6, 7, 8]],
    [174, '-1', 1, 8, [1, 2, 3, 4, 5]],
    [48, '2', 2, 2, [1, 2]],
    [0, '3', 1, 1, [1]],
  ])('상품 %i개, page=%s', (total, raw, page, last, pages) => {
    expect(paging(total, raw)).toEqual({ page, last, pages, skip: (page - 1) * 24 });
  });

  it('로그인 경로는 기본 인증 없이 열린다', () => {
    for (const p of ['/login', '/api/brand/login', '/api/brand/logout']) expect(middleware(new NextRequest(BASE + p)).status).toBe(200);
  });
});
