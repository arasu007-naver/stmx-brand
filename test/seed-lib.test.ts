import { describe, it, expect } from 'vitest';
import { buildPlan, isCandidate, priceOf, modelId, type Picked } from '../scripts/seed-lib';

const mk = (i: number, kind: string, cat: string, price: number | null): Picked => ({
  id: `p${i}`, name: `상품${i}`, image_url: `https://i/${i}.jpg`, thumbnail: `https://t/${i}.jpg`, naver_url: `https://n/${i}`,
  sale_price: price, naver_product_id: `m${i}`,
  model: { id: `m${i}`, clothing_kind: kind, category_id: cat, whole_category_name: `패션>${cat}` },
});

describe('seed-lib', () => {
  it('후보 조건', () => {
    const m = { id: 'm', clothing_kind: 'top', category_id: 'c', whole_category_name: 'x' };
    const p = { is_active: true, image_url: 'u', naver_product_id: 'm' };
    expect(isCandidate(p, m)).toBe(true);
    expect(isCandidate({ ...p, naver_product_id: 'stmxdemo-01' }, m)).toBe(false);
    expect(isCandidate({ ...p, image_url: undefined }, m)).toBe(false);
    expect(isCandidate({ ...p, is_active: false }, m)).toBe(false);
    expect(isCandidate(p, undefined)).toBe(false);
    expect(isCandidate(p, { ...m, clothing_kind: 'shoes' })).toBe(false);
  });
  it('가격 대체값과 id', () => {
    expect(priceOf({ sale_price: 0 })).toBe(39000);
    expect(priceOf({ sale_price: null })).toBe(39000);
    expect(priceOf({ sale_price: 12000 })).toBe(12000);
    expect(modelId(3)).toBe('stmxdemo-03');
  });
  it('계획: catalog_url, 개수, 원본 값 복사', () => {
    const picked = [mk(1, 'top', 'c1', 5000), mk(2, 'top', 'c1', 0), mk(3, 'bottom', 'c2', 7000)];
    const plan = buildPlan(picked, 'B', 'https://x.test/');
    expect(plan.models[0].row.catalog_url).toBe('https://x.test/shop/products/stmxdemo-01');
    expect(plan.models[2].row).toMatchObject({ id: 'stmxdemo-03', naver_brand_name: '가상상점', name: '상품3' });
    expect(plan.models[1].product).toMatchObject({ naver_product_id: 'stmxdemo-02', sale_price: 39000, image_url: 'https://i/2.jpg', naver_url: 'https://n/2' });
    expect(plan.models[0].local.sourceProductId).toBe('p1');
    const top = plan.kinds.find((k) => k.clothing_kind === 'top')!;
    expect(top).toMatchObject({ label: '상의', category_count: 1, model_count: 2 });
    expect(plan.kinds.find((k) => k.clothing_kind === 'bottom')!.label).toBe('하의');
    expect(plan.categories).toHaveLength(2);
  });
});
