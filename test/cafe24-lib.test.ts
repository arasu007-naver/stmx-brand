import { describe, expect, it } from 'vitest';
import { assignIds, isChanged, parseListIds, parseProduct, toRow } from '../scripts/cafe24-lib';
import { matchCategory } from '../src/lib/shop-category';
import { catalog, type ScrapedProduct } from '../src/lib/rosak-catalog';

const MALL = 'https://mall.test';
const page = (o: { sale?: string; selling?: string } = {}) => `
<meta property="og:title" content="숄더 &amp; 백" />
<meta property="product:price:amount" content="318000" />
<meta property="product:sale_price:amount" content="${o.sale ?? '98580'}" />
<th scope="row"><span class="">Model No.</span></th>
<td><span class="">ABC123</span></td>
<img src="//mall.test/web/product/medium/a.jpg" alt="x" class="img-responsive  ">
<img src="//mall.test/web/product/medium/a.jpg" alt="x" class="img-responsive  ">
<img src="//mall.test/web/product/big/b.jpg" alt="x" class="img-responsive BigImage ">
<section id="prdDetail" class="detail-section"><img ec-data-src="https://cdn.test//product/TOP_900/top.jpg"><img alt="" ec-data-src="http://cdn.test/d.jpg"></section>
var option_stock_data = '{\\"P1\\":{\\"option_value\\":\\"\\\\uc0c9\\",\\"is_display\\":\\"T\\",\\"is_selling\\":\\"${o.selling ?? 'T'}\\"}}';`;
const item = (cafe24No: string, sku: string) => ({ cafe24No, sku }) as ScrapedProduct;

describe('cafe24-lib', () => {
  it('상품 페이지를 읽는다', () => {
    expect(parseProduct(page(), '7', MALL)).toMatchObject({
      cafe24No: '7', sku: 'ABC123', name: '숄더 & 백', price: 98580, regularPrice: 318000, soldOut: false,
      images: ['https://mall.test/web/product/medium/a.jpg', 'https://mall.test/web/product/big/b.jpg'],
      detailImages: ['https://cdn.test/d.jpg'], options: [{ value: '색', soldOut: false }],
    });
  });
  it('할인이 없으면 정가, 옵션이 모두 안 팔리면 품절', () => {
    expect(parseProduct(page({ sale: '', selling: 'F' }), '7', MALL)).toMatchObject({ price: 318000, soldOut: true });
  });
  it('회원 전용 페이지는 null', () => expect(parseProduct("<script>alert('회원')</script>", '7', MALL)).toBeNull());
  it('목록에서 상품 번호를 중복 없이 뽑는다', () =>
    expect(parseListIds('<li id="anchorBoxId_1"></li><li id="anchorBoxId_2"></li><li id="anchorBoxId_1"></li>')).toEqual(['1', '2']));

  it('id 를 품번으로 이어받고, 다시 돌려도 그대로다', () => {
    const prev = { products: [], retired: [{ id: 'DEMO-001', sku: 'A' }, { id: 'DEMO-002', sku: 'B' }, { id: 'DEMO-003', sku: 'C' }] };
    const scraped = [item('10', 'A'), item('12', 'NEW'), item('11', 'B_1')];
    const next = assignIds(scraped, prev);
    expect(next.products.map((p) => [p.id, p.sku])).toEqual([['DEMO-004', 'NEW'], ['DEMO-002', 'B_1'], ['DEMO-001', 'A']]);
    expect(next.retired).toEqual([{ id: 'DEMO-003', sku: 'C' }]);
    expect(assignIds(scraped, next)).toEqual(next);
  });
});

describe('rosak-products.json', () => {
  it('id·품번이 겹치지 않고 값이 온전하다', () => {
    const ids = [...catalog.products, ...catalog.retired].map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const p of catalog.products) {
      expect(p.price, p.id).toBeGreaterThan(0);
      expect(p.regularPrice, p.id).toBeGreaterThanOrEqual(p.price);
      expect(p.images.length, p.id).toBeGreaterThan(0);
      expect([...p.images, ...p.detailImages].every((u) => u.startsWith('https://')), p.id).toBe(true);
    }
  });
  it('모든 상품이 전체 외의 분류에 하나 이상 든다', () => {
    const cats = ['tote', 'shoulder', 'cross', 'slg', 'golf', 'etc'] as const;
    expect(catalog.products.filter((p) => !cats.some((c) => matchCategory(p.name, c)))).toEqual([]);
  });
});

it('순번만 밀린 상품은 갱신된 것으로 보지 않는다', () => {
  const { id: _, ...data } = toRow(catalog.products[0], 1);
  expect(isChanged(undefined, data)).toBe(true);
  expect(isChanged({ ...data, no: 9 }, data)).toBe(false);
  expect(isChanged({ ...data, price: 1 }, data)).toBe(true);
});
