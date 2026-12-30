import data from '@/data/rosak-products.json';

export type ProductOption = { value: string; soldOut: boolean };
export type ScrapedProduct = {
  cafe24No: string; sku: string; name: string; price: number; regularPrice: number; soldOut: boolean;
  url: string; images: string[]; detailImages: string[]; options: ProductOption[]; origin: string | null;
};
export type CatalogProduct = { id: string } & ScrapedProduct;
export type Catalog = { products: CatalogProduct[]; retired: { id: string; sku: string }[] };

/** 공유 Supabase 의 brands.slug */
export const ROSAK_SLUG = 'rosa-k';

export const catalog: Catalog = data;

// DB(DemoProduct)에 없는 쇼핑몰 정보 — 추가 사진, 상세 이미지, 옵션, 품절 여부.
// 파일은 `npm run demo:fetch-cafe24` 가 만든다.
const byId = new Map(catalog.products.map((p) => [p.id, p]));

/** 쇼핑몰에서 내려간 상품. 주문·크리에이터 링크가 걸려 있을 수 있어 DB 에는 남긴다. */
export const retiredIds: string[] = catalog.retired.map((p) => p.id);
const retired = new Set(retiredIds);

export const rosakDetail = (id: string) => byId.get(id) ?? null;
export const isRetired = (id: string) => retired.has(id);
export const isPurchasable = (id: string) => !retired.has(id) && !byId.get(id)?.soldOut;
