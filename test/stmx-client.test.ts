import { describe, it, expect, beforeAll } from 'vitest';
import { stmxUrl, allowedResultPath } from '@/lib/stmx-client';

beforeAll(() => { process.env.STMX_API_BASE_URL = 'http://stmx.test/'; });
const J = '11111111-1111-4111-8111-111111111111';

describe('stmx-client', () => {
  it('only relative /api/v1/ paths', () => {
    expect(stmxUrl('/api/v1/me')).toBe('http://stmx.test/api/v1/me');
    for (const bad of ['http://evil.test/api/v1/me', '//evil.test/api/v1/me', '/other', 'https://stmx.test/api/v1/me']) expect(() => stmxUrl(bad)).toThrow();
  });
  it('result_url allow-list', () => {
    expect(allowedResultPath(`/api/v1/style-id/jobs/${J}`, J)).toBeTruthy();
    expect(allowedResultPath(`http://stmx.test/api/v1/style-id/jobs/${J}`, J)).toBeTruthy();
    expect(allowedResultPath(`http://evil.test/api/v1/style-id/jobs/${J}`, J)).toBeNull();
    expect(allowedResultPath(`/api/v1/style-id/jobs/${J.replace('1', '2')}`, J)).toBeNull();
    expect(allowedResultPath(undefined, J)).toBeNull();
  });
});
