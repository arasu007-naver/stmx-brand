import { describe, it, expect, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { db } from '@/lib/db';
import { createSession, SESSION_COOKIE } from '@/lib/brand-session';
import { middleware } from '@/middleware';
import { POST as postClick, GET as getClicks } from '@/app/shop/api/clicks/route';

const CLICK_UUID = '11111111-2222-4333-8444-555555555555';

describe('shop click tracking', () => {
  beforeEach(async () => {
    await db.demoClickLog.deleteMany({});
    await db.demoProduct.upsert({
      where: { id: 'DEMO-001' },
      create: {
        id: 'DEMO-001',
        no: 1,
        productNo: '10007850710',
        name: '[로사케이] 그랑색 자카드 숄더 XL_JB',
        imageUrl: 'data:image/svg+xml;utf8,<svg/>',
        price: 110626,
        regularPrice: 378000,
        finalPrice: 110626,
        kind: 'etc',
      },
      update: {},
    });
  });

  it('middleware accepts /products/[id] with click_id fallback and sets stmx_click_id + stmx_click_time', () => {
    const req = new NextRequest(`https://brand.qoolla.com/products/DEMO-001?click_id=${CLICK_UUID}`);
    const res = middleware(req);
    expect(res.status).toBe(200);
    const setCookie = res.headers.getSetCookie().join('; ');
    expect(setCookie).toContain(`stmx_click_id=${CLICK_UUID}`);
    expect(setCookie).toContain('stmx_click_time=');
    expect(setCookie).toContain('Max-Age=604800');
  });

  it('POST /shop/api/clicks records click log, dedupes rapid repeat, and GET returns it', async () => {
    const req1 = new NextRequest('https://brand.qoolla.com/shop/api/clicks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'User-Agent': 'vitest-agent' },
      body: JSON.stringify({
        clickId: CLICK_UUID,
        productId: 'DEMO-001',
        path: '/shop/products/DEMO-001',
        utmSource: 'stmx',
        utmMedium: 'affiliate',
        utmCampaign: 'creator1',
        utmContent: 'abc123',
      }),
    });
    const res1 = await postClick(req1);
    expect(res1.status).toBe(201);
    const j1 = (await res1.json()) as { ok: boolean; deduplicated: boolean; id: number };
    expect(j1.ok).toBe(true);
    expect(j1.deduplicated).toBe(false);

    // Rapid duplicate within 5s should dedupe
    const req2 = new NextRequest('https://brand.qoolla.com/shop/api/clicks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        clickId: CLICK_UUID,
        productId: 'DEMO-001',
        path: '/shop/products/DEMO-001',
      }),
    });
    const res2 = await postClick(req2);
    expect(res2.status).toBe(200);
    const j2 = (await res2.json()) as { ok: boolean; deduplicated: boolean; id: number };
    expect(j2.deduplicated).toBe(true);
    expect(j2.id).toBe(j1.id);

    const token = await createSession('a@b.c', { id: 'b', slug: 'rosa-k', name: 'ROSA.K' });
    const getRes = await getClicks(new NextRequest('https://brand.qoolla.com/shop/api/clicks?limit=10', { headers: { cookie: `${SESSION_COOKIE}=${token}` } }));
    expect(getRes.status).toBe(200);
    const g = (await getRes.json()) as { ok: boolean; count: number; logs: { clickId: string; productId: string }[] };
    expect(g.count).toBe(1);
    expect(g.logs[0].clickId).toBe(CLICK_UUID);
    expect(g.logs[0].productId).toBe('DEMO-001');
  });

  it('POST /shop/api/clicks rejects invalid click_id with 400', async () => {
    const req = new NextRequest('https://brand.qoolla.com/shop/api/clicks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ clickId: 'not-a-uuid', path: '/shop' }),
    });
    const res = await postClick(req);
    expect(res.status).toBe(400);
  });
});
