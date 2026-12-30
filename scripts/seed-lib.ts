// 시드 스크립트의 순수 로직 (네트워크·DB 없음)
export const BRAND_SLUG = 'stmx-demo-brand';
export const BRAND_NAME = '가상상점';
export const SOURCE = 'stmx-brand-demo';
export const KIND_LABEL: Record<string, string> = { top: '상의', bottom: '하의', etc: '기타' };
export const COUNT = 20;

export type SourceProduct = {
  id: string; name: string; image_url: string; thumbnail: string | null; naver_url: string;
  sale_price: number | null; naver_product_id: string;
};
export type SourceModel = { id: string; clothing_kind: string; category_id: string; whole_category_name: string | null };
export type Picked = SourceProduct & { model: SourceModel };

export const modelId = (n: number) => `stmxdemo-${String(n).padStart(2, '0')}`;
export const priceOf = (p: { sale_price: number | null }) => (p.sale_price != null && p.sale_price > 0 ? p.sale_price : 39000);

export function isCandidate(p: Partial<SourceProduct> & { is_active?: boolean }, m: SourceModel | undefined): boolean {
  return !!(p.is_active && p.image_url && p.naver_product_id && !p.naver_product_id.startsWith('stmxdemo-') &&
    m && ['top', 'bottom', 'etc'].includes(m.clothing_kind));
}

export function baseUrl(raw: string): string {
  return raw.replace(/\/+$/, '');
}

export function buildPlan(picked: Picked[], brandId: string, publicBase: string) {
  const base = baseUrl(publicBase);
  const kinds = new Map<string, { brand_id: string; clothing_kind: string; label: string; category_count: number; model_count: number; source: string }>();
  const cats = new Map<string, { brand_id: string; category_id: string; clothing_kind: string; whole_category_name: string; model_count: number }>();
  const models = picked.map((p, i) => {
    const id = modelId(i + 1);
    const m = p.model;
    const whole = m.whole_category_name ?? '';
    const k = kinds.get(m.clothing_kind) ?? { brand_id: brandId, clothing_kind: m.clothing_kind, label: KIND_LABEL[m.clothing_kind], category_count: 0, model_count: 0, source: SOURCE };
    k.model_count++;
    kinds.set(m.clothing_kind, k);
    const c = cats.get(m.category_id) ?? { brand_id: brandId, category_id: m.category_id, clothing_kind: m.clothing_kind, whole_category_name: whole, model_count: 0 };
    c.model_count++;
    cats.set(m.category_id, c);
    return {
      row: {
        id, brand_id: brandId, name: p.name, naver_brand_name: BRAND_NAME, category_id: m.category_id,
        clothing_kind: m.clothing_kind, whole_category_name: m.whole_category_name, catalog_url: `${base}/shop/products/${id}`,
      },
      product: {
        naver_product_id: id, brand_name: BRAND_NAME, name: p.name, image_url: p.image_url, thumbnail: p.thumbnail,
        naver_url: p.naver_url, sale_price: priceOf(p), is_active: true,
      },
      local: { id, brandSlug: BRAND_SLUG, store: BRAND_NAME, name: p.name, imageUrl: p.image_url, price: priceOf(p), kind: m.clothing_kind, sourceProductId: p.id },
    };
  });
  for (const c of cats.values()) kinds.get(c.clothing_kind)!.category_count++;
  return { kinds: [...kinds.values()], categories: [...cats.values()], models };
}
