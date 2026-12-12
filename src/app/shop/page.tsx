import { db } from '@/lib/db';

export const dynamic = 'force-dynamic';
export const metadata = { title: '가상상점' };

export default async function Shop() {
  const products = await db.demoProduct.findMany({ orderBy: { id: 'asc' } });
  return (
    <main>
      <h1>가상상점</h1>
      {products.length === 0 && <p>상품이 없습니다. <code>npm run demo:seed</code>를 실행하세요.</p>}
      <ul data-testid="shop-list" style={{ listStyle: 'none', padding: 0, display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 16 }}>
        {products.map((p) => (
          <li key={p.id} data-testid="shop-item">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={p.imageUrl} alt={p.name} width={160} height={160} style={{ objectFit: 'cover' }} />
            <div><a href={`/shop/products/${p.id}`}>{p.name}</a></div>
            <div>{p.price.toLocaleString('ko-KR')}원</div>
          </li>
        ))}
      </ul>
    </main>
  );
}
