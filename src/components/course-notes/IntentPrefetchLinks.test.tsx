import { render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ComponentProps } from 'react';
import Link from 'next/link';

vi.mock('@/lib/product-analytics', () => ({ trackProductEvent: vi.fn() }));
// Inspect the framework boundary: next/link's prefetch prop shows up as data-prefetch.
vi.mock('next/link', () => ({ useLinkStatus: () => ({ pending: false }), default: ({ prefetch, ...props }: Omit<ComponentProps<typeof Link>, 'href'> & { href: string }) => <a {...props} data-prefetch={String(prefetch)} /> }));
vi.mock('next/navigation', async importOriginal => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn(), back: vi.fn(), forward: vi.fn(), refresh: vi.fn() }),
}));

import * as homeRoute from '@/app/revision-notes/ib-math-aa/page';
import * as topicRoute from '@/app/revision-notes/ib-math-aa/[topic]/page';
import * as lessonRoute from '@/app/revision-notes/ib-math-aa/[topic]/[lesson]/page';

beforeEach(() => window.localStorage.clear());

const eagerLinks = (container: HTMLElement) => container.querySelectorAll('a[data-prefetch="null"]');
const autoPrefetching = (container: HTMLElement) => container.querySelectorAll('a:not([data-prefetch="false"])');

describe('course notes prefetch on intent', () => {
  it('course home: lesson rows wait for intent and only Continue is eager', async () => {
    const { container } = render(await homeRoute.default());
    const rows = container.querySelectorAll('a[href*="/revision-notes/ib-math-aa/"][aria-label]');
    expect(rows.length).toBeGreaterThan(50);
    for (const row of rows) expect(row).toHaveAttribute('data-prefetch', 'false');
    const eager = eagerLinks(container);
    expect(eager.length).toBeLessThanOrEqual(1);
    for (const link of eager) expect(link.textContent).toContain('Continue');
    // Before this change every anchor here was a plain next/link (prefetch undefined).
    expect(autoPrefetching(container).length).toBeLessThanOrEqual(1);
  });

  it('topic page: lesson cards wait for intent', async () => {
    const { container } = render(await topicRoute.default({ params: Promise.resolve({ topic: 'calculus' }) }));
    const cards = container.querySelectorAll('a[aria-label][href*="/revision-notes/ib-math-aa/calculus/"]');
    expect(cards.length).toBeGreaterThan(5);
    for (const card of cards) expect(card).toHaveAttribute('data-prefetch', 'false');
    expect(autoPrefetching(container).length).toBeLessThanOrEqual(1);
  });

  it('lesson page: previous and next are not eager', async () => {
    const { container } = render(await lessonRoute.default({ params: Promise.resolve({ topic: 'calculus', lesson: '5-16-integration-by-substitution-and-parts' }) }));
    for (const link of container.querySelectorAll('a[rel="prev"], a[rel="next"]')) expect(link).toHaveAttribute('data-prefetch', 'false');
    // In-page anchors (#section) and mailto links are not navigations.
    expect([...eagerLinks(container)].filter(link => link.getAttribute('href')?.startsWith('/'))).toHaveLength(0);
  });
});
