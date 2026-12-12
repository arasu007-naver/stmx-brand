import { notFound } from 'next/navigation';
import { db } from '@/lib/db';

export const dynamic = 'force-dynamic';

export default async function ProductPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const p = await db.demoProduct.findUnique({ where: { id } });
  if (!p) notFound();
  return (
    <main>
      <p><a href="/shop">← 가상상점</a></p>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={p.imageUrl} alt={p.name} width={320} style={{ maxWidth: '100%' }} />
      <h1 data-testid="product-name">{p.name}</h1>
      <p data-testid="product-price">{p.price.toLocaleString('ko-KR')}원</p>
      <form method="post" action="/shop/api/orders">
        <input type="hidden" name="productId" value={p.id} />
        <label>수량 <input type="number" name="quantity" min={1} max={10} defaultValue={1} required /></label>{' '}
        <button type="submit" data-testid="buy">구매하기</button>
      </form>
    </main>
  );
}
