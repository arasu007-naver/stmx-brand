'use client';

import { useMemo, useState, type CSSProperties } from 'react';

export type CatalogItem = {
  id: string;
  no: number | null;
  productNo: string | null;
  sku: string | null;
  name: string;
  imageUrl: string;
  price: number;
  regularPrice: number | null;
  finalPrice: number | null;
};

type CategoryKey = 'all' | 'tote' | 'shoulder' | 'cross' | 'slg';
type SortKey = 'no' | 'price_asc' | 'price_desc' | 'discount_desc';

const CATEGORIES: { key: CategoryKey; label: string }[] = [
  { key: 'all', label: '전체' },
  { key: 'tote', label: '토트 · 쇼퍼' },
  { key: 'shoulder', label: '숄더 · 호보' },
  { key: 'cross', label: '크로스 · 슬링 · 버킷' },
  { key: 'slg', label: '지갑 · 액세서리' },
];

function matchCategory(name: string, cat: CategoryKey): boolean {
  if (cat === 'all') return true;
  if (cat === 'tote') return name.includes('토트') || name.includes('쇼퍼') || name.includes('보스톤');
  if (cat === 'shoulder') return name.includes('숄더') || name.includes('호보') || name.includes('바게트');
  if (cat === 'cross') {
    return (
      name.includes('크로스') ||
      name.includes('슬링') ||
      name.includes('버킷') ||
      name.includes('메신져') ||
      name.includes('백팩') ||
      name.includes('클러치')
    );
  }
  if (cat === 'slg') {
    return name.includes('지갑') || name.includes('여권') || name.includes('러기지택') || name.includes('케이스');
  }
  return true;
}

function discountRate(regularPrice: number | null, finalPrice: number): number {
  if (!regularPrice || regularPrice <= finalPrice) return 0;
  return Math.round(((regularPrice - finalPrice) / regularPrice) * 100);
}

export function CatalogClient({ products }: { products: CatalogItem[] }) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<CategoryKey>('all');
  const [sort, setSort] = useState<SortKey>('no');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = products.filter((p) => {
      if (!matchCategory(p.name, category)) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q) ||
        (p.productNo ?? '').toLowerCase().includes(q) ||
        (p.sku ?? '').toLowerCase().includes(q)
      );
    });

    const sorted = [...list];
    if (sort === 'price_asc') {
      sorted.sort((a, b) => a.price - b.price);
    } else if (sort === 'price_desc') {
      sorted.sort((a, b) => b.price - a.price);
    } else if (sort === 'discount_desc') {
      sorted.sort((a, b) => discountRate(b.regularPrice, b.price) - discountRate(a.regularPrice, a.price));
    } else {
      sorted.sort((a, b) => (a.no ?? 9999) - (b.no ?? 9999) || a.id.localeCompare(b.id));
    }
    return sorted;
  }, [products, query, category, sort]);

  return (
    <>
      <div className="shop-controls">
        <input
          type="search"
          className="shop-search"
          placeholder="상품명, DEMO-001, 상품번호, SKU 검색..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="상품 검색"
        />
        <div className="shop-chips" role="tablist" aria-label="카테고리 필터">
          {CATEGORIES.map((c) => (
            <button
              key={c.key}
              type="button"
              className={`shop-chip ${category === c.key ? 'active' : ''}`}
              onClick={() => setCategory(c.key)}
            >
              {c.label}
            </button>
          ))}
        </div>
        <select
          className="shop-select"
          value={sort}
          onChange={(e) => setSort(e.target.value as SortKey)}
          aria-label="정렬"
        >
          <option value="no">기본순</option>
          <option value="price_asc">낮은 가격순</option>
          <option value="price_desc">높은 가격순</option>
          <option value="discount_desc">할인율순</option>
        </select>
      </div>

      <p style={{ fontSize: 13, color: '#78716c', margin: '0 0 14px' }}>
        표시 중: <strong>{filtered.length}</strong> / 전체 {products.length}개 상품
      </p>

      <ul key={`${category}-${sort}`} data-testid="shop-list" className="shop-grid">
        {filtered.map((p, idx) => {
          const finalPrice = p.finalPrice ?? p.price;
          const rate = discountRate(p.regularPrice, finalPrice);
          const staggerStyle = { '--item-delay': `${(idx % 8) * 45}ms` } as CSSProperties;
          return (
            <li key={p.id} data-testid="shop-item" className="shop-card is-revealed" style={staggerStyle}>
              <a href={`/shop/products/${p.id}`} className="shop-card-img-wrap">
                {rate > 0 && <span className="shop-card-badge">-{rate}%</span>}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.imageUrl} alt={p.name} className="shop-card-img" loading="lazy" />
                <span className="shop-card-cta">상세 보기</span>
              </a>
              <div className="shop-card-body">
                <div className="shop-card-meta">
                  <span>{p.id}</span>
                  {p.productNo && <span>#{p.productNo}</span>}
                </div>
                <a href={`/shop/products/${p.id}`} className="shop-card-title">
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
        })}
      </ul>
    </>
  );
}
