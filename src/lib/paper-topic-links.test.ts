// @vitest-environment node
import { freeTopics } from '@/lib/past-paper-pages';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseExplorerState } from './explorer-state';
import { paperTierRoute, paperTopicHref, type PaperQuestion } from './paper-question-links';
import { filterQuestions } from './question-filter';
import { loadBankQuestions } from './question-fixtures';
import type { BankSlug } from './catalog';
import type { WholePaperManifest } from './whole-paper-types';
import { withReviewedTopics } from './whole-paper-archive';

/** The bank page's own filtering of a practice link: real URL parsing, then the explorer's filterQuestions. */
function listedByLink(bank: BankSlug, href: string) {
  const url = new URL(href, 'https://pastpaperprep.com');
  const state = parseExplorerState(Object.fromEntries(url.searchParams), { bank });
  return { state, ids: new Set(filterQuestions([...loadBankQuestions(bank)], { ...state.filters, mainTopicOnly: !state.partialTopics }).map(q => q.id)) };
}
// The page reads the archive through withReviewedTopics, so the test does too.
const manifest = (bank: string) => withReviewedTopics(JSON.parse(readFileSync(`src/data/paper-archives/${bank}.json`, 'utf8')) as WholePaperManifest, bank);

describe('paper topic links keep the paper tier', () => {
  it('maps only Core and Extended papers to a route', () => {
    expect([paperTierRoute('Core'), paperTierRoute('Extended'), paperTierRoute('Shared'), paperTierRoute('HL'), paperTierRoute(null)]).toEqual(['core', 'extended', undefined, undefined, undefined]);
  });
  it('opens a Core paper topic on Core, not the Extended default', () => {
    const q: PaperQuestion = { id: '0620-2019-m-12-q1', number: 1, marks: 1, topics: ['States of matter'] };
    const url = new URL(paperTopicHref('igcse-chemistry-0620', 'States of matter', [q], { route: 'Core' }), 'https://pastpaperprep.com');
    expect(url.searchParams.get('route')).toBe('core');
    expect(url.searchParams.get('free')).toBeNull();
    expect(parseExplorerState(Object.fromEntries(url.searchParams), { bank: 'igcse-chemistry-0620' }).courseRoute).toBe('core');
  });
  it('names no route for a shared paper, so the saved tier applies', () => {
    const q: PaperQuestion = { id: 'x-q1', number: 1, marks: 1, topics: ['States of matter'] };
    expect(new URL(paperTopicHref('igcse-chemistry-0620', 'States of matter', [q], { route: 'Shared' }), 'https://x.test').searchParams.has('route')).toBe(false);
  });
});

describe('paper topic links list the questions they cite', () => {
  it('adds partial=1 only for a topic cited as a secondary (0580 June 2016 P21 Q10: Mensuration)', () => {
    const paper = manifest('igcse').papers.find(p => p.summary.id === '0580-2016-june-21')!;
    const questions = paper.questions.map(q => ({ id: q.id, number: q.number, marks: q.maxMarks, topics: q.topics }));
    const href = paperTopicHref('igcse', 'Mensuration', questions, { route: paper.summary.route });
    expect(new URL(href, 'https://x.test').searchParams.get('partial')).toBe('1');
    expect(listedByLink('igcse', href).ids.has('0580-2016-june-21-q10')).toBe(true);
    // The plain default link is what dropped it.
    expect(listedByLink('igcse', '/banks/igcse?topic=Mensuration').ids.has('0580-2016-june-21-q10')).toBe(false);
    // A topic the paper cites as the main topic stays at the normal depth.
    const main = paperTopicHref('igcse', 'Number', questions.filter(q => q.topics[0] === 'Number'), { route: paper.summary.route });
    expect(new URL(main, 'https://x.test').searchParams.has('partial')).toBe(false);
  });

  it.each(['igcse', 'igcse-additional', 'ib-chemistry-hl', 'ib-physics-sl'] as const)('every %s paper topic link lists each question the paper cites for it', bank => {
    const byLink = new Map<string, Set<string>>();
    let checked = 0, partial = 0;
    for (const paper of manifest(bank).papers) {
      const questions = paper.questions.map(q => ({ id: q.id, number: q.number, marks: q.maxMarks, topics: q.topics }));
      for (const topic of new Set(questions.flatMap(q => q.topics))) {
        if (/earlier syllabus|needing section review/i.test(topic)) continue;
        const href = paperTopicHref(bank, topic, questions, { route: paper.summary.route });
        if (new URL(href, 'https://x.test').searchParams.get('partial') === '1') partial++;
        const listed = byLink.get(href) ?? listedByLink(bank, href).ids;
        byLink.set(href, listed);
        for (const q of questions) if (q.topics.includes(topic)) { checked++; expect(listed.has(q.id), `${bank} ${q.id} -> ${href}`).toBe(true); }
      }
    }
    expect(checked).toBeGreaterThan(500);
    if (bank === 'igcse' || bank === 'igcse-additional') expect(partial).toBeGreaterThan(0);
  });
});

describe('free preview link', () => {
  it('adds free=1 only for a topic with a free question, and never changes the route', () => {
    const q: PaperQuestion = { id: '0625-2023-m-12-q38', number: 38, marks: 1, topics: ['Space physics'] };
    const withFree = new URL(paperTopicHref('igcse-physics-0625', 'Space physics', [q], { route: 'Core', freeTopics: { main: new Set(['Space physics']), any: new Set(['Space physics']) } }), 'https://x.test');
    const noFree = new URL(paperTopicHref('igcse-physics-0625', 'Space physics', [q], { route: 'Core', freeTopics: { main: new Set(['Forces']), any: new Set(['Forces', 'Space physics']) } }), 'https://x.test');
    expect(withFree.searchParams.get('free')).toBe('1');
    expect(noFree.searchParams.has('free')).toBe(false);
    expect(noFree.searchParams.get('route')).toBe('core');
  });
});

describe('free topics from the real bank index', () => {
  const ft = freeTopics('igcse-physics-0625');
  it.skipIf(!ft)('0625 Space physics has no free main-topic question, so the report link opens the full list', () => {
    expect(ft!.main.length).toBeGreaterThan(5);
    expect(ft!.main).not.toContain('Space physics');
  });
});
