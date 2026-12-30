import { db } from '@/lib/db';
import { requireSession } from '@/lib/brand-session';
import { brandPageLinks } from '@/lib/creator-links';
import { retiredIds, rosakDetail, ROSAK_SLUG } from '@/lib/rosak-catalog';
import { CatalogClient } from './catalog-client';
import { ShopFrame } from './shop-frame';

export const dynamic = 'force-dynamic';
export const metadata = { title: '상품 목록 — STMX 브랜드 페이지' };

export default async function Shop() {
  const session = await requireSession();
  const [products, links] = await Promise.all([
    db.demoProduct.findMany({
      where: { brandSlug: session.brandSlug, id: { notIn: retiredIds } },
      orderBy: [{ no: 'asc' }, { id: 'asc' }],
    }),
    brandPageLinks(session.brandId),
  ]);

  return (
    <ShopFrame brandName={session.brandName} manager={session}>
      <main>
        <section className="shop-hero">
          <div>
            <h1>{session.brandName} 상품 목록</h1>
            <p>상품을 누르면 고객이 보는 판매 페이지로 이동합니다.</p>
          </div>
          <div style={{ fontSize: 13, color: '#a8a29e' }}>
            총 <strong style={{ color: '#fff' }}>{products.length}</strong>개 상품
          </div>
        </section>

        {products.length === 0 ? (
          <div className="shop-panel" data-testid="shop-empty">
            <p>아직 등록된 상품이 없습니다. STMX 담당자에게 상품 등록을 요청해 주세요.</p>
          </div>
        ) : (
          <CatalogClient
            showCategories={session.brandSlug === ROSAK_SLUG}
            products={products.map((p) => ({
              id: p.id,
              link: links.get(p.id) ?? null,
              no: p.no,
              productNo: p.productNo,
              sku: p.sku,
              name: p.name,
              imageUrl: p.imageUrl,
              soldOut: rosakDetail(p.id)?.soldOut ?? false,
              price: p.price,
              regularPrice: p.regularPrice,
              finalPrice: p.finalPrice,
            }))}
          />
        )}
      </main>
    </ShopFrame>
  );
}
