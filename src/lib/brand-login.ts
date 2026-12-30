import 'server-only';
import { createClient } from '@supabase/supabase-js';
import type { Brand } from '@/lib/brand-session';

export type LoginError = 'invalid' | 'not_brand' | 'busy' | 'unavailable';
export type LoginResult = { ok: true; email: string; brand: Brand } | { ok: false; error: LoginError };

const norm = (v: string | null | undefined) => (v ?? '').trim().toLowerCase();

/**
 * STMX 공용 계정(공유 Supabase Auth)으로 로그인하고 담당 브랜드를 찾는다.
 *
 * 브랜드 계정의 기준은 stmx-biz(vtron lib/supabase/brand-gate.ts)와 같다: 이메일이 brands.contact_email 과
 * 같은 사용자. 여러 브랜드에 걸리면 먼저 등록된 브랜드다. 확인하지 못하면 들이지 않는다.
 */
export async function loginBrand(email: string, password: string): Promise<LoginResult> {
  const url = process.env['NEXT_PUBLIC_SUPABASE_URL'] || process.env.SUPABASE_URL;
  const publicKey = process.env['NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY'];
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !publicKey || !serviceKey) {
    console.error('[brand-login] Supabase 환경 변수가 없습니다.');
    return { ok: false, error: 'unavailable' };
  }
  const options = { auth: { persistSession: false, autoRefreshToken: false } };

  const auth = createClient(url, publicKey, options);
  const { data, error } = await auth.auth.signInWithPassword({ email: email.trim(), password });
  if (error || !data.user) {
    if (error?.code === 'invalid_credentials' || error?.status === 400) return { ok: false, error: 'invalid' };
    if (error?.status === 429) return { ok: false, error: 'busy' };
    console.error('[brand-login] 로그인 확인 실패:', error?.message);
    return { ok: false, error: 'unavailable' };
  }
  const userEmail = norm(data.user.email);
  // 비밀번호 확인에만 쓴다. 로그인 상태는 이 앱의 BrandSession 이 들고 있으므로 방금 만든 세션은 지운다.
  await auth.auth.signOut({ scope: 'local' });

  const { data: rows, error: readError } = await createClient(url, serviceKey, options)
    .from('brands')
    .select('id, slug, display_name, contact_email')
    .ilike('contact_email', `%${userEmail.replace(/[\\%_]/g, (c) => `\\${c}`)}%`)
    .order('created_at', { ascending: true });
  if (readError) {
    console.error('[brand-login] brands 조회 실패:', readError.message);
    return { ok: false, error: 'unavailable' };
  }
  const row = rows.find((r) => userEmail && r.slug && norm(r.contact_email) === userEmail);
  if (!row) return { ok: false, error: 'not_brand' };
  return { ok: true, email: userEmail, brand: { id: row.id, slug: row.slug, name: row.display_name } };
}
