// 사용: npm run demo:fetch-cafe24
// Cafe24 쇼핑몰(rosakfashion)의 공개 상품 페이지를 읽어 src/data/rosak-products.json 을 다시 만든다.
// - 로그인 없이 보이는 상품만 담는다. 회원 전용 상품은 건너뛴다.
// - 상품 id(DEMO-NNN)는 품번으로 이어받는다. 크리에이터 링크와 주문이 이 id 에 걸려 있어 바꾸면 안 된다.
// - 쇼핑몰에서 사라진 상품은 지우지 않고 retired 로 옮긴다(목록에서만 빠진다).
// DB 반영은 demo:import-cafe24 가 한다.
import fs from 'node:fs';
import path from 'node:path';
import type { Catalog, ScrapedProduct } from '../src/lib/rosak-catalog';
import { assignIds, parseListIds, parseProduct } from './cafe24-lib';

const MALL = 'https://rosakfashion.cafe24.com';
const OUT = path.resolve('src/data/rosak-products.json');
const CONCURRENCY = 4;
const MAX_PAGES = 50;

async function get(url: string): Promise<string> {
  for (let attempt = 1; ; attempt++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(20000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return await r.text();
    } catch (e) {
      if (attempt >= 3) throw new Error(`${url}: ${e instanceof Error ? e.message : String(e)}`);
      await new Promise((ok) => setTimeout(ok, 500 * attempt));
    }
  }
}

async function pool<T>(items: T[], fn: (item: T) => Promise<void>) {
  const queue = [...items];
  await Promise.all(Array.from({ length: CONCURRENCY }, async () => {
    for (let item = queue.shift(); item !== undefined; item = queue.shift()) await fn(item);
  }));
}

async function main() {
  const home = await get(`${MALL}/`);
  const categories = [...new Set([...home.matchAll(/href="(\/category\/[^"?#]+\/\d+\/)/g)].map((m) => m[1]))];
  if (categories.length === 0) throw new Error('카테고리를 찾지 못했습니다. 쇼핑몰 화면이 바뀌었는지 확인하세요.');

  const numbers = new Set<string>();
  await pool(categories, async (category) => {
    const seen = new Set<string>();
    for (let page = 1; page <= MAX_PAGES; page++) {
      const fresh = parseListIds(await get(`${MALL}${category}?page=${page}`)).filter((id) => !seen.has(id));
      if (fresh.length === 0) break;
      for (const id of fresh) { seen.add(id); numbers.add(id); }
    }
  });

  const scraped: ScrapedProduct[] = [];
  const skipped: string[] = [];
  await pool([...numbers], async (no) => {
    const p = parseProduct(await get(`${MALL}/product/detail.html?product_no=${no}`), no, MALL);
    if (p) scraped.push(p);
    else skipped.push(no);
  });
  if (scraped.length === 0) throw new Error('상품을 하나도 읽지 못했습니다. 기존 파일을 그대로 둡니다.');

  const prev = JSON.parse(fs.readFileSync(OUT, 'utf8')) as Catalog;
  const next = assignIds(scraped, prev);
  fs.writeFileSync(OUT, `${JSON.stringify({ mall: MALL, fetchedAt: new Date().toISOString(), ...next }, null, 1)}\n`);
  console.log(`상품 ${next.products.length}개(품절 ${next.products.filter((p) => p.soldOut).length}개), 목록에서 내린 상품 ${next.retired.length}개`);
  if (skipped.length) console.log(`공개되지 않아 건너뛴 상품 ${skipped.length}개: ${skipped.join(', ')}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
