'use client';

import { useMemo, useState } from 'react';
import { matchCategory, type CategoryKey } from '@/lib/shop-category';
import { PAGE_SIZE, paging } from '@/lib/paging';
import { Pager } from './pager';
import { discountRate, ProductCard, type CatalogItem } from './product-card';

type SortKey = 'no' | 'price_asc' | 'price_desc' | 'discount_desc';

const CATEGORIES: { key: CategoryKey; label: string }[] = [
  { key: 'all', label: '전체' },
  { key: 'tote', label: '토트 · 쇼퍼' },
  { key: 'shoulder', label: '숄더 · 호보' },
  { key: 'cross', label: '크로스 · 슬링 · 버킷' },
  { key: 'slg', label: '지갑 · 액세서리' },
  { key: 'golf', label: '골프 (PRIVEE)' },
  { key: 'etc', label: '스트랩 · 참 · 소품' },
];

/** 분류 규칙(shop-category)은 ROSA.K 상품명에 맞춘 것이라 다른 브랜드에서는 분류 단추를 숨긴다. */
export function CatalogClient({ products, showCategories }: { products: CatalogItem[]; showCategories: boolean }) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<CategoryKey>('all');
  const [sort, setSort] = useState<SortKey>('no');
  const [page, setPage] = useState(1);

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

  const state = paging(filtered.length, String(page));
  const shown = filtered.slice(state.skip, state.skip + PAGE_SIZE);

  return (
    <>
      <div className="shop-controls">
        <input
          type="search"
          className="shop-search"
          placeholder="상품명, 상품번호, SKU 검색"
          value={query}
          onChange={(e) => { setQuery(e.target.value); setPage(1); }}
          aria-label="상품 검색"
        />
        {showCategories && <div className="shop-chips" role="tablist" aria-label="카테고리 필터">
          {CATEGORIES.map((c) => (
            <button
              key={c.key}
              type="button"
              className={`shop-chip ${category === c.key ? 'active' : ''}`}
              onClick={() => { setCategory(c.key); setPage(1); }}
            >
              {c.label}
            </button>
          ))}
        </div>}
        <select
          className="shop-select"
          value={sort}
          onChange={(e) => { setSort(e.target.value as SortKey); setPage(1); }}
          aria-label="정렬"
        >
          <option value="no">기본순</option>
          <option value="price_asc">낮은 가격순</option>
          <option value="price_desc">높은 가격순</option>
          <option value="discount_desc">할인율순</option>
        </select>
      </div>

      <Pager total={filtered.length} state={state} move={{ onPage: setPage }} />

      <ul key={`${category}-${sort}-${state.page}`} data-testid="shop-list" className="shop-grid">
        {shown.map((p, idx) => <ProductCard key={p.id} product={p} index={idx} />)}
      </ul>
    </>
  );
}
