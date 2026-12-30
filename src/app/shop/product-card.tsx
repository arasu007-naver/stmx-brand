import type { CSSProperties } from 'react';

export type CatalogItem = {
  id: string;
  /** 제휴 링크. 없으면 이 사이트의 판매 페이지로 간다. */
  link: string | null;
  no: number | null;
  productNo: string | null;
  sku: string | null;
  name: string;
  imageUrl: string;
  soldOut: boolean;
  price: number;
  regularPrice: number | null;
  finalPrice: number | null;
};

export function discountRate(regularPrice: number | null, finalPrice: number): number {
  if (!regularPrice || regularPrice <= finalPrice) return 0;
  return Math.round(((regularPrice - finalPrice) / regularPrice) * 100);
}

export function ProductCard({ product: p, index }: { product: CatalogItem; index: number }) {
  const finalPrice = p.finalPrice ?? p.price;
  const rate = discountRate(p.regularPrice, finalPrice);
  // 제휴 링크는 쇼핑몰로 나가므로 목록을 남겨 두고 새 탭에서 연다
  const linkProps = p.link ? { href: p.link, target: '_blank', rel: 'noopener' } : { href: `/shop/products/${p.id}` };
  const staggerStyle = { '--item-delay': `${(index % 8) * 45}ms` } as CSSProperties;
  return (
    <li data-testid="shop-item" className="shop-card is-revealed" style={staggerStyle}>
      <a {...linkProps} className="shop-card-img-wrap">
        {p.soldOut ? (
          <span className="shop-card-badge">품절</span>
        ) : (
          rate > 0 && <span className="shop-card-badge">-{rate}%</span>
        )}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={p.imageUrl} alt={p.name} className="shop-card-img" loading="lazy" />
        <span className="shop-card-cta">상세 보기</span>
      </a>
      <div className="shop-card-body">
        <div className="shop-card-meta">
          <span>{p.id}</span>
          {p.productNo && <span>#{p.productNo}</span>}
        </div>
        <a {...linkProps} className="shop-card-title">
          {p.name}
        </a>
        <div className="shop-price-row">
          {rate > 0 && <span className="shop-discount">{rate}%</span>}
          <span className="shop-final-price">{finalPrice.toLocaleString('ko-KR')}원</span>
          {p.regularPrice && p.regularPrice > finalPrice && (
            <span className="shop-regular-price">{p.regularPrice.toLocaleString('ko-KR')}원</span>
          )}
        </div>
      </div>
    </li>
  );
}
