import { Suspense } from 'react';
import { cookies } from 'next/headers';
import Link from 'next/link';
import { ClickTracker } from './click-tracker';
import './shop.css';

export const dynamic = 'force-dynamic';

export default async function ShopLayout({ children }: { children: React.ReactNode }) {
  const cookieStore = await cookies();
  const clickId = cookieStore.get('stmx_click_id')?.value ?? null;

  return (
    <div className="shop-shell">
      <header className="shop-header">
        <div className="shop-header-inner">
          <Link href="/" className="shop-brand">
            <span className="shop-brand-title">ROSA.K</span>
            <span className="shop-brand-sub">DEMO BRAND STOREFRONT</span>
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
      <div className="shop-main">{children}</div>
    </div>
  );
}
