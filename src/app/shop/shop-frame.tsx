import type { ReactNode } from 'react';
import Link from 'next/link';
import type { BrandSession } from '@prisma/client';

/** 상점 화면의 머리말과 본문 틀. `manager` 는 이 브랜드의 담당자가 로그인한 경우에만 넘긴다. */
export function ShopFrame({ brandName, manager, children }: { brandName: string; manager: BrandSession | null; children: ReactNode }) {
  const title = <span className="shop-brand-title">{brandName}</span>;
  return (
    <>
      <header className="shop-header">
        <div className="shop-header-inner">
          {manager ? <Link href="/shop" className="shop-brand">{title}</Link> : <span className="shop-brand">{title}</span>}
          {manager && (
            <nav className="shop-nav">
              <Link href="/shop">전체 상품</Link>
              <Link href="/shop/logs">트래킹 · 주문 로그</Link>
              <span className="shop-account" data-testid="account">{manager.email}</span>
              <form method="post" action="/api/brand/logout">
                <button type="submit" className="shop-chip">로그아웃</button>
              </form>
            </nav>
          )}
        </div>
      </header>
      <div className="shop-main">{children}</div>
    </>
  );
}
