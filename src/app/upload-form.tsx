'use client';
import { useState } from 'react';
import { validateCsv } from '@/lib/csv-validate';

export default function UploadForm() {
  const [file, setFile] = useState<File | null>(null);
  const [check, setCheck] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onPick(f: File | null) {
    setFile(f);
    setError(null);
    setCheck(null);
    if (!f) return;
    const r = validateCsv({ name: f.name, size: f.size, text: f.size > 10 * 1024 * 1024 ? '' : await f.text() });
    if (r.ok) setCheck(`선행 검사 통과: 데이터 ${r.rows}행`);
    else setError(r.error);
  }

  async function submit() {
    if (!file) return setError('파일을 선택해 주세요.');
    const r = validateCsv({ name: file.name, size: file.size, text: file.size > 10 * 1024 * 1024 ? '' : await file.text() });
    if (!r.ok) return setError(r.error);
    setBusy(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append('csv', file, file.name);
      const res = await fetch('/api/stmx/jobs', { method: 'POST', body: fd });
      const body = await res.json().catch(() => ({}));
      if (res.status === 202 && body.job_id) {
        window.location.href = `/jobs/${body.job_id}`;
        return;
      }
      if (res.status >= 500) setError(`잠시 후 다시 시도해 주세요.${body.request_id ? ` (request_id: ${body.request_id})` : ''}`);
      else setError(body.error ?? `요청이 실패했습니다 (${res.status})`);
    } catch {
      setError('잠시 후 다시 시도해 주세요.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <input type="file" accept=".csv,text/csv" data-testid="csv-input" onChange={(e) => onPick(e.target.files?.[0] ?? null)} />
      <button onClick={submit} disabled={busy} data-testid="upload-btn">업로드</button>{' '}
      <a href="/sample-products.csv">샘플 CSV 내려받기</a>
      {check && <p data-testid="check-ok">{check}</p>}
      {error && <p role="alert" data-testid="upload-error" style={{ color: 'crimson' }}>{error}</p>}
    </div>
  );
}
