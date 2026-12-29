export type CategoryKey = 'all' | 'tote' | 'shoulder' | 'cross' | 'slg' | 'golf' | 'etc';

const has = (name: string, words: string[]) => words.some((w) => name.includes(w));

// 한 상품이 여러 분류에 들 수 있다(예: 미니백 숄더 크로스).
const RULES: Record<Exclude<CategoryKey, 'all' | 'golf' | 'etc'>, string[]> = {
  tote: ['토트', '쇼퍼', '보스톤', 'TOTE'],
  shoulder: ['숄더', '호보', '바게트'],
  cross: ['크로스', '슬링', '버킷', '메신져', '백팩', '클러치'],
  slg: ['지갑', '여권', '러기지택', '케이스', 'WALLET'],
};

export function matchCategory(name: string, cat: CategoryKey): boolean {
  if (cat === 'all') return true;
  // PRIVEE 는 골프 라인이다. '거리 측정기 케이스' 가 지갑에 섞이지 않게 먼저 가른다.
  const golf = name.includes('PRIVEE');
  if (cat === 'golf' || golf) return cat === 'golf' && golf;
  if (cat === 'etc') return !Object.values(RULES).some((words) => has(name, words));
  return has(name, RULES[cat]);
}
