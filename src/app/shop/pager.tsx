import Link from 'next/link';
import type { paging } from '@/lib/paging';

type Props = {
  total: number;
  state: ReturnType<typeof paging>;
  /** 주소로 쪽을 옮기는 화면은 `href`, 화면 안에서 옮기는 목록은 `onPage` 를 넘긴다. */
  move: { href: (page: number) => string } | { onPage: (page: number) => void };
};

/** 상품 목록 위의 한 줄: 왼쪽에 총상품수, 오른쪽에 쪽 이동 버튼 */
export function Pager({ total, state: { page, last, pages }, move }: Props) {
  const button = (label: string, to: number, disabled = false, num = false) => {
    const props = {
      className: `pager-btn ${num ? 'pager-num' : ''} ${num && to === page ? 'active' : ''}`,
      'aria-label': num ? `${label}쪽` : undefined,
      'aria-current': num && to === page ? ('page' as const) : undefined,
    };
    if ('onPage' in move) return <button key={label} type="button" {...props} disabled={disabled} onClick={() => move.onPage(to)}>{label}</button>;
    if (disabled) return <span key={label} {...props} aria-disabled="true">{label}</span>;
    return <Link key={label} {...props} href={move.href(to)}>{label}</Link>;
  };

  return (
    <div className="pager">
      <p data-testid="total" aria-live="polite">총 <strong>{total.toLocaleString('ko-KR')}</strong>개 상품</p>
      <nav className="pager-group" aria-label="쪽 이동">
        {button('처음으로', 1, page === 1)}
        {button('이전', page - 1, page === 1)}
        {pages.map((n) => button(String(n), n, false, true))}
        {button('다음', page + 1, page === last)}
        {button('마지막으로', last, page === last)}
      </nav>
    </div>
  );
}
