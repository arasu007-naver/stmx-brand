import { spawn, type ChildProcess } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

export const SAMPLE = fs.readFileSync(path.join(process.cwd(), 'sample-products.csv'));

export async function startMock(port: number, env: Record<string, string> = {}): Promise<{ base: string; stop: () => void }> {
  const child: ChildProcess = spawn('npx', ['tsx', 'mock-stmx/server.ts'], {
    env: {
      ...process.env,
      MOCK_STMX_PORT: String(port),
      MOCK_STMX_ITEM_DELAY_MS: '5',
      MOCK_STMX_STAGE_DELAY_MS: '20',
      MOCK_STMX_STREAM_POLL_MS: '50',
      MOCK_STMX_WEBHOOK_SECRET: 'whsec_test',
      ...env,
    },
    stdio: 'ignore',
  });
  const base = `http://localhost:${port}`;
  for (let i = 0; i < 100; i++) {
    try {
      await fetch(`${base}/api/v1/me`);
      break;
    } catch {
      await new Promise((r) => setTimeout(r, 100));
    }
  }
  return { base, stop: () => child.kill() };
}

export const AUTH = { Authorization: 'Bearer stmx_live_test' };

export function csvForm(text: string | Buffer, name = 'a.csv') {
  const fd = new FormData();
  fd.append('csv', new Blob([new Uint8Array(Buffer.from(text))], { type: 'text/csv' }), name);
  return fd;
}

export async function waitFor<T>(fn: () => Promise<T | null | undefined | false>, ms = 15000): Promise<T> {
  const end = Date.now() + ms;
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() > end) throw new Error('waitFor timeout');
    await new Promise((r) => setTimeout(r, 50));
  }
}

export function listen(handler: http.RequestListener): Promise<{ server: http.Server; port: number }> {
  return new Promise((resolve) => {
    const server = http.createServer(handler).listen(0, () => resolve({ server, port: (server.address() as { port: number }).port }));
  });
}

/** SSE 본문 전체를 읽어 문자열로 */
export async function readAll(res: Response): Promise<string> {
  return await res.text();
}
