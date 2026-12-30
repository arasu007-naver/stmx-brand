import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { currentSession } from '@/lib/brand-session';
import { db } from '@/lib/db';
import { isPurchasable, isRetired, rosakDetail } from '@/lib/rosak-catalog';
import { UUID_RE } from '@/lib/stmx-client';
import { ShopFrame } from '../../shop-frame';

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

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = await db.demoProduct.findUnique({ where: { id: (await params).id } });
  return p ? { title: `${p.name} — ${p.store ?? p.brandSlug}` } : {};
}

export default async function ProductPage({ params, searchParams }: Props) {
  const { id } = await params;
  const sp = await searchParams;
  const p = await db.demoProduct.findUnique({ where: { id } });
  if (!p) notFound();
  const session = await currentSession();
  const manager = session?.brandSlug === p.brandSlug ? session : null;

  const detail = rosakDetail(p.id);
  const purchasable = isPurchasable(p.id);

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
    <ShopFrame brandName={p.store ?? p.brandSlug} manager={manager}>
      <main>
        {manager && (
          <div className="shop-breadcrumb">
            <a href="/shop">← 전체 상품</a>
          </div>
        )}

        <section className="shop-detail">
          <div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={p.imageUrl} alt={p.name} className="shop-detail-img" />
            {detail && detail.images.length > 1 && (
              <ul className="shop-detail-gallery" data-testid="product-gallery">
                {detail.images.slice(1).map((src, i) => (
                  <li key={src}>
                    <a href={src} target="_blank" rel="noreferrer">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={src} alt={`${p.name} 사진 ${i + 2}`} loading="lazy" />
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="shop-detail-info">
            <div className="shop-detail-id">
              {p.store ?? p.brandSlug} · {p.id}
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

            {detail && (detail.options.length > 0 || detail.origin) && (
              <dl className="shop-dl" data-testid="product-spec">
                {detail.options.length > 0 && (
                  <>
                    <dt>옵션</dt>
                    <dd>{detail.options.map((o) => (o.soldOut ? `${o.value} (품절)` : o.value)).join(', ')}</dd>
                  </>
                )}
                {detail.origin && (
                  <>
                    <dt>원산지</dt>
                    <dd>{detail.origin}</dd>
                  </>
                )}
              </dl>
            )}

            {/* 귀속 상태는 점검용이라 고객에게는 보이지 않는다 */}
            {manager && (activeClickId ? (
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
            ))}

            {detail && purchasable ? (
              <>
                <a href={detail.url} data-testid="buy-external" className="shop-buy-btn shop-buy-link">
                  로사케이 공식몰에서 구매하기
                </a>
                <p style={{ fontSize: 12, color: '#78716c', margin: 0 }}>
                  로사케이 공식 온라인 스토어의 상품 페이지로 이동합니다. 옵션 선택과 결제는 공식몰에서 진행됩니다.
                </p>
              </>
            ) : (
              <>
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
                  <button type="submit" data-testid="buy" className="shop-buy-btn" disabled={!purchasable}>
                    {purchasable ? '구매하기 (결제 시뮬레이션)' : isRetired(p.id) ? '판매 종료' : '품절'}
                  </button>
                </form>

                <p style={{ fontSize: 12, color: '#78716c', margin: 0 }}>
                  실제 결제 없이 주문을 생성하고, 저장된 <code>click_id</code>와 주문 정보를 STMX 웹훅(
                  <code>/api/v1/commerce/orders</code>)으로 전송합니다.
                </p>
              </>
            )}
          </div>
        </section>

        {detail && detail.detailImages.length > 0 && (
          <section className="shop-detail-body" aria-label="상품 상세 정보" data-testid="product-detail-images">
            {detail.detailImages.map((src, i) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={src} src={src} alt={`${p.name} 상세 이미지 ${i + 1}`} loading="lazy" />
            ))}
          </section>
        )}
      </main>
    </ShopFrame>
  );
}
