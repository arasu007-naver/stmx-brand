import { db } from '@/lib/db';
import { retiredIds, rosakDetail } from '@/lib/rosak-catalog';
import { CatalogClient } from './catalog-client';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'ROSA.K — DEMO 브랜드 스토어' };

export default async function Shop() {
  const products = await db.demoProduct.findMany({
    where: { id: { notIn: retiredIds } },
    orderBy: [{ no: 'asc' }, { id: 'asc' }],
  });

  return (
    <main>
      <section className="shop-hero">
        <div>
          <h1>ROSA.K · DEMO 공식 스토어</h1>
          <p>STMX 크리에이터 어필리에이트 트래킹 시뮬레이션 스토어프론트 (1st-party 쿠키 · 7일 귀속 윈도우)</p>
        </div>
        <div style={{ fontSize: 13, color: '#a8a29e' }}>
          총 <strong style={{ color: '#fff' }}>{products.length}</strong>개 상품
        </div>
      </section>

      {products.length === 0 ? (
        <div className="shop-panel">
          <p>
            상품이 없습니다. <code>npm run demo:import-cafe24</code>을 실행하세요.
          </p>
        </div>
      ) : (
        <CatalogClient
          products={products.map((p) => ({
            id: p.id,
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
  );
}
