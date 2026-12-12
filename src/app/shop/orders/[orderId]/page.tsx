import { notFound } from 'next/navigation';
import { db } from '@/lib/db';

export const dynamic = 'force-dynamic';

export default async function OrderPage({ params }: { params: Promise<{ orderId: string }> }) {
  const { orderId } = await params;
  const o = await db.demoOrder.findUnique({ where: { id: orderId }, include: { product: true } });
  if (!o) notFound();
  const failed = o.reason?.startsWith('보고 실패') ?? false;
  const result = o.clickId === null
    ? 'click id 없음 (no_click_id) — STMX 전환 보고를 하지 않았습니다.'
    : failed ? o.reason
    : o.attributed ? '귀속됨' : `귀속되지 않음${o.reason ? ` (${o.reason})` : ''}`;
  return (
    <main>
      <p><a href="/shop">← 가상상점</a></p>
      <h1>주문 완료</h1>
      <dl data-testid="order">
        <dt>주문 번호</dt><dd data-testid="order-id">{o.id}</dd>
        <dt>상품</dt><dd>{o.product.name}</dd>
        <dt>수량</dt><dd>{o.quantity}</dd>
        <dt>금액</dt><dd>{o.amount.toLocaleString('ko-KR')}원</dd>
        <dt>click id</dt><dd>{o.clickId ?? '없음'}</dd>
        <dt>STMX 전환 보고 결과</dt><dd data-testid="order-result">{result}</dd>
        {o.stmxStatus !== null && (<><dt>HTTP 상태</dt><dd>{o.stmxStatus}</dd></>)}
        {o.stmxOrderId && (<><dt>STMX 주문 id</dt><dd data-testid="stmx-order-id">{o.stmxOrderId}</dd></>)}
      </dl>
    </main>
  );
}
