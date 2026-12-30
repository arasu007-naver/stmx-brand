import { redirect } from 'next/navigation';
import { currentSession } from '@/lib/brand-session';
import type { LoginError } from '@/lib/brand-login';
import '../shop/shop.css';

export const dynamic = 'force-dynamic';
export const metadata = { title: '로그인 — STMX 브랜드 페이지' };

const MESSAGES: Record<LoginError, string> = {
  invalid: '이메일 또는 비밀번호가 올바르지 않습니다.',
  not_brand: '브랜드 담당자로 등록된 계정이 아닙니다. STMX에 등록을 요청해 주세요.',
  busy: '로그인 시도가 많습니다. 잠시 후 다시 시도해 주세요.',
  unavailable: '지금은 로그인할 수 없습니다. 잠시 후 다시 시도해 주세요.',
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (await currentSession()) redirect('/shop');
  const { error } = await searchParams;
  const message = error && Object.hasOwn(MESSAGES, error) ? MESSAGES[error as LoginError] : null;

  return (
    <div className="shop-shell">
      <main className="login-main">
        <p className="shop-brand-title">STMX</p>
        <h1>브랜드 페이지 로그인</h1>
        <p className="login-lede">브랜드 담당자 계정으로 로그인하면 우리 브랜드의 상품 목록이 열립니다.</p>
        <form method="post" action="/api/brand/login" className="login-form">
          {message && <p role="alert" data-testid="login-error" className="login-error">{message}</p>}
          <label>
            이메일
            <input type="email" name="email" autoComplete="username" required autoFocus />
          </label>
          <label>
            비밀번호
            <input type="password" name="password" autoComplete="current-password" required />
          </label>
          <button type="submit" className="shop-buy-btn">로그인</button>
        </form>
      </main>
    </div>
  );
}
