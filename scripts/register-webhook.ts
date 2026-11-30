// 사용: npm run webhook:register [-- --rotate | --check | --delete]
// stmx-biz에 이 앱의 웹훅 URL(PUBLIC_BASE_URL + /api/stmx-webhook)을 등록한다.
// stmx-client.ts는 server-only라 import할 수 없어 같은 규칙(BASE + /api/v1/…, Bearer)으로 직접 fetch한다.
import fs from 'node:fs';

if (fs.existsSync('.env')) process.loadEnvFile('.env');

const args = new Set(process.argv.slice(2));
const out = (s: string) => console.log(s);
const fail = (s: string): never => {
  console.error(s);
  process.exit(1);
};

const missing = ['STMX_API_BASE_URL', 'STMX_API_KEY', 'PUBLIC_BASE_URL'].filter((k) => !process.env[k]);
if (missing.length) fail(`필요한 환경 변수가 없습니다: ${missing.join(', ')}`);

const BASE = process.env.STMX_API_BASE_URL!.replace(/\/+$/, '');
const KEY = process.env.STMX_API_KEY!;
const PUBLIC = process.env.PUBLIC_BASE_URL!.replace(/\/+$/, '');

async function call(method: string, path: string, body?: unknown) {
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, {
      method,
      headers: { Authorization: `Bearer ${KEY}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  } catch {
    return fail('STMX에 연결하지 못했습니다.');
  }
  let json: Record<string, unknown> = {};
  try {
    json = await res.json();
  } catch {
    /* non-JSON */
  }
  return { status: res.status, json };
}

async function main() {
  if (args.has('--check')) {
    const r = await call('GET', '/api/v1/webhook');
    if (r.status !== 200) fail(`조회 실패 (${r.status}): ${r.json.error ?? ''}`);
    out(`webhook_url: ${r.json.webhook_url ?? '(없음)'}`);
    out(`has_secret: ${r.json.has_secret}`);
    return;
  }
  if (args.has('--delete')) {
    const r = await call('DELETE', '/api/v1/webhook');
    if (r.status !== 200) fail(`삭제 실패 (${r.status}): ${r.json.error ?? ''}`);
    out('웹훅 등록을 삭제했습니다.');
    return;
  }
  const me = await call('GET', '/api/v1/me');
  if (me.status !== 200) fail(`/api/v1/me 실패 (${me.status}): ${me.json.error ?? ''}`);
  const name = String(me.json.business_name ?? me.json.name ?? me.json.company_name ?? '');
  out(`업체: ${name || '(이름 없음)'}`);
  if (!name.includes('쿨라')) out("경고: 이 키의 업체가 '쿨라 주식회사'가 아닙니다");

  const url = `${PUBLIC}/api/stmx-webhook`;
  const r = await call('PUT', '/api/v1/webhook', { webhook_url: url, ...(args.has('--rotate') ? { rotate_secret: true } : {}) });
  if (r.status !== 200) fail(`등록 실패 (${r.status}): ${r.json.error ?? ''}`);
  out(`webhook_url: ${r.json.webhook_url}`);
  if (r.json.webhook_secret) {
    out(`webhook_secret: ${r.json.webhook_secret}`);
    out('STMX_WEBHOOK_SECRET에 넣고 서버를 재시작하세요');
  } else {
    out('기존 시크릿 유지');
  }
}

main();
