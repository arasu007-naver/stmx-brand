import { test, expect } from '@playwright/test';
import { E2E } from '../playwright.config';
import { PrismaClient } from '@prisma/client';

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const db = new PrismaClient({ datasources: { db: { url: 'file:./e2e.db' } } });
const noAuth = { httpCredentials: undefined };

test.beforeAll(async () => {
  await db.demoOrder.deleteMany();
  await db.demoProduct.deleteMany();
  for (let i = 1; i <= 20; i++)
    await db.demoProduct.create({ data: { id: `stmxdemo-${String(i).padStart(2, '0')}`, name: `상품 ${i}`, imageUrl: `https://img.test/${i}.jpg`, price: 10000 + i, kind: 'top' } });
});
test.afterAll(() => db.$disconnect());

test.describe('가상상점', () => {
  test.use(noAuth);

  test('인증 없이 공개, 그 밖은 401, 없는 상품 404', async ({ page }) => {
    expect((await fetch(`${E2E.app}/`)).status).toBe(200);
    expect((await fetch(`${E2E.app}/shop`)).status).toBe(200);
    expect((await fetch(`${E2E.app}/shop/products/stmxdemo-01`)).status).toBe(200);
    expect((await fetch(`${E2E.app}/shop/products/nope`)).status).toBe(404);
    expect((await fetch(`${E2E.app}/settings`)).status).toBe(401);
    expect((await fetch(`${E2E.app}/upload`)).status).toBe(401);

    await page.goto('/');
    await expect(page.getByTestId('demo-home-hero')).toBeVisible();
    await expect(page.getByTestId('home-product-card')).toHaveCount(20);
  });

  test('목록 20개, 쿠키 덮어쓰기, 구매 → 귀속, 키 비노출', async ({ page, context, request }) => {
    await page.goto('/shop');
    await expect(page.getByTestId('shop-item')).toHaveCount(20);
    const bad = await request.get(`${E2E.app}/shop?stmx_click_id=not-a-uuid`);
    expect(bad.headers()['set-cookie']).toBeUndefined();
    const r = await request.get(`${E2E.app}/shop/products/stmxdemo-01?stmx_click_id=${A}`);
    expect(r.headers()['set-cookie']).toMatch(/stmx_click_id=11111111.*Max-Age=604800.*HttpOnly/i);

    await page.goto(`/shop/products/stmxdemo-01?stmx_click_id=${A}`);
    await page.goto(`/shop/products/stmxdemo-01?stmx_click_id=${B}`);
    expect((await context.cookies()).find((c) => c.name === 'stmx_click_id')?.value).toBe(B);
    await page.locator('input[name=quantity]').fill('2');
    expect(await page.content()).not.toContain(E2E.key);
    await page.getByTestId('buy').click();
    await page.waitForURL(/\/shop\/orders\/DEMO-/);
    await expect(page.getByTestId('order-result')).toContainText('귀속됨');
    await expect(page.getByTestId('stmx-order-id')).not.toBeEmpty();
    await expect(page.getByText('20,002원')).toBeVisible();
    expect(await page.content()).not.toContain(E2E.key);
  });

  test('쿠키 없이 구매하면 no_click_id', async ({ page }) => {
    await page.goto('/shop/products/stmxdemo-02');
    await page.getByTestId('buy').click();
    await page.waitForURL(/\/shop\/orders\/DEMO-/);
    await expect(page.getByTestId('order-result')).toContainText('no_click_id');
  });
});
