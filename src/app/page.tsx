import { Suspense } from 'react';
import { cookies } from 'next/headers';
import Link from 'next/link';
import type { CSSProperties } from 'react';
import { db } from '@/lib/db';
import { retiredIds, rosakDetail } from '@/lib/rosak-catalog';
import { ClickTracker } from './shop/click-tracker';
import { HomeProductGrid } from './home-product-grid';
import './shop/shop.css';

export const dynamic = 'force-dynamic';

export default async function DemoHomePage() {
  const [cookieStore, products] = await Promise.all([
    cookies(),
    db.demoProduct.findMany({
      where: { id: { notIn: retiredIds } },
      orderBy: [{ no: 'asc' }, { id: 'asc' }],
    }),
  ]);
  const clickId = cookieStore.get('stmx_click_id')?.value ?? null;
  const featured = products.slice(0, 3);

  return (
    <div className="shop-shell">
      <header className="shop-header">
        <div className="shop-header-inner">
          <Link href="/" className="shop-brand">
            <span className="shop-brand-title">ROSA.K</span>
            <span className="shop-brand-sub">DEMO BRAND HOME</span>
          </Link>
          <nav className="shop-nav">
            <Link href="/">홈</Link>
            <Link href="/shop">전체 상품</Link>
            <Link href="/shop/logs">트래킹 · 주문 로그</Link>
            {clickId ? (
              <span className="shop-tracking-pill active" title={clickId}>
                Tracking: {clickId.slice(0, 8)}…
              </span>
            ) : (
              <span className="shop-tracking-pill inactive">No click_id</span>
            )}
          </nav>
        </div>
      </header>

      <Suspense fallback={null}>
        <ClickTracker />
      </Suspense>

      <main className="shop-main">
        <section className="home-hero" data-testid="demo-home-hero">
          <div className="home-hero-copy">
            <h1>ROSA.K · DEMO</h1>
            <p>
              STMX 크리에이터 어필리에이트 링크 귀속과 실시간 주문 전환 흐름을 시연하는 데모 브랜드 공식 홈입니다.
            </p>
            <div className="home-hero-actions">
              <Link href="/shop" className="home-btn-primary">
                전체 스토어 검색 ({products.length})
              </Link>
              <Link href="/shop/logs" className="home-btn-secondary">
                트래킹 · 주문 로그
              </Link>
            </div>
          </div>

          {featured.length > 0 && (
            <div className="home-hero-trio" aria-label="대표 데모 상품 미리보기">
              {featured.map((item, idx) => (
                <a
                  key={item.id}
                  href={`/shop/products/${item.id}`}
                  className="home-trio-tile"
                  title={item.name}
                  style={{ '--tile-delay': `${idx * 90}ms` } as CSSProperties}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={item.imageUrl} alt={item.name} />
                </a>
              ))}
            </div>
          )}
        </section>

        {products.length === 0 ? (
          <div className="shop-panel">
            <p>
              등록된 데모 상품이 없습니다. <code>npm run demo:import-cafe24</code>을 실행하세요.
            </p>
          </div>
        ) : (
          <HomeProductGrid
            products={products.map((p) => ({
              id: p.id,
              no: p.no,
              productNo: p.productNo,
              name: p.name,
              imageUrl: p.imageUrl,
              soldOut: rosakDetail(p.id)?.soldOut ?? false,
              price: p.price,
              regularPrice: p.regularPrice,
              finalPrice: p.finalPrice,
            }))}
          />
        )}

        <footer className="home-footer">
          <span>ROSA.K · DEMO Brand Site — Powered by STMX Affiliate Attribution</span>
          <div style={{ display: 'flex', gap: 16 }}>
            <Link href="/shop">스토어 카탈로그</Link>
            <Link href="/shop/logs">클릭 · 전환 로그</Link>
            <Link href="/upload">관리자 도구</Link>
          </div>
        </footer>
      </main>
    </div>
  );
}
