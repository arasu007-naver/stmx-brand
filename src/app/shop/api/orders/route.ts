import { NextRequest } from 'next/server';
import { placeOrder, ShopError } from '@/lib/shop-order';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  let productId = '';
  let quantity = NaN;
  const ct = req.headers.get('content-type') ?? '';
  try {
    if (ct.includes('application/json')) {
      const b = await req.json();
      productId = String(b?.productId ?? '');
      quantity = Number(b?.quantity);
    } else {
      const fd = await req.formData();
      productId = String(fd.get('productId') ?? '');
      quantity = Number(fd.get('quantity'));
    }
  } catch {
    return new Response('잘못된 요청입니다.', { status: 400 });
  }
  const clickId = req.cookies.get('stmx_click_id')?.value ?? null;
  try {
    const id = await placeOrder(productId, quantity, clickId);
    return new Response(null, { status: 303, headers: { Location: `/shop/orders/${id}` } });
  } catch (e) {
    if (e instanceof ShopError) return new Response(e.message, { status: e.status });
    throw e;
  }
}
