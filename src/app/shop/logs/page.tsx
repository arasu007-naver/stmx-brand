import { requireSession } from '@/lib/brand-session';
import { db } from '@/lib/db';
import { ShopFrame } from '../shop-frame';

export const dynamic = 'force-dynamic';
export const metadata = { title: '트래킹 · 주문 로그 — STMX 브랜드 페이지' };

function fmtTime(d: Date): string {
  return d.toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
}

export default async function ShopLogsPage() {
  const session = await requireSession();
  const ownProduct = { product: { brandSlug: session.brandSlug } };
  const [clicks, orders] = await Promise.all([
    db.demoClickLog.findMany({
      where: ownProduct,
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: { product: { select: { id: true, name: true } } },
    }),
    db.demoOrder.findMany({
      where: ownProduct,
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: { product: { select: { id: true, name: true } } },
    }),
  ]);

  return (
    <ShopFrame brandName={session.brandName} manager={session}>
      <main>
        <div className="shop-breadcrumb">
          <a href="/shop">← 전체 상품</a>
        </div>

        <section className="shop-panel">
          <h2>트래킹 ID (click_id) 로컬 클릭 로그 ({clicks.length})</h2>
          {clicks.length === 0 ? (
            <p style={{ color: '#78716c', fontSize: 14 }}>기록된 클릭 로그가 없습니다.</p>
          ) : (
            <div className="shop-table-wrap">
              <table className="shop-table" data-testid="click-logs-table">
                <thead>
                  <tr>
                    <th>시각</th>
                    <th>click_id</th>
                    <th>상품</th>
                    <th>경로</th>
                    <th>UTM (source / campaign / content)</th>
                    <th>Referrer</th>
                  </tr>
                </thead>
                <tbody>
                  {clicks.map((c) => (
                    <tr key={c.id}>
                      <td className="shop-mono" style={{ whiteSpace: 'nowrap' }}>{fmtTime(c.createdAt)}</td>
                      <td className="shop-mono">{c.clickId}</td>
                      <td>
                        {c.product ? (
                          <a href={`/shop/products/${c.product.id}`}>{c.product.id}</a>
                        ) : (
                          <span style={{ color: '#a8a29e' }}>-</span>
                        )}
                      </td>
                      <td className="shop-mono">{c.path}</td>
                      <td className="shop-mono">
                        {[c.utmSource, c.utmCampaign, c.utmContent].filter(Boolean).join(' / ') || '-'}
                      </td>
                      <td style={{ maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {c.referrer ?? '-'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="shop-panel">
          <h2>주문 및 STMX 웹훅 보고 로그 ({orders.length})</h2>
          {orders.length === 0 ? (
            <p style={{ color: '#78716c', fontSize: 14 }}>기록된 주문이 없습니다.</p>
          ) : (
            <div className="shop-table-wrap">
              <table className="shop-table" data-testid="order-logs-table">
                <thead>
                  <tr>
                    <th>시각</th>
                    <th>주문 번호</th>
                    <th>상품</th>
                    <th>수량 · 금액</th>
                    <th>click_id</th>
                    <th>웹훅 결과</th>
                    <th>STMX 주문 ID</th>
                  </tr>
                </thead>
                <tbody>
                  {orders.map((o) => {
                    const failed = o.reason?.startsWith('보고 실패') ?? false;
                    const badgeClass =
                      o.clickId === null ? 'warn' : failed ? 'err' : o.attributed ? 'ok' : 'warn';
                    return (
                      <tr key={o.id}>
                        <td className="shop-mono" style={{ whiteSpace: 'nowrap' }}>{fmtTime(o.createdAt)}</td>
                        <td className="shop-mono">
                          <a href={`/shop/orders/${o.id}`}>{o.id}</a>
                        </td>
                        <td>
                          <a href={`/shop/products/${o.productId}`}>{o.productId}</a>
                        </td>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          {o.quantity}개 · {o.amount.toLocaleString('ko-KR')}원
                        </td>
                        <td className="shop-mono">{o.clickId ?? '-'}</td>
                        <td>
                          <span className={`shop-badge ${badgeClass}`}>
                            {o.stmxStatus !== null ? `HTTP ${o.stmxStatus} · ` : ''}
                            {o.attributed ? '귀속됨' : o.reason ?? (o.clickId ? '미귀속' : 'no_click_id')}
                          </span>
                        </td>
                        <td className="shop-mono">{o.stmxOrderId ?? '-'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>
    </ShopFrame>
  );
}
