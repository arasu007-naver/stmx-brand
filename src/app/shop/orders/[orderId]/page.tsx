import { notFound } from 'next/navigation';
import { currentSession } from '@/lib/brand-session';
import { db } from '@/lib/db';
import { ShopFrame } from '../../shop-frame';

export const dynamic = 'force-dynamic';

export default async function OrderPage({ params }: { params: Promise<{ orderId: string }> }) {
  const { orderId } = await params;
  const o = await db.demoOrder.findUnique({ where: { id: orderId }, include: { product: true } });
  if (!o) notFound();
  const session = await currentSession();
  const manager = session?.brandSlug === o.product.brandSlug ? session : null;
  const failed = o.reason?.startsWith('보고 실패') ?? false;
  const result =
    o.clickId === null
      ? 'click id 없음 (no_click_id) — STMX 전환 보고를 하지 않았습니다.'
      : failed
        ? o.reason
        : o.attributed
          ? '귀속됨'
          : `귀속되지 않음${o.reason ? ` (${o.reason})` : ''}`;

  const badgeClass =
    o.clickId === null ? 'warn' : failed ? 'err' : o.attributed ? 'ok' : 'warn';

  return (
    <ShopFrame brandName={o.product.store ?? o.product.brandSlug} manager={manager}>
      <main>
        {manager && (
          <div className="shop-breadcrumb">
            <a href="/shop">← 전체 상품</a> · <a href="/shop/logs">트래킹 · 주문 로그 보기</a>
          </div>
        )}

        <section className="shop-panel">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, marginBottom: 18 }}>
            <h1 style={{ margin: 0 }}>주문 완료 (결제 시뮬레이션)</h1>
            <span className={`shop-badge ${badgeClass}`}>
              {o.attributed ? 'STMX 귀속 완료' : o.clickId ? (failed ? '웹훅 보고 실패' : '미귀속') : '직접 구매'}
            </span>
          </div>

          <dl data-testid="order" className="shop-dl">
            <dt>주문 번호</dt>
            <dd data-testid="order-id" className="shop-mono">{o.id}</dd>
            <dt>상품</dt>
            <dd>
              <a href={`/shop/products/${o.productId}`}>{o.product.name}</a> ({o.productId})
            </dd>
            <dt>수량</dt>
            <dd>{o.quantity}개</dd>
            <dt>결제 금액</dt>
            <dd><strong>{o.amount.toLocaleString('ko-KR')}원</strong></dd>
            <dt>click id</dt>
            <dd className="shop-mono">{o.clickId ?? '없음'}</dd>
            <dt>STMX 전환 보고 결과</dt>
            <dd data-testid="order-result">{result}</dd>
            {o.stmxStatus !== null && (
              <>
                <dt>HTTP 상태</dt>
                <dd className="shop-mono">{o.stmxStatus}</dd>
              </>
            )}
            {o.stmxOrderId && (
              <>
                <dt>STMX 주문 id</dt>
                <dd data-testid="stmx-order-id" className="shop-mono">{o.stmxOrderId}</dd>
              </>
            )}
          </dl>
        </section>
      </main>
    </ShopFrame>
  );
}
