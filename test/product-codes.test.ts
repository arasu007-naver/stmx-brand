import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import os from 'node:os';
import { PNG } from 'pngjs';
import jsQR from 'jsqr';
import { PrismaClient } from '@prisma/client';
import { barcodePayloadOf, makeBarcodePng, makeQrPng, qrPayloadOf } from '../scripts/product-codes-lib';

const SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const bytes = (u: string) => Buffer.from(u.slice('data:image/png;base64,'.length), 'base64');

describe('product-codes-lib', () => {
  it('payloads', () => {
    expect(qrPayloadOf('stmxdemo-01', 'http://localhost:8930/')).toBe('http://localhost:8930/shop/products/stmxdemo-01');
    expect(qrPayloadOf('a b', 'http://x')).toBe('http://x/shop/products/a%20b');
    expect(barcodePayloadOf('stmxdemo-01')).toBe('stmxdemo-01');
  });
  it('png data urls', async () => {
    for (const u of [await makeQrPng('hello'), await makeBarcodePng('stmxdemo-01')]) {
      expect(u.startsWith('data:image/png;base64,')).toBe(true);
      expect(bytes(u).subarray(0, 8).equals(SIG)).toBe(true);
    }
  });
  it('qr decodes to payload', async () => {
    const p = 'http://localhost:8930/shop/products/stmxdemo-01';
    const png = PNG.sync.read(bytes(await makeQrPng(p)));
    const r = jsQR(new Uint8ClampedArray(png.data), png.width, png.height);
    expect(r?.data).toBe(p);
  });
});

const TSX = path.join(process.cwd(), 'node_modules/.bin/tsx');
const SCRIPT = path.join(process.cwd(), 'scripts/generate-product-codes.ts');
const DBURL = 'file:' + path.join(process.cwd(), 'prisma/test.db');
const db = new PrismaClient({ datasources: { db: { url: 'file:./test.db' } } });
afterAll(() => db.$disconnect());

function run(env: Record<string, string>, ...args: string[]) {
  const r = spawnSync(TSX, [SCRIPT, ...args], {
    cwd: os.tmpdir(), env: { PATH: process.env.PATH ?? '', DATABASE_URL: DBURL, ...env }, encoding: 'utf8',
  });
  return { code: r.status, text: r.stdout + r.stderr, stdout: r.stdout };
}
const ids = Array.from({ length: 10 }, (_, i) => `stmxdemo-${String(i + 1).padStart(2, '0')}`);
const B = { PUBLIC_BASE_URL: 'http://localhost:8930' };

async function reset(seed = true) {
  await db.productCode.deleteMany();
  await db.demoOrder.deleteMany();
  await db.demoProduct.deleteMany();
  if (seed) await db.demoProduct.createMany({ data: ids.map((id) => ({ id, name: id, imageUrl: 'x', price: 1000, kind: 'top' })) });
}

describe('codes:generate', () => {
  beforeEach(() => reset());

  it('creates 10 rows, idempotent, updates payload on base change', async () => {
    const r = run(B);
    expect(r.code).toBe(0);
    expect(r.stdout).toContain('stmxdemo-01 http://localhost:8930/shop/products/stmxdemo-01 code128:stmxdemo-01');
    expect(r.stdout).toContain('생성 10개 / 실패 0개');
    let rows = await db.productCode.findMany();
    expect(rows).toHaveLength(10);
    for (const x of rows) {
      expect(x.qrPayload).toBe(`http://localhost:8930/shop/products/${x.productId}`);
      expect(x.barcodePayload).toBe(x.productId);
      expect(x.barcodeFormat).toBe('code128');
    }
    expect(run(B).code).toBe(0);
    expect(await db.productCode.count()).toBe(10);
    expect(run({ PUBLIC_BASE_URL: 'https://brand.example.com' }).code).toBe(0);
    rows = await db.productCode.findMany();
    for (const x of rows) expect(x.qrPayload).toBe(`https://brand.example.com/shop/products/${x.productId}`);
  });

  it('--id updates only that product', async () => {
    run(B);
    const before = new Map((await db.productCode.findMany()).map((x) => [x.productId, x.generatedAt.getTime()]));
    await new Promise((r) => setTimeout(r, 20));
    expect(run(B, '--id', 'stmxdemo-01').code).toBe(0);
    for (const x of await db.productCode.findMany()) {
      if (x.productId === 'stmxdemo-01') expect(x.generatedAt.getTime()).toBeGreaterThan(before.get(x.productId)!);
      else expect(x.generatedAt.getTime()).toBe(before.get(x.productId));
    }
  });

  it('exits 1 for unknown id, empty products, missing PUBLIC_BASE_URL', async () => {
    expect(run(B, '--id', '없는id').code).toBe(1);
    expect(run({}).code).toBe(1);
    expect(await db.productCode.count()).toBe(0);
    await reset(false);
    const r = run(B);
    expect(r.code).toBe(1);
    expect(r.text).toContain('등록된 상품이 없습니다');
    expect(await db.productCode.count()).toBe(0);
  });
});
