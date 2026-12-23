// 사용: npm run demo:update-images [-- --dry-run]
// 로컬 SQLite 의 DemoProduct.imageUrl(임시 SVG)을 로사케이 공식몰 상품 사진으로 바꾼다.
// 사진 목록은 rosak-product-images.json — stmx-web/sqls/update_rosak_product_images.sql 과 같은 링크다.
// demo:seed-local 을 다시 돌리면 임시 SVG 로 되돌아가므로, 그 뒤에는 이 스크립트도 다시 실행한다.
import fs from 'node:fs';
import { PrismaClient } from '@prisma/client';
import images from './rosak-product-images.json';

for (const f of ['.env', '.env.local']) if (fs.existsSync(f)) process.loadEnvFile(f);

async function main() {
  const dryRun = process.argv.includes('--dry-run');
  const db = new PrismaClient();
  try {
    const products = await db.demoProduct.findMany({
      where: { sku: { not: null } },
      orderBy: { no: 'asc' },
      select: { id: true, sku: true, name: true, imageUrl: true },
    });
    const urlOf = new Map(images.map((i) => [i.sku, i.imageUrl]));
    const matched = products.filter((p) => urlOf.has(p.sku!));
    const changed = matched.filter((p) => p.imageUrl !== urlOf.get(p.sku!));

    if (!dryRun) {
      // 한 트랜잭션 — 중간에 실패하면 전부 되돌린다.
      await db.$transaction(
        changed.map((p) =>
          db.demoProduct.update({ where: { id: p.id }, data: { imageUrl: urlOf.get(p.sku!)! } }),
        ),
      );
    }

    console.log(`${dryRun ? '[dry-run] 바꿀 상품' : '바꾼 상품'} ${changed.length}개, 이미 같은 상품 ${matched.length - changed.length}개`);

    const skus = new Set(products.map((p) => p.sku));
    const notInDb = images.filter((i) => !skus.has(i.sku));
    if (notInDb.length) console.warn(`DB 에 없는 품번 ${notInDb.length}개: ${notInDb.map((i) => i.sku).join(', ')}`);

    const placeholders = products.filter((p) => !urlOf.has(p.sku!) && p.imageUrl.startsWith('data:'));
    if (placeholders.length) {
      console.log(`사진을 찾지 못해 임시 그림으로 남는 상품 ${placeholders.length}개:`);
      for (const p of placeholders) console.log(`  ${p.id}  ${p.name}`);
    }
  } finally {
    await db.$disconnect();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
