'use client';

import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';

export type HomeProductItem = {
  id: string;
  no: number | null;
  productNo: string | null;
  name: string;
  imageUrl: string;
  price: number;
  regularPrice: number | null;
  finalPrice: number | null;
};

type CategoryKey = 'all' | 'tote' | 'shoulder' | 'cross' | 'slg';

const CATEGORIES: { key: CategoryKey; label: string }[] = [
  { key: 'all', label: '전체 컬렉션' },
  { key: 'tote', label: '토트 · 쇼퍼' },
  { key: 'shoulder', label: '숄더 · 호보' },
  { key: 'cross', label: '크로스 · 버킷' },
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

const INITIAL_LIMIT = 24;

export function HomeProductGrid({ products }: { products: HomeProductItem[] }) {
  const [category, setCategory] = useState<CategoryKey>('all');
  const [showAll, setShowAll] = useState(false);
  const gridRef = useRef<HTMLUListElement | null>(null);

  const filtered = useMemo(
    () => products.filter((p) => matchCategory(p.name, category)),
    [products, category],
  );

  const visible = useMemo(
    () => (showAll ? filtered : filtered.slice(0, INITIAL_LIMIT)),
    [filtered, showAll],
  );

  useEffect(() => {
    const listEl = gridRef.current;
    if (!listEl || typeof window === 'undefined') return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

    const cards = Array.from(listEl.querySelectorAll<HTMLElement>('.shop-card'));
    if (cards.length === 0) return;

    if (typeof IntersectionObserver === 'undefined') {
      cards.forEach((c) => c.classList.add('is-revealed'));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const el = entry.target as HTMLElement;
          el.classList.remove('is-pending-reveal');
          el.classList.add('is-revealed');
          observer.unobserve(el);
        });
      },
      { rootMargin: '40px 0px', threshold: 0.08 },
    );

    cards.forEach((card) => {
      if (card.classList.contains('is-revealed')) return;
      const rect = card.getBoundingClientRect();
      if (rect.top < window.innerHeight + 40) {
        card.classList.add('is-revealed');
      } else {
        card.classList.add('is-pending-reveal');
        observer.observe(card);
      }
    });

    return () => observer.disconnect();
  }, [category, showAll, visible.length]);

  return (
    <section aria-label="제품 이미지 그리드">
      <div className="home-section-head">
        <div>
          <h2>제품 컬렉션</h2>
          <p className="home-section-sub">
            총 {filtered.length}개 아이템 중 {visible.length}개 표시 — 카드를 선택하면 상세 판매 및 STMX 귀속 결제 페이지로 이동합니다.
          </p>
        </div>

        <div className="shop-chips" role="tablist" aria-label="홈 카테고리 필터">
          {CATEGORIES.map((c) => (
            <button
              key={c.key}
              type="button"
              role="tab"
              aria-selected={category === c.key}
              className={`shop-chip ${category === c.key ? 'active' : ''}`}
              onClick={() => {
                setCategory(c.key);
                setShowAll(false);
              }}
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>

      <ul
        key={category}
        ref={gridRef}
        data-testid="home-product-grid"
        className="shop-grid"
      >
        {visible.map((p, idx) => {
          const finalPrice = p.finalPrice ?? p.price;
          const rate = discountRate(p.regularPrice, finalPrice);
          const staggerStyle = {
            '--item-delay': `${(idx % 8) * 50}ms`,
          } as CSSProperties;

          return (
            <li
              key={p.id}
              data-testid="home-product-card"
              className="shop-card"
              style={staggerStyle}
            >
              <a href={`/shop/products/${p.id}`} className="shop-card-img-wrap">
                {rate > 0 && <span className="shop-card-badge">-{rate}%</span>}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={p.imageUrl}
                  alt={p.name}
                  className="shop-card-img"
                  loading={idx < 8 ? 'eager' : 'lazy'}
                />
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

      {filtered.length > INITIAL_LIMIT && (
        <div style={{ marginTop: 28, display: 'flex', justifyContent: 'center', gap: 12 }}>
          {!showAll ? (
            <button
              type="button"
              data-testid="home-show-more"
              className="shop-chip active"
              style={{ padding: '11px 22px', fontSize: 14, fontWeight: 600 }}
              onClick={() => setShowAll(true)}
            >
              전체 {filtered.length}개 제품 모두 펼치기
            </button>
          ) : (
            <a
              href="/shop"
              className="shop-chip"
              style={{ padding: '11px 22px', fontSize: 14, fontWeight: 600, textDecoration: 'none' }}
            >
              상세 검색 · 정렬 스토어로 이동
            </a>
          )}
        </div>
      )}
    </section>
  );
}
