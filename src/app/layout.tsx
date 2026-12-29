import type { ReactNode } from 'react';

export const metadata = { title: 'ROSA.K · DEMO — STMX Brand Storefront' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ko" style={{ overflowX: 'clip' }}>
      <body style={{ margin: 0, padding: 0, overflowX: 'clip' }}>{children}</body>
    </html>
  );
}
