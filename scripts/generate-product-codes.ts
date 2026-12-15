// 사용: npm run codes:generate [-- --id <productId>]
// 로컬 SQLite의 DemoProduct 전체(또는 하나)에 QR·Code128 PNG를 만들어 ProductCode에 upsert한다.
import fs from 'node:fs';
import { PrismaClient } from '@prisma/client';
import { barcodePayloadOf, makeBarcodePng, makeQrPng, qrPayloadOf } from './product-codes-lib';

for (const f of ['.env', '.env.local']) if (fs.existsSync(f)) process.loadEnvFile(f);

function fail(msg: string): never {
  console.error(msg);
  process.exit(1);
}

async function main() {
  const publicBase = process.env.PUBLIC_BASE_URL;
  if (!publicBase) fail('PUBLIC_BASE_URL 이 필요합니다.');

  const args = process.argv.slice(2);
  const i = args.indexOf('--id');
  const onlyId = i >= 0 ? args[i + 1] : undefined;
  if (i >= 0 && !onlyId) fail('--id 에 상품 id 가 필요합니다.');

  const db = new PrismaClient();
  try {
    const products = await db.demoProduct.findMany({
      where: onlyId ? { id: onlyId } : undefined,
      orderBy: { id: 'asc' },
      select: { id: true },
    });
    if (onlyId && products.length === 0) fail(`상품 ${onlyId} 을(를) 찾을 수 없습니다.`);
    if (products.length === 0) fail('등록된 상품이 없습니다. 먼저 npm run demo:seed:local 을 실행하세요.');

    let ok = 0;
    let failed = 0;
    for (const { id } of products) {
      try {
        const qrPayload = qrPayloadOf(id, publicBase);
        const barcodePayload = barcodePayloadOf(id);
        const data = {
          qrPayload, qrPng: await makeQrPng(qrPayload),
          barcodeFormat: 'code128', barcodePayload, barcodePng: await makeBarcodePng(barcodePayload),
          generatedAt: new Date(),
        };
        await db.productCode.upsert({ where: { productId: id }, create: { productId: id, ...data }, update: data });
        console.log(`${id} ${qrPayload} code128:${barcodePayload}`);
        ok++;
      } catch (e) {
        console.error(`${id} 생성 실패: ${e instanceof Error ? e.message : String(e)}`);
        failed++;
      }
    }
    console.log(`생성 ${ok}개 / 실패 ${failed}개`);
    process.exitCode = failed > 0 ? 1 : 0;
  } finally {
    await db.$disconnect();
  }
}

main().catch((e) => fail(String(e)));
