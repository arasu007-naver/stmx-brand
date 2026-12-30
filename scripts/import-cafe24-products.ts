// 사용: npm run demo:import-cafe24 [-- --dry-run]
// src/data/rosak-products.json 의 상품을 로컬 SQLite(DemoProduct)에 반영한다. 여러 번 실행해도 결과가 같다.
// retired 상품은 지우거나 고치지 않는다 — 화면이 목록에서 뺀다(src/lib/rosak-catalog.ts).
import fs from 'node:fs';
import { PrismaClient } from '@prisma/client';
import { catalog } from '../src/lib/rosak-catalog';
import { isChanged, toRow } from './cafe24-lib';

for (const f of ['.env', '.env.local']) if (fs.existsSync(f)) process.loadEnvFile(f);

async function main() {
  const dryRun = process.argv.includes('--dry-run');
  const db = new PrismaClient();
  try {
    const existing = new Map((await db.demoProduct.findMany()).map((p) => [p.id, p]));
    const now = new Date();
    // 팔고 있는 상품을 앞에 둔다. 그 안에서는 파일 순서(최근 등록순)를 지킨다.
    const rows = [...catalog.products].sort((a, b) => Number(a.soldOut) - Number(b.soldOut)).map((p, i) => toRow(p, i + 1));
    if (!dryRun) {
      await db.$transaction(rows.map(({ id, ...data }) => {
        // 내용이 바뀐 상품만 갱신일을 새로 적는다. 순번(no)은 다른 상품이 늘어도 밀리므로 보지 않는다.
        const updatedAt = isChanged(existing.get(id), data) ? now : existing.get(id)!.updatedAt;
        return db.demoProduct.upsert({ where: { id }, create: { id, ...data, updatedAt }, update: { ...data, updatedAt } });
      }));
    }
    const added = rows.filter((r) => !existing.has(r.id)).length;
    console.log(`${dryRun ? '[dry-run] ' : ''}바꾼 상품 ${rows.length - added}개, 새 상품 ${added}개, 목록에서 내린 상품 ${catalog.retired.length}개`);
  } finally {
    await db.$disconnect();
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
