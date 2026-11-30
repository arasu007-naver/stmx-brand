import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { startMock, AUTH } from './helpers';

const TSX = path.join(process.cwd(), 'node_modules/.bin/tsx');
const SCRIPT = path.join(process.cwd(), 'scripts/register-webhook.ts');
const KEY = 'stmx_live_testsecretkey';
let mock: { base: string; stop: () => void };

beforeAll(async () => { mock = await startMock(4057, { MOCK_STMX_API_KEY: '' }); });
afterAll(() => mock.stop());

function run(env: Record<string, string>, ...args: string[]) {
  const r = spawnSync(TSX, [SCRIPT, ...args], {
    cwd: os.tmpdir(),
    env: { PATH: process.env.PATH ?? '', ...env },
    encoding: 'utf8',
  });
  return { code: r.status, text: r.stdout + r.stderr, stdout: r.stdout };
}
const E = () => ({ STMX_API_BASE_URL: mock.base, STMX_API_KEY: KEY, PUBLIC_BASE_URL: 'http://localhost:8930' });

describe('webhook:register', () => {
  it('registers and prints url + secret, never the key', async () => {
    const r = run(E());
    expect(r.code).toBe(0);
    expect(r.stdout).toContain('http://localhost:8930/api/stmx-webhook');
    expect(r.stdout).toContain('whsec_');
    expect(r.text).not.toContain(KEY);
    const g = await (await fetch(`${mock.base}/api/v1/webhook`, { headers: { Authorization: `Bearer ${KEY}` } })).json();
    expect(g.webhook_url).toBe('http://localhost:8930/api/stmx-webhook');
  });
  it('--check does not PUT; --rotate runs', () => {
    const c = run(E(), '--check');
    expect(c.code).toBe(0);
    expect(c.stdout).toContain('/api/stmx-webhook');
    expect(c.stdout).toContain('has_secret');
    expect(run(E(), '--rotate').code).toBe(0);
  });
  it('exits 1 naming each missing variable', () => {
    for (const k of Object.keys(E())) {
      const e: Record<string, string> = E();
      delete e[k];
      const r = run(e);
      expect(r.code).toBe(1);
      expect(r.text).toContain(k);
    }
  });
  it('exits 1 with STMX error on 400', () => {
    const r = run({ ...E(), PUBLIC_BASE_URL: 'http://10.0.0.1' });
    expect(r.code).toBe(1);
    expect(r.text).toContain('400');
    expect(r.text).not.toContain(KEY);
  });
});
void AUTH;
