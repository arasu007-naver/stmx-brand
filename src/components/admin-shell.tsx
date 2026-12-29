import type { ReactNode } from 'react';

export default function AdminShell({ children }: { children: ReactNode }) {
  return (
    <div style={{ fontFamily: 'system-ui, -apple-system, sans-serif', maxWidth: 820, margin: '0 auto', padding: 16 }}>
      <nav style={{ display: 'flex', gap: 16, marginBottom: 16, paddingBottom: 10, borderBottom: '1px solid #e7e5e4' }}>
        <a href="/">데모 홈</a>
        <a href="/shop">스토어</a>
        <a href="/upload">CSV 업로드</a>
        <a href="/settings">웹훅 설정</a>
      </nav>
      {children}
    </div>
  );
}
