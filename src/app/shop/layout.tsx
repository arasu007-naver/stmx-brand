import { Suspense, type ReactNode } from 'react';
import { ClickTracker } from './click-tracker';
import './shop.css';

export const dynamic = 'force-dynamic';

export default function ShopLayout({ children }: { children: ReactNode }) {
  return (
    <div className="shop-shell">
      <Suspense fallback={null}>
        <ClickTracker />
      </Suspense>
      {children}
    </div>
  );
}
