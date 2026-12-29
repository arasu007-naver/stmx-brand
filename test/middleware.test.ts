import { describe, it, expect, afterEach } from 'vitest';
import { NextRequest } from 'next/server';
import { middleware } from '@/middleware';

const req = (path: string, auth?: string) =>
  new NextRequest(`http://localhost:3000${path}`, { headers: auth ? { authorization: auth } : {} });
const good = 'Basic ' + Buffer.from('u:p').toString('base64');
const PATHS = ['/upload', '/jobs/00000000-0000-4000-8000-000000000000', '/settings', '/api/stmx/jobs', '/sample-products.csv'];

afterEach(() => { delete process.env.DEMO_BASIC_AUTH_USER; delete process.env.DEMO_BASIC_AUTH_PASSWORD; });

describe('middleware', () => {
  it('401 without/with wrong credentials, ok with right', () => {
    process.env.DEMO_BASIC_AUTH_USER = 'u'; process.env.DEMO_BASIC_AUTH_PASSWORD = 'p';
    for (const p of PATHS) {
      const r = middleware(req(p));
      expect(r.status).toBe(401);
      expect(r.headers.get('www-authenticate')).toBe('Basic realm="stmx-brand-demo"');
      expect(middleware(req(p, 'Basic ' + Buffer.from('u:x').toString('base64'))).status).toBe(401);
      expect(middleware(req(p, good)).status).not.toBe(401);
    }
  });
  it('503 when not configured', () => {
    process.env.DEMO_BASIC_AUTH_USER = 'u';
    for (const p of PATHS) expect(middleware(req(p, good)).status).toBe(503);
  });
  it('webhook route is exempt', () => {
    expect(middleware(req('/api/webhooks/stmx')).status).toBe(200);
    process.env.DEMO_BASIC_AUTH_USER = 'u'; process.env.DEMO_BASIC_AUTH_PASSWORD = 'p';
    const r = middleware(req('/api/webhooks/stmx'));
    expect(r.status).toBe(200);
    expect(r.headers.get('www-authenticate')).toBeNull();
  });
  it('/api/stmx-webhook is exempt, other sub-paths are not', () => {
    process.env.DEMO_BASIC_AUTH_USER = 'u'; process.env.DEMO_BASIC_AUTH_PASSWORD = 'p';
    const r = middleware(req('/api/stmx-webhook'));
    expect(r.status).toBe(200);
    expect(r.headers.get('www-authenticate')).toBeNull();
    expect(middleware(req('/api/stmx-webhook/x')).status).toBe(401);
  });
});
