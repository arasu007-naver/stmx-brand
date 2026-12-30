import Link from 'next/link';
import { redirect } from 'next/navigation';
import { db } from '@/lib/db';
import { currentSession } from '@/lib/brand-session';
import { registeredBrands } from '@/lib/brands';
import { brandPageLinks } from '@/lib/creator-links';
import { PAGE_SIZE, paging } from '@/lib/paging';
import { retiredIds, rosakDetail } from '@/lib/rosak-catalog';
import { cached } from '@/lib/ttl-cache';
import { Pager } from '../shop/pager';
import { ProductCard } from '../shop/product-card';
import stmxLogo from '@/assets/stmx-logo-dark.svg';
import { LogInFormModal } from './log-in-form-modal';
import '../shop/shop.css';

export const dynamic = 'force-dynamic';
export const metadata = { title: '브랜드 상품 — STMX 브랜드 페이지' };

const TTL_MS = 60_000;
type Query = { brand?: string | string[]; page?: string | string[] };
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function LoginPage({ searchParams }: { searchParams: Promise<Query> }) {
  if (await currentSession()) redirect('/shop');
  const query = await searchParams;
  const brands = await cached('brands', TTL_MS, registeredBrands, (v) => v !== null);
  const brand = brands?.find((b) => b.slug === one(query.brand)) ?? brands?.[0];

  return (
    <div className="shop-shell">
      <header className="shop-header">
        <div className="shop-header-inner">
          {/* stmx-web 상단바(LooxTopBar)와 같은 로고 · 같은 크기 */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={stmxLogo.src} alt="STMX" width={97} height={22} />
          <div role="group" aria-label="계정">
            <LogInFormModal />
          </div>
        </div>
      </header>
      <main className="shop-main">
        <h1 className="sr-only">브랜드 상품</h1>
        {brand ? (
          <>
            <nav className="shop-chips login-brands" aria-label="브랜드">
              {brands!.map((b) => (
                <Link
                  key={b.id}
                  href={`/login?brand=${encodeURIComponent(b.slug)}`}
                  className={`shop-chip ${b.id === brand.id ? 'active' : ''}`}
                  aria-current={b.id === brand.id ? 'true' : undefined}
                >
                  {b.name}
                </Link>
              ))}
            </nav>
            <BrandProducts brandId={brand.id} slug={brand.slug} rawPage={one(query.page)} />
          </>
        ) : (
          <div className="shop-panel" data-testid="brands-empty">
            {brands ? '아직 등록된 브랜드가 없습니다.' : '지금은 브랜드 목록을 불러올 수 없습니다. 잠시 후 다시 열어 주세요.'}
          </div>
        )}
      </main>
    </div>
  );
}

async function BrandProducts({ brandId, slug, rawPage }: { brandId: string; slug: string; rawPage: string | undefined }) {
  const where = { brandSlug: slug, id: { notIn: retiredIds } };
  const total = await db.demoProduct.count({ where });
  const state = paging(total, rawPage);
  const [products, links] = await Promise.all([
    db.demoProduct.findMany({ where, orderBy: [{ updatedAt: 'desc' }, { no: 'asc' }, { id: 'asc' }], skip: state.skip, take: PAGE_SIZE }),
    cached(`links:${brandId}`, TTL_MS, () => brandPageLinks(brandId), (v) => v.size > 0),
  ]);

  return (
    <>
      <Pager total={total} state={state} move={{ href: (n) => `/login?brand=${encodeURIComponent(slug)}&page=${n}` }} />
      {total === 0 ? (
        <div className="shop-panel" data-testid="shop-empty">아직 등록된 상품이 없습니다.</div>
      ) : (
        <ul key={`${slug}-${state.page}`} data-testid="shop-list" className="shop-grid">
          {products.map((p, i) => (
            <ProductCard
              key={p.id}
              index={i}
              product={{
                id: p.id, link: links.get(p.id) ?? null, no: p.no, productNo: p.productNo, sku: p.sku, name: p.name,
                imageUrl: p.imageUrl, soldOut: rosakDetail(p.id)?.soldOut ?? false,
                price: p.price, regularPrice: p.regularPrice, finalPrice: p.finalPrice,
              }}
            />
          ))}
        </ul>
      )}
    </>
  );
}
