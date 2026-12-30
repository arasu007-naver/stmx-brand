import 'server-only';
import type { Brand } from '@/lib/brand-session';
import { supabaseAdmin } from '@/lib/supabase-admin';

/**
 * 브랜드 페이지를 쓰는 브랜드(담당자 이메일이 등록된 브랜드)를 먼저 등록된 순서로 준다. 읽지 못하면 null.
 * 담당자 이메일은 밖으로 내보내지 않는다.
 */
export async function registeredBrands(): Promise<Brand[] | null> {
  try {
    const admin = supabaseAdmin();
    if (!admin) throw new Error('Supabase 환경 변수가 없습니다.');
    const { data, error } = await admin
      .from('brands')
      .select('id, slug, display_name, contact_email')
      .not('contact_email', 'is', null)
      .order('created_at', { ascending: true })
      .abortSignal(AbortSignal.timeout(3_000));
    if (error) throw new Error(error.message);
    return data
      .filter((r) => r.slug && r.contact_email?.trim())
      .map((r) => ({ id: r.id, slug: r.slug, name: r.display_name }));
  } catch (e) {
    console.error('[brands] 브랜드 목록 조회 실패:', e instanceof Error ? e.message : e);
    return null;
  }
}
