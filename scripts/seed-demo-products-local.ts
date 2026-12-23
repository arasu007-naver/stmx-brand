import { readFileSync } from 'node:fs';
import { PrismaClient } from '@prisma/client';

type RawProduct = {
  no: number;
  date: string;
  store: string;
  accountId: string;
  productNo: string;
  name: string;
  regularPrice: number;
  instantDiscountPrice: number;
  finalPrice: number;
  landingType: string;
  originalUrl: string;
};

const DEFAULT_SOURCE_PATH =
  '/Users/jaesung/.gemini/antigravity/brain/25d18fe6-5e3a-4c28-a270-be6ebd21673c/scratch/demo_products.json';

function extractSku(name: string, fallback: string): string {
  const m = name.match(/\(([A-Z0-9_-]+)\)\s*$/);
  return m ? m[1] : fallback;
}

function categoryBadge(name: string): { label: string; bg: string; fg: string } {
  if (name.includes('지갑') || name.includes('여권') || name.includes('러기지택') || name.includes('케이스')) {
    return { label: 'SLG / ACC', bg: '#f3ede7', fg: '#5c4033' };
  }
  if (name.includes('토트') || name.includes('쇼퍼') || name.includes('보스톤')) {
    return { label: 'TOTE / SHOPPER', bg: '#eef1f6', fg: '#2b3a55' };
  }
  if (name.includes('숄더') || name.includes('호보') || name.includes('바게트')) {
    return { label: 'SHOULDER', bg: '#f5eef2', fg: '#5a2d43' };
  }
  if (name.includes('크로스') || name.includes('슬링') || name.includes('버킷') || name.includes('메신져') || name.includes('백팩')) {
    return { label: 'CROSS / BAG', bg: '#edf4f0', fg: '#254a3a' };
  }
  return { label: 'ROSA.K', bg: '#f2f2f2', fg: '#333333' };
}

function makePlaceholderSvg(id: string, sku: string, name: string): string {
  const { label, bg, fg } = categoryBadge(name);
  const shortTitle = name.replace(/^\[로사케이\]\s*/, '').replace(/\s*\([^)]+\)\s*$/, '').slice(0, 22);
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 400 400">
  <rect width="400" height="400" fill="${bg}"/>
  <rect x="24" y="24" width="352" height="352" rx="12" fill="none" stroke="${fg}" stroke-opacity="0.18" stroke-width="1.5"/>
  <text x="200" y="135" text-anchor="middle" font-family="system-ui, -apple-system, sans-serif" font-size="13" letter-spacing="3" fill="${fg}" fill-opacity="0.7">${esc(label)}</text>
  <text x="200" y="195" text-anchor="middle" font-family="Georgia, serif" font-size="34" font-weight="600" letter-spacing="4" fill="${fg}">ROSA.K</text>
  <text x="200" y="232" text-anchor="middle" font-family="system-ui, -apple-system, sans-serif" font-size="15" fill="${fg}" fill-opacity="0.9">${esc(shortTitle)}</text>
  <text x="200" y="272" text-anchor="middle" font-family="ui-monospace, monospace" font-size="12" fill="${fg}" fill-opacity="0.55">${esc(id)} · ${esc(sku)}</text>
</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

async function main() {
  const sourcePath = process.argv[2] || DEFAULT_SOURCE_PATH;
  const raw = JSON.parse(readFileSync(sourcePath, 'utf8')) as RawProduct[];
  if (!Array.isArray(raw) || raw.length === 0) {
    throw new Error(`No products found in ${sourcePath}`);
  }

  const prisma = new PrismaClient();
  try {
    // Clean up legacy stmxdemo-* placeholder products that have no orders
    const legacyWithOrders = await prisma.demoOrder.findMany({
      where: { productId: { startsWith: 'stmxdemo-' } },
      select: { productId: true },
    });
    const keepIds = new Set(legacyWithOrders.map((o) => o.productId));
    await prisma.demoProduct.deleteMany({
      where: {
        id: {
          startsWith: 'stmxdemo-',
          notIn: [...keepIds],
        },
      },
    });

    for (const item of raw) {
      const id = `DEMO-${String(item.no).padStart(3, '0')}`;
      const sku = extractSku(item.name, String(item.productNo));
      const data = {
        no: item.no,
        productNo: String(item.productNo),
        sku,
        name: item.name,
        imageUrl: makePlaceholderSvg(id, sku, item.name),
        price: item.finalPrice,
        regularPrice: item.regularPrice,
        instantDiscountPrice: item.instantDiscountPrice,
        finalPrice: item.finalPrice,
        originalUrl: item.originalUrl,
        store: item.store,
        kind: 'etc',
        sourceProductId: String(item.productNo),
      };
      await prisma.demoProduct.upsert({
        where: { id },
        create: { id, ...data },
        update: data,
      });
    }

    const total = await prisma.demoProduct.count({ where: { id: { startsWith: 'DEMO-' } } });
    console.log(`Seeded ${raw.length} products into local SQLite. Total DEMO-* products: ${total}`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
