import { createClient } from '@supabase/supabase-js';
import { PrismaClient } from '@prisma/client';
import {
  BRAND_NAME, BRAND_SLUG, COUNT, SOURCE, baseUrl, buildPlan, isCandidate,
  type Picked, type SourceModel, type SourceProduct,
} from './seed-lib';

const CHOSEONG = 'ㄱㅅㅅㅈ';

function fail(msg: string): never {
  console.error(msg);
  process.exit(1);
}

async function main() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const publicBase = process.env.PUBLIC_BASE_URL;
  if (!url || !key) fail('SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY 가 필요합니다.');
  if (!publicBase) fail('PUBLIC_BASE_URL 이 필요합니다.');
  if (!publicBase.startsWith('https://'))
    console.warn(`경고: PUBLIC_BASE_URL(${publicBase})이 https 가 아닙니다. stmx.ai/go 리다이렉트 시연에는 공개 https 주소가 필요합니다.`);

  const sb = createClient(url, key, { auth: { persistSession: false } });
  const ok = <T>(r: { data: T | null; error: { message: string } | null }, what: string): T => {
    if (r.error) fail(`${what} 실패: ${r.error.message}`);
    return r.data as T;
  };

  // 1) 원본 20개 고르기
  const picked: Picked[] = [];
  const PAGE = 200;
  for (let from = 0; picked.length < COUNT; from += PAGE) {
    const rows = ok(
      await sb.from('products')
        .select('id,name,image_url,thumbnail,naver_url,sale_price,naver_product_id,is_active')
        .eq('is_active', true).not('image_url', 'is', null).not('naver_product_id', 'is', null)
        .not('naver_product_id', 'like', 'stmxdemo-%')
        .order('created_at', { ascending: true }).order('id', { ascending: true })
        .range(from, from + PAGE - 1),
      '원본 상품 조회',
    ) as (SourceProduct & { is_active: boolean })[];
    if (rows.length === 0) break;
    const models = ok(
      await sb.from('brand_catalog_models').select('id,clothing_kind,category_id,whole_category_name')
        .in('id', rows.map((r) => r.naver_product_id)),
      '원본 모델 조회',
    ) as SourceModel[];
    const byId = new Map(models.map((m) => [m.id, m]));
    for (const r of rows) {
      const m = byId.get(r.naver_product_id);
      if (isCandidate(r, m) && picked.length < COUNT) picked.push({ ...r, model: m! });
    }
    if (rows.length < PAGE) break;
  }
  if (picked.length < COUNT) fail(`원본 후보가 ${picked.length}개뿐입니다(${COUNT}개 필요). 아무것도 쓰지 않고 종료합니다.`);

  // 2) 브랜드 upsert
  const brandRow = {
    slug: BRAND_SLUG, display_name: BRAND_NAME, naver_brand_name: BRAND_NAME, aliases: ['가상 브랜드', 'STMX DEMO'],
    website_url: baseUrl(publicBase), commerce_status: 'active', affiliate_ready: true,
    default_commission_rate_bps: 1500, default_platform_cut_bps: 1800, source: SOURCE,
    catalog_synced_at: new Date().toISOString(),
  };
  const exist = ok(await sb.from('brands').select('id').eq('slug', BRAND_SLUG).maybeSingle(), '브랜드 조회') as { id: string } | null;
  let brandId: string;
  if (exist) {
    ok(await sb.from('brands').update(brandRow).eq('id', exist.id), '브랜드 갱신');
    brandId = exist.id;
  } else {
    brandId = (ok(await sb.from('brands').insert(brandRow).select('id').single(), '브랜드 등록') as { id: string }).id;
  }

  // 3) 카탈로그
  const plan = buildPlan(picked, brandId, publicBase);
  ok(await sb.from('brand_catalog_kinds').upsert(plan.kinds, { onConflict: 'brand_id,clothing_kind' }), 'kinds upsert');
  ok(await sb.from('brand_catalog_categories').upsert(plan.categories, { onConflict: 'brand_id,category_id' }), 'categories upsert');
  ok(await sb.from('brand_catalog_models').upsert(plan.models.map((m) => m.row), { onConflict: 'id' }), 'models upsert');

  // 4) 상품 마스터 (unique 제약 유무와 무관하게 조회 후 갱신/등록)
  for (const m of plan.models) {
    const e = ok(await sb.from('products').select('id').eq('naver_product_id', m.product.naver_product_id).maybeSingle(), '상품 조회') as { id: string } | null;
    if (e) ok(await sb.from('products').update(m.product).eq('id', e.id), '상품 갱신');
    else ok(await sb.from('products').insert(m.product), '상품 등록');
  }

  // 5) 로컬 SQLite
  const prisma = new PrismaClient();
  for (const m of plan.models) {
    await prisma.demoProduct.upsert({ where: { id: m.local.id }, create: m.local, update: m.local });
  }
  await prisma.$disconnect();

  // 6) 업체-브랜드 연결
  const api = process.env.STMX_API_BASE_URL?.replace(/\/+$/, '');
  const apiKey = process.env.STMX_API_KEY;
  if (api && apiKey) {
    try {
      const res = await fetch(`${api}/api/v1/me`, { headers: { Authorization: `Bearer ${apiKey}` }, signal: AbortSignal.timeout(10_000) });
      const me = (await res.json()) as { business_user_id?: string };
      if (!res.ok || !me.business_user_id) throw new Error(`/me 응답에 business_user_id 없음 (HTTP ${res.status})`);
      const r = await sb.from('business_user').update({ brand_id: brandId }).eq('id', me.business_user_id);
      if (r.error) throw new Error(r.error.message);
      console.log(`업체 ${me.business_user_id} 에 브랜드를 연결했습니다.`);
    } catch (e) {
      console.warn(`경고: 업체-브랜드 연결을 건너뜁니다: ${e instanceof Error ? e.message : e}`);
    }
  } else {
    console.warn('경고: STMX_API_BASE_URL/STMX_API_KEY 가 없어 업체-브랜드 연결을 건너뜁니다.');
  }

  console.log(`브랜드 id: ${brandId}`);
  plan.models.forEach((m, i) => console.log(`${String(i + 1).padStart(2, '0')}. ${m.row.id} ${m.row.name}`));
  console.log(`앱 상품 검색 초성 검색어: ${CHOSEONG} (또는 ${BRAND_NAME})`);
}

main().catch((e) => fail(String(e?.stack ?? e)));
