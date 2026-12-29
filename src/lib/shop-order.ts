import { isPurchasable } from './rosak-catalog';
import 'server-only';
import { randomInt } from 'node:crypto';
import { db } from '@/lib/db';
import { stmxFetch } from '@/lib/stmx-client';

const ALNUM = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

export function newOrderId(now = new Date()): string {
  const d = now.toISOString().slice(0, 10).replace(/-/g, '');
  let s = '';
  for (let i = 0; i < 6; i++) s += ALNUM[randomInt(ALNUM.length)];
  return `DEMO-${d}-${s}`;
}

export class ShopError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

type Report = { stmxStatus: number | null; attributed: boolean | null; stmxOrderId: string | null; reason: string | null };

async function report(o: { id: string; amount: number; quantity: number; productId: string; kind: string; clickId: string; createdAt: Date }): Promise<Report> {
  try {
    const res = await stmxFetch('/api/v1/commerce/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(10_000),
      body: JSON.stringify({
        external_order_id: o.id,
        click_id: o.clickId,
        net_gmv_amount: o.amount,
        currency: 'KRW',
        category: o.kind,
        purchased_at: o.createdAt.toISOString(),
        line_items: [{ sku: o.productId, amount: o.amount, quantity: o.quantity }],
      }),
    });
    let j: Record<string, unknown> = {};
    try { j = await res.json(); } catch { /* 본문 없음 */ }
    const str = (v: unknown) => (typeof v === 'string' ? v : null);
    if (!res.ok) {
      const msg = str(j.error) ?? str(j.reason) ?? `HTTP ${res.status}`;
      return { stmxStatus: res.status, attributed: null, stmxOrderId: null, reason: `보고 실패: ${msg}` };
    }
    return {
      stmxStatus: res.status,
      attributed: typeof j.attributed === 'boolean' ? j.attributed : null,
      stmxOrderId: str(j.order_id),
      reason: str(j.reason),
    };
  } catch (e) {
    return { stmxStatus: null, attributed: null, stmxOrderId: null, reason: `보고 실패: ${e instanceof Error ? e.message : String(e)}` };
  }
}

export async function placeOrder(productId: string, quantity: number, clickId: string | null): Promise<string> {
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 10) throw new ShopError(400, '수량은 1~10입니다.');
  const product = await db.demoProduct.findUnique({ where: { id: productId } });
  if (!product) throw new ShopError(404, '상품을 찾을 수 없습니다.');
  if (!isPurchasable(productId)) throw new ShopError(409, '품절되었거나 판매가 끝난 상품입니다.');
  const createdAt = new Date();
  const id = newOrderId(createdAt);
  const amount = product.price * quantity;
  await db.demoOrder.create({ data: { id, productId, quantity, amount, clickId, createdAt } });
  const r: Report = clickId
    ? await report({ id, amount, quantity, productId, kind: product.kind, clickId, createdAt })
    : { stmxStatus: null, attributed: null, stmxOrderId: null, reason: 'no_click_id' };
  await db.demoOrder.update({ where: { id }, data: r });
  return id;
}
