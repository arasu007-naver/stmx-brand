// Cafe24 공개 상품 페이지 해석과 상품 id 배정 (네트워크·DB 없음)
import { ROSAK_SLUG, type Catalog, type CatalogProduct, type ProductOption, type ScrapedProduct } from '../src/lib/rosak-catalog';

// 모든 상품에 똑같이 붙는 배너·공지 사진. 상품 설명이 아니라 뺀다.
const COMMON_IMAGE = /\/(top|1pixel|ROSAK_notice|rosakinfo)\.jpg$/i;

const decode = (s: string) => s
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
  .replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').trim();

const absolute = (src: string, mall: string) => new URL(decode(src), mall).href.replace(/^http:/, 'https:');

export function parseListIds(html: string): string[] {
  return [...new Set([...html.matchAll(/id="anchorBoxId_(\d+)"/g)].map((m) => m[1]))];
}

function parseOptions(html: string): ProductOption[] {
  const raw = html.match(/option_stock_data = '(.*?)';/)?.[1];
  if (!raw) return [];
  // JS 문자열 안의 JSON 이다. 한 겹(\" 와 \\)을 벗긴다.
  const data = JSON.parse(raw.replace(/\\(.)/g, '$1')) as Record<string, { option_value?: string; is_display?: string; is_selling?: string }>;
  return Object.values(data)
    .filter((o) => o.option_value && o.is_display !== 'F')
    .map((o) => ({ value: String(o.option_value), soldOut: o.is_selling === 'F' }));
}

export function parseProduct(html: string, no: string, mall: string): ScrapedProduct | null {
  const meta = (p: string) => decode(html.match(new RegExp(`<meta property="${p}" content="([^"]*)"`))?.[1] ?? '');
  const field = (label: string) =>
    decode((html.match(new RegExp(`<th scope="row">(?:<span[^>]*>)?${label}(?:</span>)?</th>\\s*<td>([\\s\\S]*?)</td>`))?.[1] ?? '').replace(/<[^>]+>/g, ''));
  const name = meta('og:title');
  const sku = field('Model No\\.');
  const regularPrice = Number(meta('product:price:amount'));
  if (!name || !sku || !(regularPrice > 0)) return null;
  const sale = Number(meta('product:sale_price:amount'));

  const images = [...new Set([...html.matchAll(/<img src="([^"]+)"[^>]*class="img-responsive/g)].map((m) => absolute(m[1], mall)))]
    .filter((u) => u.includes('/web/product/'));
  const detail = html.match(/<section id="prdDetail"[\s\S]*?<\/section>/)?.[0] ?? '';
  const detailImages = [...new Set([...detail.matchAll(/<img[^>]*?\s(?:ec-data-src|src)="([^"]+)"/g)].map((m) => absolute(m[1], mall)))]
    .filter((u) => !COMMON_IMAGE.test(u));
  const options = parseOptions(html);

  return {
    cafe24No: no, sku, name,
    price: sale > 0 && sale < regularPrice ? sale : regularPrice,
    regularPrice,
    soldOut: /is_soldout_icon = 'T'/.test(html) || (options.length > 0 && options.every((o) => o.soldOut)),
    url: `${mall}/product/detail.html?product_no=${no}`,
    images, detailImages, options, origin: field('원산지') || null,
  };
}

/** 쇼핑몰이 다시 등록한 상품은 품번 뒤에 `_1` 이 붙는다. 같은 상품이다. */
const baseSku = (sku: string) => sku.replace(/_\d+$/, '');
const numberOf = (id: string) => Number(id.replace(/\D/g, ''));

/** 품번이 같으면 이전 id 를 이어받고, 처음 보는 상품에는 다음 번호를 준다. */
export function assignIds(scraped: ScrapedProduct[], prev: Catalog): Catalog {
  const known = [...prev.products, ...prev.retired].map(({ id, sku }) => ({ id, sku }));
  const idOf = new Map(known.map((p) => [p.sku, p.id]));
  let last = Math.max(0, ...known.map((p) => numberOf(p.id)));
  const live = new Set(scraped.map((p) => p.sku));
  const inherit = (sku: string) => idOf.get(sku) ?? (live.has(baseSku(sku)) ? undefined : idOf.get(baseSku(sku)));
  const products: CatalogProduct[] = [];
  const used = new Set<string>();
  // 쇼핑몰 번호가 클수록 최근 상품이다.
  for (const p of [...scraped].sort((a, b) => Number(b.cafe24No) - Number(a.cafe24No))) {
    if (used.has(p.sku)) continue;
    used.add(p.sku);
    products.push({ id: inherit(p.sku) ?? `DEMO-${String(++last).padStart(3, '0')}`, ...p });
  }
  const ids = new Set(products.map((p) => p.id));
  return { products, retired: known.filter((p) => !ids.has(p.id)) };
}

/** DemoProduct 한 행. `no` 는 상점의 기본 진열 순서다. */
export function toRow(p: CatalogProduct, no: number) {
  return {
    id: p.id, brandSlug: ROSAK_SLUG, no, productNo: p.cafe24No, sku: p.sku, name: p.name, imageUrl: p.images[0] ?? '',
    price: p.price, regularPrice: p.regularPrice, instantDiscountPrice: null, finalPrice: p.price,
    originalUrl: p.url, store: 'ROSA.K', kind: 'etc', sourceProductId: p.cafe24No,
  };
}

/** 이미 있는 행과 비교해 순번(no) 말고 바뀐 값이 있는지 본다. 새 상품이면 참. */
export function isChanged(old: Record<string, unknown> | undefined, data: Omit<ReturnType<typeof toRow>, 'id'>): boolean {
  return !old || Object.entries(data).some(([k, v]) => k !== 'no' && old[k] !== v);
}
