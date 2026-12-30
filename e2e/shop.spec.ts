import { test, expect, type Page } from '@playwright/test';
import { E2E } from '../playwright.config';
import { PrismaClient } from '@prisma/client';

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const db = new PrismaClient({ datasources: { db: { url: 'file:./e2e.db' } } });
const noAuth = { httpCredentials: undefined };

async function login(page: Page, email: string, password = 'pass-1234') {
  await page.goto('/login');
  await page.getByRole('button', { name: '로그인', exact: true }).click();
  await page.getByLabel('이메일').fill(email);
  await page.getByLabel('비밀번호').fill(password);
  await page.getByRole('button', { name: '확인', exact: true }).click();
}

test.beforeAll(async () => {
  await db.demoOrder.deleteMany();
  await db.demoProduct.deleteMany();
  for (let i = 1; i <= 20; i++)
    await db.demoProduct.create({ data: { id: `stmxdemo-${String(i).padStart(2, '0')}`, name: `상품 ${i}`, imageUrl: `https://img.test/${i}.jpg`, price: 10000 + i, kind: 'top' } });
  await db.demoProduct.create({ data: { id: 'other-01', brandSlug: 'other', store: '다른 브랜드', name: '다른 상품', imageUrl: 'https://img.test/o.jpg', price: 5000, kind: 'top' } });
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

    for (const p of ['/', '/shop', '/shop/logs']) {
      await page.goto(p);
      await expect(page).toHaveURL(/\/login$/);
    }
    // 고객이 보는 판매 페이지에는 담당자용 메뉴와 귀속 상태가 없다
    await page.goto('/shop/products/stmxdemo-01');
    await expect(page.getByTestId('product-name')).toBeVisible();
    await expect(page.getByTestId('tracking-status')).toHaveCount(0);
    await expect(page.locator('nav')).toHaveCount(0);
  });

  test('담당자는 자기 브랜드 상품만 보고, 상품을 누르면 판매 페이지로 간다', async ({ page }) => {
    await login(page, 'rosa.k@stmx.ai', 'wrong');
    await expect(page.getByTestId('login-error')).toContainText('올바르지 않습니다');
    await login(page, 'biz@stmx.ai');
    await expect(page.getByTestId('login-error')).toContainText('등록된 계정이 아닙니다');

    await login(page, 'rosa.k@stmx.ai');
    await expect(page).toHaveURL(/\/shop$/);
    await expect(page.getByRole('heading', { name: 'ROSA.K 상품 목록' })).toBeVisible();
    await expect(page.getByTestId('shop-item')).toHaveCount(20);
    await expect(page.getByText('다른 상품')).toHaveCount(0);
    const linked = page.getByRole('link', { name: '상품 1', exact: true }).last();
    await expect(linked).toHaveAttribute('href', 'https://stmx.ai/go/AbCd1234');
    await page.getByRole('link', { name: '상품 3', exact: true }).last().click();
    await expect(page).toHaveURL(/\/shop\/products\/stmxdemo-03$/);
    await expect(page.getByTestId('tracking-status')).toBeVisible();
    await page.goto('/shop/products/other-01');
    await expect(page.getByTestId('tracking-status')).toHaveCount(0);

    await page.goto('/shop');
    await page.getByRole('button', { name: '로그아웃' }).click();
    await expect(page).toHaveURL(/\/login$/);
    await login(page, 'other@brand.test');
    await expect(page.getByTestId('shop-item')).toHaveCount(1);
    await expect(page.getByText('토트 · 쇼퍼')).toHaveCount(0);
  });

  test('첫 화면은 로그인 없이 브랜드별 상품을 최신 갱신순으로 24개씩 보여 준다', async ({ page }) => {
    const id = (i: number) => `page-${String(i).padStart(2, '0')}`;
    for (let i = 1; i <= 30; i++)
      await db.demoProduct.create({ data: { id: id(i), name: `쪽 상품 ${i}`, imageUrl: 'https://img.test/p.jpg', price: 1000, kind: 'top', updatedAt: new Date(Date.UTC(2030, 0, i)) } });
    await db.demoProduct.updateMany({ where: { id: 'stmxdemo-07' }, data: { updatedAt: null } });

    await page.goto('/login');
    const items = page.getByTestId('shop-item');
    const chips = page.getByRole('navigation', { name: '브랜드' }).getByRole('link');
    await expect(chips).toHaveText(['ROSA.K', '다른 브랜드']);
    await expect(chips.first()).toHaveAttribute('aria-current', 'true');
    await expect(page.getByTestId('total')).toHaveText('총 50개 상품');
    await expect(items).toHaveCount(24);
    await expect(items.first()).toContainText('쪽 상품 30');
    await expect(page.locator('body')).not.toContainText('stmx.ai');

    await page.getByRole('link', { name: '마지막으로' }).click();
    await expect(page).toHaveURL(/page=3$/);
    await expect(items).toHaveCount(2);
    await expect(items.last()).toContainText('stmxdemo-07');
    await page.getByRole('link', { name: '처음으로' }).click();
    await expect(items.first()).toContainText('쪽 상품 30');

    await chips.last().click();
    await expect(items).toHaveCount(1);
    await expect(items).toContainText('다른 상품');

    await page.getByRole('button', { name: '로그인', exact: true }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.getByLabel('비밀번호').fill('x');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await page.getByRole('button', { name: '로그인', exact: true }).click();
    await expect(page.getByLabel('비밀번호')).toHaveValue('');
    await page.keyboard.press('Escape');

    // 담당자 목록도 24개씩이고, 검색하면 첫 쪽으로 돌아간다
    await login(page, 'rosa.k@stmx.ai');
    await expect(page).toHaveURL(/\/shop$/);
    await page.waitForLoadState('networkidle'); // 화면이 반응할 준비가 된 뒤에 누른다
    await expect(items).toHaveCount(24);
    await expect(page.getByRole('button', { name: '이전' })).toBeDisabled();
    await page.getByRole('button', { name: '마지막으로' }).click();
    await expect(items).toHaveCount(2);
    await expect(page.getByRole('button', { name: '3쪽' })).toHaveAttribute('aria-current', 'page');
    await page.getByLabel('상품 검색').fill('쪽 상품');
    await expect(page.getByTestId('total')).toHaveText('총 30개 상품');
    await expect(items).toHaveCount(24);
    await expect(page.getByRole('button', { name: '1쪽' })).toHaveAttribute('aria-current', 'page');
    await page.getByRole('button', { name: '다음' }).click();
    await expect(items).toHaveCount(6);
    await db.demoProduct.deleteMany({ where: { id: { startsWith: 'page-' } } });
  });

  test('쿠키 덮어쓰기, 구매 → 귀속, 키 비노출', async ({ page, context, request }) => {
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
