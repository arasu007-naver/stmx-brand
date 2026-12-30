import { describe, it, expect, afterEach } from 'vitest';
import { NextRequest } from 'next/server';
import { middleware } from '@/middleware';

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const req = (path: string, headers: Record<string, string> = {}, base = 'http://localhost:3000') =>
  new NextRequest(`${base}${path}`, { headers });

afterEach(() => { delete process.env.DEMO_BASIC_AUTH_USER; delete process.env.DEMO_BASIC_AUTH_PASSWORD; });

describe('데모 홈(/) 및 /shop 공개 경로와 click id 쿠키', () => {
  it('인증 없이 / 와 /shop 하위는 통과(Basic Auth 미설정 상태에서도 200), 그 밖은 401', () => {
    expect(middleware(req('/')).status).toBe(200);
    process.env.DEMO_BASIC_AUTH_USER = 'u'; process.env.DEMO_BASIC_AUTH_PASSWORD = 'p';
    for (const p of ['/', '/shop', '/shop/', '/shop/products/stmxdemo-01', '/shop/api/orders', '/shop/orders/X'])
      expect(middleware(req(p)).status).toBe(200);
    for (const p of ['/upload', '/settings', '/shopx', '/shop-x/a']) expect(middleware(req(p)).status).toBe(401);
    expect(middleware(req('/api/stmx-webhook')).status).toBe(200);
    for (const p of ['/icon.png', '/apple-icon.png']) expect(middleware(req(p)).status).toBe(200);
  });
  it('uuid면 홈(/)과 /shop 모두 쿠키 설정(HttpOnly, Lax, 7일), 다시 오면 덮어쓴다', () => {
    const rHome = middleware(req(`/?stmx_click_id=${A}&utm_source=stmx`));
    expect(rHome.headers.get('set-cookie')).toContain(`stmx_click_id=${A}`);
    const r = middleware(req(`/shop/products/stmxdemo-01?stmx_click_id=${A}&utm_source=stmx`));
    const sc = r.headers.get('set-cookie')!;
    expect(sc).toContain(`stmx_click_id=${A}`);
    expect(sc).toContain('Max-Age=604800');
    expect(sc).toContain('Path=/');
    expect(sc).toMatch(/HttpOnly/i);
    expect(sc).toMatch(/SameSite=lax/i);
    expect(sc).not.toMatch(/Secure/i);
    const r2 = middleware(req(`/shop?stmx_click_id=${B}`, { cookie: `stmx_click_id=${A}` }));
    expect(r2.headers.get('set-cookie')).toContain(`stmx_click_id=${B}`);
  });
  it('https면 Secure, uuid 아니면 쿠키 없음', () => {
    expect(middleware(req(`/shop?stmx_click_id=${A}`, {}, 'https://x.test')).headers.get('set-cookie')).toMatch(/Secure/i);
    expect(middleware(req(`/shop?stmx_click_id=${A}`, { 'x-forwarded-proto': 'https' })).headers.get('set-cookie')).toMatch(/Secure/i);
    expect(middleware(req('/shop?stmx_click_id=not-a-uuid')).headers.get('set-cookie')).toBeNull();
  });
});
