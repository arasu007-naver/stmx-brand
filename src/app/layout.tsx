import type { ReactNode } from 'react';

export const metadata = { title: 'STMX 브랜드 클라이언트 예제' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ko">
      <body style={{ fontFamily: 'system-ui, sans-serif', maxWidth: 820, margin: '0 auto', padding: 16 }}>
        <nav style={{ display: 'flex', gap: 16, marginBottom: 16 }}>
          <a href="/">업로드</a>
          <a href="/settings">웹훅 설정</a>
        </nav>
        {children}
      </body>
    </html>
  );
}
