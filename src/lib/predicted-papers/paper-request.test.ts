import { describe, expect, test, vi } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('@/lib/server-error-tracking', () => ({ captureServerException: vi.fn() }));
const { handlePaperRequest } = await import('./paper-request');
import type { PredictedManifest } from './catalog';

const entry = (slug: string, free: boolean, published = true) => ({ slug, paper: 2, set: 'B' as const, title: 't', durationMinutes: 120, maxMarks: 100, calculator: false, questions: 1, topics: [], sha256: 'sha-' + slug, free, published });
const manifest: PredictedManifest = { subjects: [{ slug: 'igcse-maths-0580', usual: {}, papers: [entry('paper-2-set-a', true), entry('paper-2-set-b', false), entry('paper-2-set-c', false, false)] }] };
const paper = { meta: {}, questions: [{ stem: 'SECRET QUESTION TEXT' }] };
const plan = [{ productId: 'bank_igcse', status: 'active', startsAt: '2026-01-01T00:00:00Z', expiresAt: null }];

function deps(overrides: Partial<Parameters<typeof handlePaperRequest>[2]> = {}) {
  return { userId: async () => 'user-1', entitlements: async () => ({ rows: plan, error: null }), load: vi.fn(async () => paper as never), ...overrides };
}
const body = async (r: Response) => ({ status: r.status, cache: r.headers.get('cache-control'), text: await r.text() });

describe('handlePaperRequest', () => {
  test('signed out: 401 and no question text', async () => {
    const d = deps({ userId: async () => null });
    const r = await body(await handlePaperRequest('igcse-maths-0580', 'paper-2-set-b', d, manifest));
    expect(r.status).toBe(401); expect(r.text).not.toContain('SECRET'); expect(d.load).not.toHaveBeenCalled();
  });

  test('no plan for the bank: 403, nothing loaded', async () => {
    const d = deps({ entitlements: async () => ({ rows: [{ productId: 'bank_ib-hl', status: 'active', startsAt: '2026-01-01T00:00:00Z', expiresAt: null }], error: null }) });
    const r = await body(await handlePaperRequest('igcse-maths-0580', 'paper-2-set-b', d, manifest));
    expect(r.status).toBe(403); expect(d.load).not.toHaveBeenCalled();
  });

  test('entitlement read failed: 503, never treated as unpaid or paid', async () => {
    const r = await handlePaperRequest('igcse-maths-0580', 'paper-2-set-b', deps({ entitlements: async () => ({ rows: [], error: new Error('x') }) }), manifest);
    expect(r.status).toBe(503);
  });

  test('plan covers the bank: 200 with the paper, private and uncached', async () => {
    const r = await body(await handlePaperRequest('igcse-maths-0580', 'paper-2-set-b', deps(), manifest));
    expect(r.status).toBe(200); expect(r.cache).toBe('private, no-store'); expect(r.text).toContain('SECRET'); expect(r.text).toContain('sha-paper-2-set-b');
  });

  test('unknown, unpublished or free papers: 404 before any auth or load', async () => {
    for (const slug of ['paper-9-set-z', 'paper-2-set-c', 'paper-2-set-a']) {
      const d = deps();
      expect((await handlePaperRequest('igcse-maths-0580', slug, d, manifest)).status).toBe(404);
      expect(d.load).not.toHaveBeenCalled();
    }
    expect((await handlePaperRequest('nope', 'paper-2-set-b', deps(), manifest)).status).toBe(404);
  });

  test('a load that fails (e.g. hash mismatch) is a 500 with no detail', async () => {
    const r = await body(await handlePaperRequest('igcse-maths-0580', 'paper-2-set-b', deps({ load: async () => { throw new Error('does not match the manifest'); } }), manifest));
    expect(r.status).toBe(500); expect(r.text).not.toContain('manifest');
  });
});
