import type { Catalog } from '../src/lib/rosak-catalog';

const q = (s: string) => `'${s.replace(/'/g, "''")}'`;
const BAG = /토트|숄더|크로스|쇼퍼|보스톤|호보|바게트|슬링|버킷|메신져|백팩|클러치|드로우스트링|스탠드백|TOTE/;
const NOT_BAG = /지갑|케이스|스트랩|PRIVEE|HAT/;

/** 여성가방 또는 지갑/잡화. 앱 카탈로그의 ROSA.K 는 이 두 분류를 쓴다. */
export const categoryOf = (name: string) => (BAG.test(name) && !NOT_BAG.test(name) ? '50000636' : '50000656');
/** 앱은 상품명으로 품번을 찾으므로 이름에 품번이 없으면 붙인다. */
export const appName = (name: string, sku: string) => (name.includes(sku) ? name : `${name} (${sku})`);

/** 앱 제휴 링크의 목적지. 리다이렉터는 brands.website_url 과 같은 호스트로만 보낸다. */
const MALL = 'https://rosakfashion.cafe24.com';

export function buildAppSql({ products, retired }: Catalog): string {
  const rows = products.map((p) =>
    `  (${[q(p.id), q(p.sku), q(appName(p.name, p.sku)), q(categoryOf(p.name)), p.regularPrice, p.price, q(p.images[0]), p.soldOut, q(p.url)].join(', ')})`);
  return `-- sqls/replace_rosak_with_cafe24_products.sql
-- 모바일 앱의 ROSA.K 상품을 Cafe24 쇼핑몰(rosakfashion)의 상품 ${products.length}개로 바꾼다.
-- stmx-brand 의 scripts/print-app-catalog-sql.ts 가 만든 파일이다. 손으로 고치지 말고 다시 만든다.
--
-- 하는 일
--   brand_catalog_models      상품 ${products.length}개를 넣거나 고친다. 쇼핑몰에서 내려간 ${retired.length}개는 지운다 → 앱 상품 목록에서 빠진다
--   products                  이름 · 가격 · 사진 · 품절을 맞춘다. 내려간 ${retired.length}개는 지우지 않고 품절로 둔다
--                             (이미 게시물이나 제휴 링크에 걸린 상품이 사라지지 않게)
--   catalog_url · brands.website_url · affiliate_links.destination_url
--                             제휴 링크(stmx.ai/go/…)가 쇼핑몰 상세페이지로 바로 가게 한다. 이미 발급된 링크도 함께 바꾼다.
--                             허용 도메인이 하나라서 셋을 같이 바꿔야 한다. 내려간 상품의 링크는 쇼핑몰 첫 화면으로 간다
--   brand_catalog_categories · brand_catalog_kinds · brand_clothing_categories · brands   상품 수
--
-- 상품 키(DEMO-NNN)는 품번이 같으면 그대로다. 그래서 게시물에 건 상품과 제휴 링크가 이어진다.
-- 새 상품의 naver_url 은 로사케이 네이버 브랜드스토어 첫 화면이다. 이 칼럼은 네이버 주소만 받는데 개별 주소를 모른다.
--   앱에서 제휴 링크로 누르면 catalog_url(쇼핑몰 상세페이지)로 간다.
-- thumbnail 은 비운다. 화면이 image_url 보다 먼저 읽어 옛 사진이 남기 때문이다.
--
-- 전체가 한 문장이다. SQL Editor 에 통째로 붙여 실행한다. 여러 번 실행해도 결과가 같다.
-- 결과 한 행: catalog_models=${products.length}, products=${products.length}. 0행이면 ROSA.K 브랜드를 찾지 못한 것이고, 아무것도 바뀌지 않는다.

with src (id, sku, name, category_id, original_price, sale_price, image_url, sold_out, mall_url) as (
  values
${rows.join(',\n')}
),
retired (id) as (
  values ${retired.map((p) => `(${q(p.id)})`).join(', ')}
),
category (id, whole_name) as (
  values ('50000636', '패션잡화>여성가방'), ('50000656', '패션잡화>지갑/잡화')
),
brand as (
  update public.brands
     set website_url = '${MALL}',
         catalog_model_count = (select count(*) from src),
         clothing_model_count = (select count(*) from src),
         catalog_synced_at = now()
   where naver_brand_id = 999999901
  returning id, naver_brand_id, display_name
),
counts as (
  select c.id as category_id, c.whole_name, count(s.id)::int as n
    from category c left join src s on s.category_id = c.id
   group by c.id, c.whole_name
),
categories as (
  insert into public.brand_catalog_categories (brand_id, category_id, clothing_kind, whole_category_name, model_count, synced_at)
  select b.id, c.category_id, 'etc', c.whole_name, c.n, now() from brand b cross join counts c
  on conflict (brand_id, category_id) do update
     set model_count = excluded.model_count, synced_at = now()
  returning category_id
),
kinds as (
  update public.brand_catalog_kinds k
     set model_count = (select count(*) from src), category_count = (select count(*) from category), synced_at = now()
    from brand b
   where k.brand_id = b.id and k.clothing_kind = 'etc'
  returning k.brand_id
),
clothing as (
  update public.brand_clothing_categories k
     set model_count = c.n
    from brand b, counts c
   where k.brand_id = b.id and k.category_id = c.category_id
  returning k.category_id
),
models as (
  insert into public.brand_catalog_models
    (id, brand_id, category_id, clothing_kind, name, naver_brand_id, naver_brand_name, whole_category_name, catalog_url, model_code, synced_at)
  select s.id, b.id, s.category_id, 'etc', s.name, b.naver_brand_id, b.display_name, c.whole_name,
         s.mall_url, s.sku, now()
    from src s cross join brand b join category c on c.id = s.category_id
  on conflict (id) do update
     set category_id = excluded.category_id, name = excluded.name, naver_brand_name = excluded.naver_brand_name,
         whole_category_name = excluded.whole_category_name, catalog_url = excluded.catalog_url,
         model_code = excluded.model_code, synced_at = now()
  returning id
),
removed as (
  delete from public.brand_catalog_models m
   using brand b, retired r
   where m.brand_id = b.id and m.id = r.id
  returning m.id
),
master as (
  insert into public.products
    (naver_product_id, brand_name, name, image_url, thumbnail, original_price, sale_price, naver_url, is_sold_out, is_active)
  select s.id, b.display_name, s.name, s.image_url, null, s.original_price, s.sale_price,
         'https://brand.naver.com/rosak', s.sold_out, true
    from src s cross join brand b
  on conflict (naver_product_id) do update
     set brand_name = excluded.brand_name, name = excluded.name, image_url = excluded.image_url, thumbnail = null,
         original_price = excluded.original_price, sale_price = excluded.sale_price, is_sold_out = excluded.is_sold_out
  returning id
),
ended as (
  update public.products p
     set is_sold_out = true
    from brand b, retired r
   where p.naver_product_id = r.id
  returning p.id
),
links as (
  update public.affiliate_links l
     set destination_url = coalesce(s.mall_url, '${MALL}/')
    from brand b, public.products p
    left join src s on s.id = p.naver_product_id
   where l.product_id = p.id
     and (s.id is not null or p.naver_product_id in (select id from retired))
  returning l.id
)
select b.display_name,
       (select count(*) from models)  as catalog_models,
       (select count(*) from master)  as products,
       (select count(*) from removed) as removed_from_list,
       (select count(*) from ended)   as marked_sold_out,
       (select count(*) from links)   as links_to_cafe24
  from brand b;
`;
}
