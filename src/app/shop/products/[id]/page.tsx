import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';
import { db } from '@/lib/db';
import { UUID_RE } from '@/lib/stmx-client';

export const dynamic = 'force-dynamic';

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function firstParam(v: string | string[] | undefined): string | null {
  if (typeof v === 'string') return v;
  if (Array.isArray(v) && typeof v[0] === 'string') return v[0];
  return null;
}

export default async function ProductPage({ params, searchParams }: Props) {
  const { id } = await params;
  const sp = await searchParams;
  const p = await db.demoProduct.findUnique({ where: { id } });
  if (!p) notFound();

  const cookieStore = await cookies();
  const queryClickId = firstParam(sp.stmx_click_id) ?? firstParam(sp.click_id);
  const validQueryClickId = queryClickId && UUID_RE.test(queryClickId) ? queryClickId : null;
  const activeClickId = validQueryClickId ?? cookieStore.get('stmx_click_id')?.value ?? null;
  const clickTime = cookieStore.get('stmx_click_time')?.value ?? null;

  const finalPrice = p.finalPrice ?? p.price;
  const regularPrice = p.regularPrice;
  const instantDiscountPrice = p.instantDiscountPrice;
  const rate =
    regularPrice && regularPrice > finalPrice
      ? Math.round(((regularPrice - finalPrice) / regularPrice) * 100)
      : 0;

  return (
    <main>
      <div className="shop-breadcrumb">
        <a href="/shop">← DEMO 스토어 전체 상품</a>
      </div>

      <section className="shop-detail">
        <div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={p.imageUrl} alt={p.name} className="shop-detail-img" />
        </div>

        <div className="shop-detail-info">
          <div className="shop-detail-id">
            {p.store ?? 'ROSA.K'} · {p.id}
            {p.productNo ? ` · 상품번호 ${p.productNo}` : ''}
            {p.sku ? ` · SKU ${p.sku}` : ''}
          </div>

          <h1 data-testid="product-name" className="shop-detail-name">
            {p.name}
          </h1>

          <div className="shop-price-box">
            {regularPrice && regularPrice > finalPrice && (
              <div className="shop-price-line">
                <span>정상가</span>
                <span style={{ textDecoration: 'line-through' }}>{regularPrice.toLocaleString('ko-KR')}원</span>
              </div>
            )}
            {instantDiscountPrice && instantDiscountPrice !== finalPrice && (
              <div className="shop-price-line">
                <span>즉시할인가</span>
                <span>{instantDiscountPrice.toLocaleString('ko-KR')}원</span>
              </div>
            )}
            <div className="shop-price-line final">
              <span>최종 혜택가 {rate > 0 ? <span className="shop-discount">({rate}% OFF)</span> : null}</span>
              <span data-testid="product-price">{finalPrice.toLocaleString('ko-KR')}원</span>
            </div>
          </div>

          {activeClickId ? (
            <div className="shop-tracking-banner active" data-testid="tracking-status">
              <strong>STMX 트래킹 활성 (1st-party 쿠키 · 7일 귀속)</strong>
              <div className="shop-mono" style={{ marginTop: 4 }}>
                click_id: {activeClickId}
              </div>
              {clickTime && (
                <div style={{ fontSize: 12, marginTop: 2, opacity: 0.85 }}>
                  최근 클릭 기록 시각: {clickTime}
                </div>
              )}
            </div>
          ) : (
            <div className="shop-tracking-banner inactive" data-testid="tracking-status">
              <strong>직접 방문 (트래킹 ID 없음)</strong>
              <div style={{ marginTop: 2 }}>
                크리에이터의 <code>stmx.ai/go/&#123;code&#125;</code> 링크를 통해 유입되면 <code>stmx_click_id</code>가 자동 저장됩니다.
              </div>
            </div>
          )}

          <form method="post" action="/shop/api/orders" className="shop-buy-form">
            <input type="hidden" name="productId" value={p.id} />
            <label className="shop-qty-label">
              수량
              <input
                type="number"
                name="quantity"
                min={1}
                max={10}
                defaultValue={1}
                required
                className="shop-qty-input"
              />
            </label>
            <button type="submit" data-testid="buy" className="shop-buy-btn">
              구매하기 (결제 시뮬레이션)
            </button>
          </form>

          <p style={{ fontSize: 12, color: '#78716c', margin: 0 }}>
            실제 결제 없이 주문을 생성하고, 저장된 <code>click_id</code>와 주문 정보를 STMX 웹훅(
            <code>/api/v1/commerce/orders</code>)으로 전송합니다.
          </p>
        </div>
      </section>
    </main>
  );
}
