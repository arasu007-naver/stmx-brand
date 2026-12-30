'use client';

import { useRef, useState, type FormEvent } from 'react';
import type { LoginError } from '@/lib/brand-login';

const MESSAGES: Record<LoginError, string> = {
  invalid: '이메일 또는 비밀번호가 올바르지 않습니다.',
  not_brand: '브랜드 담당자로 등록된 계정이 아닙니다. STMX에 등록을 요청해 주세요.',
  busy: '로그인 시도가 많습니다. 잠시 후 다시 시도해 주세요.',
  unavailable: '지금은 로그인할 수 없습니다. 잠시 후 다시 시도해 주세요.',
};

/** 로그인 버튼과, 버튼을 누르면 열리는 모달. 성공하면 그 브랜드의 상품 목록(/shop)으로 간다. */
export function LogInFormModal() {
  const dialog = useRef<HTMLDialogElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending) return;
    setPending(true);
    setError(null);
    let code: LoginError = 'unavailable';
    try {
      const res = await fetch('/api/brand/login', { method: 'POST', body: new FormData(e.currentTarget) });
      if (res.ok) {
        // 화면이 바뀔 때까지 버튼을 잠가 둔다.
        window.location.assign('/shop');
        return;
      }
      code = ((await res.json()) as { error: LoginError }).error;
    } catch {
      // 연결이 끊겼거나 JSON 이 아닌 응답: '지금은 로그인할 수 없습니다'
    }
    setError(MESSAGES[code] ?? MESSAGES.unavailable);
    setPending(false);
  }

  return (
    <>
      <button type="button" className="login-open" onClick={() => dialog.current?.showModal()}>로그인</button>
      <dialog
        ref={dialog}
        className="login-modal"
        aria-labelledby="login-modal-title"
        onClose={() => { form.current?.reset(); setError(null); }}
        onMouseDown={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}
      >
        <form ref={form} method="post" onSubmit={submit} className="login-form">
          <div className="login-modal-head">
            <h2 id="login-modal-title">브랜드 로그인</h2>
            <button type="button" className="login-modal-close" aria-label="닫기" onClick={() => dialog.current?.close()}>×</button>
          </div>
          <label>
            이메일
            <input type="email" name="email" autoComplete="username" required autoFocus />
          </label>
          <label>
            비밀번호
            <input type="password" name="password" autoComplete="current-password" required />
          </label>
          {error && <p role="alert" data-testid="login-error" className="login-error">{error}</p>}
          <button type="submit" className="shop-buy-btn" disabled={pending}>{pending ? '확인 중…' : '확인'}</button>
        </form>
      </dialog>
    </>
  );
}
