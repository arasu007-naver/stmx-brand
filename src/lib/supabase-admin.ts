import 'server-only';
import { createClient } from '@supabase/supabase-js';

export const supabaseUrl = () => process.env['NEXT_PUBLIC_SUPABASE_URL'] || process.env.SUPABASE_URL;
export const CLIENT_OPTIONS = { auth: { persistSession: false, autoRefreshToken: false } };

/** 공유 Supabase 의 service role 클라이언트. 환경 변수가 없으면 null. */
export function supabaseAdmin() {
  const url = supabaseUrl();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return url && key ? createClient(url, key, CLIENT_OPTIONS) : null;
}
