import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PaperFinder, exampleCode } from './PaperFinder';
import { IGCSE_PAPERS } from './fixtures';

const router = vi.hoisted(() => ({ push: vi.fn() }));
const analytics = vi.hoisted(() => ({ trackProductEvent: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('@/lib/product-analytics', () => analytics);
const subjects = [{ name: 'IGCSE Maths 0580', code: '0580', href: '/past-papers/igcse-maths-0580' }, { name: 'IGCSE Chemistry 0620', code: '0620', href: '/past-papers/igcse-chemistry-0620' }];
beforeEach(() => { vi.clearAllMocks(); window.history.replaceState(null, '', '/'); });
afterEach(() => cleanup());

describe('PaperFinder on a subject page', () => {
  it('shows an A Level subject its own newest May/June code as the example', () => {
    const base = IGCSE_PAPERS[0];
    const aLevel = [2025, 2026].flatMap(year => ['12', '42'].map(component => ({ ...base, qualification: 'Cambridge A Level', syllabusCode: '9709', bankSlug: 'a-level-maths-9709' as const, year, session: 'May/June', sessionCode: 's', component, paper: component[0], variant: component[1] })));
    expect(exampleCode(aLevel)).toBe('9709/12/M/J/26');
    expect(exampleCode(IGCSE_PAPERS)).toBe('0580/42/M/J/24');
  });

  it('suggests the exact paper for a Cambridge code and opens it on Enter', async () => {
    render(<PaperFinder mode="papers" papers={IGCSE_PAPERS} />);
    const box = screen.getByRole('combobox', { name: 'Find a paper' });
    await userEvent.type(box, '0580/42/M/J/24');
    expect(screen.getAllByRole('option')[0]).toHaveTextContent('Paper 42 · May/June 2024');
    await userEvent.keyboard('{Enter}');
    expect(router.push).toHaveBeenCalledWith('/past-papers/igcse-maths-0580/2024-may-june-42');
    expect(analytics.trackProductEvent).toHaveBeenCalledWith('past_paper_search', { found: true, query: '0580/42/m/j/24' });
  });

  it('counts a found search the moment it is opened, so quick hits are not missed', async () => {
    const view = render(<PaperFinder mode="papers" papers={IGCSE_PAPERS} />);
    await userEvent.type(screen.getByRole('combobox', { name: 'Find a paper' }), '0580/42/M/J/24');
    await userEvent.keyboard('{Enter}');
    view.unmount();
    const settled = analytics.trackProductEvent.mock.calls.filter(([name]) => name === 'search_settled');
    expect(settled).toEqual([['search_settled', { surface: 'past_papers', query: '0580/42/m/j/24', results: 1, found: true, mode: 'papers' }]]);
  });

  it('moves through suggestions with the arrow keys', async () => {
    render(<PaperFinder mode="papers" papers={IGCSE_PAPERS} />);
    const box = screen.getByRole('combobox');
    await userEvent.type(box, '2026');
    const [first, second] = screen.getAllByRole('option');
    expect(box).toHaveAttribute('aria-activedescendant', first.id);
    await userEvent.keyboard('{ArrowDown}');
    expect(box).toHaveAttribute('aria-activedescendant', second.id);
  });

  it('says so when nothing matches', async () => {
    render(<PaperFinder mode="papers" papers={IGCSE_PAPERS} />);
    await userEvent.type(screen.getByRole('combobox'), 'banana');
    expect(screen.queryAllByRole('option')).toHaveLength(0);
    expect(screen.getByText('No paper matches. Try 0580/42/M/J/24.')).toBeInTheDocument();
  });

  it('prefills from ?q= so the hub can hand a code over', async () => {
    window.history.replaceState(null, '', '/past-papers/igcse-maths-0580?q=s24%2042');
    render(<PaperFinder mode="papers" papers={IGCSE_PAPERS} />);
    expect(await screen.findByRole('option', { name: /Paper 42 · May\/June 2024/ })).toBeInTheDocument();
    expect(screen.getByRole('combobox')).toHaveValue('s24 42');
  });
});

describe('PaperFinder on the hub', () => {
  it('finds subjects by name', async () => {
    render(<PaperFinder mode="subjects" subjects={subjects} />);
    await userEvent.type(screen.getByRole('combobox'), 'chem');
    expect(screen.getByRole('option', { name: /IGCSE Chemistry 0620/ })).toHaveAttribute('href', '/past-papers/igcse-chemistry-0620');
  });

  it('finds a subject from words in any order and a code with a trailing underscore', async () => {
    const hub = [...subjects, { name: 'IB Math AI SL', code: '', href: '/past-papers/ib-math-ai-sl' }, { name: 'A Level Biology 9700', code: '9700', href: '/past-papers/a-level-biology-9700' }];
    const view = render(<PaperFinder mode="subjects" subjects={hub} />);
    await userEvent.type(screen.getByRole('combobox'), 'ai sl');
    expect(screen.getByRole('option', { name: /IB Math AI SL/ })).toHaveAttribute('href', '/past-papers/ib-math-ai-sl');
    view.unmount();
    render(<PaperFinder mode="subjects" subjects={hub} />);
    await userEvent.type(screen.getByRole('combobox'), '9700_');
    expect(screen.getByRole('option', { name: /A Level Biology 9700/ })).toHaveAttribute('href', '/past-papers/a-level-biology-9700');
  });

  it('hands a full paper code to the subject page', async () => {
    render(<PaperFinder mode="subjects" subjects={subjects} />);
    await userEvent.type(screen.getByRole('combobox'), '0580/42/M/J/24');
    expect(screen.getAllByRole('option')[0]).toHaveAttribute('href', '/past-papers/igcse-maths-0580?q=0580%2F42%2FM%2FJ%2F24');
  });
});
