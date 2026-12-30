import 'server-only';
import { supabaseAdmin } from '@/lib/supabase-admin';

const CODE_RE = /^[0-9A-Za-z]{8,16}$/;

/**
 * 상품 목록에 거는 제휴 링크(상품 id → https://stmx.ai/go/{code}).
 *
 * biz@stmx.ai 가 크리에이터로 발행한 링크다. 발행과 조회 함수는 stmx-web 의 sqls/issue_biz_creator_links.sql 에 있다.
 * 링크가 없거나 읽지 못한 상품은 빠지고, 화면은 그 상품을 이 사이트의 판매 페이지로 보낸다.
 */
export async function brandPageLinks(brandId: string): Promise<Map<string, string>> {
  const links = new Map<string, string>();
  try {
    const admin = supabaseAdmin();
    if (!admin) return links;
    const { data, error } = await admin.rpc('brand_page_links', { p_brand_id: brandId }).abortSignal(AbortSignal.timeout(3_000));
    if (error) throw new Error(error.message);
    for (const r of data as { product_id: string; code: string }[]) {
      if (CODE_RE.test(r.code)) links.set(r.product_id, `https://stmx.ai/go/${r.code}`);
    }
  } catch (e) {
    console.error('[creator-links] 제휴 링크 조회 실패:', e instanceof Error ? e.message : e);
  }
  return links;
}
