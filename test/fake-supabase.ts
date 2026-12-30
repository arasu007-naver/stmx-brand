// 로그인 시험용 가짜 Supabase. 비밀번호 로그인과 brands 조회에만 답한다. e2e 에서는 직접 실행한다.
import http from 'node:http';

export const PASSWORD = 'pass-1234';
export const KEYS = { public: 'sb_publishable_test', service: 'sb_secret_test' };
const USERS = ['rosa.k@stmx.ai', 'other@brand.test', 'biz@stmx.ai', 'xrosa.k@stmx.ai'];
const BRANDS = [
  { id: 'b-rosak', slug: 'rosa-k', display_name: 'ROSA.K', contact_email: ' Rosa.K@stmx.ai' },
  { id: 'b-other', slug: 'other', display_name: '다른 브랜드', contact_email: 'other@brand.test' },
  { id: 'b-blank', slug: 'blank', display_name: '담당자 없음', contact_email: ' ' },
  { id: 'b-null', slug: 'null', display_name: '담당자 없음', contact_email: null },
];

export const handler: http.RequestListener = async (req, res) => {
  let body = '';
  for await (const chunk of req) body += chunk;
  const send = (status: number, json: unknown) => {
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(status === 204 ? undefined : JSON.stringify(json));
  };
  const url = new URL(req.url ?? '/', 'http://x');
  if (url.pathname === '/auth/v1/token') {
    const { email, password } = JSON.parse(body);
    if (email === 'busy@stmx.ai') return send(429, { code: 'over_request_rate_limit', msg: 'too many' });
    if (email === 'down@stmx.ai') return send(500, { msg: 'boom' });
    if (req.headers.apikey !== KEYS.public || !USERS.includes(email.toLowerCase()) || password !== PASSWORD)
      return send(400, { code: 'invalid_credentials', msg: 'Invalid login credentials' });
    const user = { id: 'u1', email: email.toLowerCase(), aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' };
    return send(200, { access_token: 'a.b.c', refresh_token: 'r', token_type: 'bearer', expires_in: 3600, user });
  }
  if (url.pathname === '/auth/v1/logout') return send(204, null);
  if (url.pathname === '/rest/v1/brands') {
    if (req.headers.apikey !== KEYS.service) return send(401, { message: 'permission denied' });
    if (url.searchParams.get('contact_email') === 'not.is.null') return send(200, BRANDS.filter((b) => b.contact_email !== null));
    const pattern = (url.searchParams.get('contact_email') ?? '').replace(/^ilike\.%|%$/g, '').replace(/\\/g, '');
    return send(200, BRANDS.filter((b) => b.contact_email?.toLowerCase().includes(pattern)));
  }
  if (url.pathname === '/rest/v1/rpc/brand_page_links') {
    if (req.headers.apikey !== KEYS.service) return send(401, { message: 'permission denied' });
    return send(200, JSON.parse(body).p_brand_id === 'b-rosak'
      ? [{ product_id: 'stmxdemo-01', code: 'AbCd1234' }, { product_id: 'stmxdemo-02', code: 'bad/code' }]
      : []);
  }
  send(404, {});
};

if (process.env.FAKE_SUPABASE_PORT) http.createServer(handler).listen(Number(process.env.FAKE_SUPABASE_PORT));
