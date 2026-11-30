'use client';
import { useEffect, useState } from 'react';

export default function SettingsForm() {
  const [info, setInfo] = useState<{ webhook_url: string | null; has_secret: boolean } | null>(null);
  const [secret, setSecret] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    const r = await fetch('/api/stmx/webhook');
    const b = await r.json().catch(() => ({}));
    if (r.ok) setInfo(b);
    else setError(b.error ?? '조회 실패');
  }
  useEffect(() => { load(); }, []);

  async function put(rotate: boolean) {
    setError(null);
    setSecret(null);
    const r = await fetch('/api/stmx/webhook', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(rotate ? { rotate_secret: true } : {}) });
    const b = await r.json().catch(() => ({}));
    if (!r.ok) setError(b.error ?? '등록 실패');
    else if (b.webhook_secret) setSecret(b.webhook_secret);
    await load();
  }
  async function del() {
    setError(null);
    setSecret(null);
    const r = await fetch('/api/stmx/webhook', { method: 'DELETE' });
    if (!r.ok) setError((await r.json().catch(() => ({}))).error ?? '삭제 실패');
    await load();
  }

  return (
    <div>
      <p data-testid="webhook-url">webhook_url: {info?.webhook_url ?? '(없음)'}</p>
      <p data-testid="has-secret">has_secret: {String(info?.has_secret ?? false)}</p>
      <button onClick={() => put(false)} data-testid="register">등록</button>{' '}
      <button onClick={() => put(true)} data-testid="rotate">시크릿 교체</button>{' '}
      <button onClick={del} data-testid="delete">삭제</button>
      {error && <p role="alert" data-testid="settings-error" style={{ color: 'crimson' }}>{error}</p>}
      {secret && (
        <div data-testid="secret-box">
          <p>웹훅 시크릿(지금 한 번만 표시됩니다):</p>
          <code data-testid="secret-value">{secret}</code>
          <p>STMX_WEBHOOK_SECRET에 넣고 서버를 재시작하세요.</p>
        </div>
      )}
    </div>
  );
}
