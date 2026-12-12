import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { db } from '@/lib/db';
import { POST } from '@/app/shop/api/orders/route';
import { newOrderId } from '@/lib/shop-order';
import { startMock } from './helpers';

const A = '11111111-1111-4111-8111-111111111111';
let mock: Awaited<ReturnType<typeof startMock>>;
const KEY = 'stmx_live_shop_test_key';

beforeAll(async () => {
  mock = await startMock(4112, { MOCK_STMX_API_KEY: KEY });
  process.env.STMX_API_BASE_URL = mock.base;
  process.env.STMX_API_KEY = KEY;
  await db.demoOrder.deleteMany();
  await db.demoProduct.deleteMany();
  await db.demoProduct.create({ data: { id: 'stmxdemo-01', name: '테스트 상품', imageUrl: 'https://x.test/a.jpg', price: 39000, kind: 'top' } });
});
afterAll(() => mock.stop());
beforeEach(() => { process.env.STMX_API_BASE_URL = mock.base; });

const buy = (body: unknown, cookie?: string, json = true) =>
  POST(new NextRequest('http://localhost/shop/api/orders', {
    method: 'POST',
    headers: { ...(cookie ? { cookie } : {}), ...(json ? { 'content-type': 'application/json' } : {}) },
    body: json ? JSON.stringify(body) : (body as FormData),
  }));
const orderOf = async (res: Response) => {
  expect(res.status).toBe(303);
  const loc = res.headers.get('location')!;
  expect(loc).toMatch(/^\/shop\/orders\/DEMO-\d{8}-[A-Z0-9]{6}$/);
  return db.demoOrder.findUniqueOrThrow({ where: { id: loc.split('/').pop()! } });
};

describe('구매 처리', () => {
  it('주문 id 형식', () => expect(newOrderId()).toMatch(/^DEMO-\d{8}-[A-Z0-9]{6}$/));

  it('쿠키 있으면 STMX에 보고하고 귀속 결과를 저장', async () => {
    const o = await orderOf(await buy({ productId: 'stmxdemo-01', quantity: 2 }, `stmx_click_id=${A}`));
    expect(o).toMatchObject({ amount: 78000, clickId: A, stmxStatus: 201, attributed: true });
    expect(o.stmxOrderId).toBeTruthy();
  });
  it('form 으로도 동작', async () => {
    const fd = new FormData(); fd.set('productId', 'stmxdemo-01'); fd.set('quantity', '1');
    const o = await orderOf(await buy(fd, `stmx_click_id=${A}`, false));
    expect(o.amount).toBe(39000);
  });
  it('쿠키 없으면 STMX 호출 없이 no_click_id', async () => {
    process.env.STMX_API_BASE_URL = 'http://127.0.0.1:1'; // 호출하면 실패 사유가 달라진다
    const o = await orderOf(await buy({ productId: 'stmxdemo-01', quantity: 1 }));
    expect(o).toMatchObject({ clickId: null, attributed: null, reason: 'no_click_id', stmxStatus: null });
  });
  it('STMX 연결 실패여도 주문은 완료', async () => {
    process.env.STMX_API_BASE_URL = 'http://127.0.0.1:1';
    const o = await orderOf(await buy({ productId: 'stmxdemo-01', quantity: 1 }, `stmx_click_id=${A}`));
    expect(o.attributed).toBeNull();
    expect(o.reason).toContain('보고 실패');
  });
  it('STMX 401(키 오류)도 주문은 완료', async () => {
    process.env.STMX_API_KEY = 'stmx_live_wrong';
    try {
      const o = await orderOf(await buy({ productId: 'stmxdemo-01', quantity: 1 }, `stmx_click_id=${A}`));
      expect(o.stmxStatus).toBe(401);
      expect(o.reason).toContain('보고 실패');
    } finally { process.env.STMX_API_KEY = KEY; }
  });
  it('잘못된 입력', async () => {
    expect((await buy({ productId: 'nope', quantity: 1 })).status).toBe(404);
    expect((await buy({ productId: 'stmxdemo-01', quantity: 11 })).status).toBe(400);
    expect((await buy({ productId: 'stmxdemo-01', quantity: 0 })).status).toBe(400);
  });
});
