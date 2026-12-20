// @vitest-environment node
import { freeListing } from '@/lib/past-paper-pages';
import { PUBLIC_BANK_INDEX_FILES } from '@/lib/bank-index-manifest';
import { publicMetadataToQuestion, type PublicQuestionMetadata } from '@/lib/question-index';
import { matchesCourseRoute } from '@/lib/course-route';
import { isPreviewQuestion } from '@/lib/access';
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseExplorerState } from './explorer-state';
import { paperTierRoute, paperTopicHref, type PaperQuestion } from './paper-question-links';
import { filterQuestions } from './question-filter';
import { loadBankQuestions } from './question-fixtures';
import type { BankSlug } from './catalog';
import type { UnifiedQuestion } from './questions';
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

describe('report links never strand a guest', () => {
  const indexFile = (bank: BankSlug) => (PUBLIC_BANK_INDEX_FILES as Partial<Record<BankSlug, string>>)[bank];
  const present = (bank: BankSlug) => { const file = indexFile(bank); return Boolean(file && existsSync(`public/bank-index/${file}`)); };
  /** What a signed-out student sees from a link: the explorer's parsing (guests default to free-only), route and filter. */
  // Parsed once per bank: the sweeps below check hundreds of links each.
  const banks = new Map<BankSlug, UnifiedQuestion[]>();
  const bankQuestions = (bank: BankSlug) => {
    if (!banks.has(bank)) banks.set(bank, (JSON.parse(readFileSync(`public/bank-index/${indexFile(bank)}`, 'utf8')).questions as PublicQuestionMetadata[]).map(q => publicMetadataToQuestion(q, bank)));
    return banks.get(bank)!;
  };
  function guestListed(bank: BankSlug, href: string) {
    const all = bankQuestions(bank);
    const url = new URL(href, 'https://pastpaperprep.com');
    const state = parseExplorerState(Object.fromEntries(url.searchParams), { bank, defaultFreeOnly: true });
    const routed = all.filter(q => matchesCourseRoute(q.syllabusRoute, state.courseRoute));
    const matched = filterQuestions(routed, { ...state.filters, mainTopicOnly: !state.partialTopics });
    return state.freeOnly ? matched.filter(q => isPreviewQuestion(bank, q.id)) : matched;
  }
  const reportHrefs = (bank: BankSlug, id: string) => {
    const paper = manifest(bank).papers.find(p => p.summary.id === id)!;
    const questions = paper.questions.map(q => ({ id: q.id, number: q.number, marks: q.maxMarks, topics: q.topics }));
    const listing = freeListing(bank);
    return Object.fromEntries([...new Set(questions.flatMap(q => q.topics))].map(t => [t, paperTopicHref(bank, t, questions, { route: paper.summary.route, freeListing: listing })]));
  };

  it.skipIf(!present('igcse'))('0580 June 2021 P11 Statistics keeps Core and lists questions', () => {
    const href = reportHrefs('igcse', '0580-2021-june-11').Statistics;
    expect(new URL(href, 'https://x.test').searchParams.get('route')).toBe('core');
    expect(guestListed('igcse', href).length).toBeGreaterThan(0);
  });

  it.skipIf(!present('igcse-physics-0625'))('0625 March 2023 P12 Space physics opens the full list when nothing free matches', () => {
    const href = reportHrefs('igcse-physics-0625', '0625-2023-m-12')['Space physics'];
    expect(new URL(href, 'https://x.test').searchParams.get('free')).toBe('0');
    expect(guestListed('igcse-physics-0625', href).length).toBeGreaterThan(0);
  });

  it.each(['igcse', 'igcse-physics-0625', 'igcse-chemistry-0620'] as const)('every %s Core paper report link lists something for a guest', bank => {
    if (!present(bank)) return;
    let checked = 0;
    for (const paper of manifest(bank).papers.filter(p => p.summary.route === 'Core' && p.summary.reportAvailable)) {
      for (const [topic, href] of Object.entries(reportHrefs(bank, paper.summary.id))) {
        if (/earlier syllabus|needing section review/i.test(topic)) continue;
        checked++;
        expect(guestListed(bank, href).length, `${paper.summary.id} ${topic}`).toBeGreaterThan(0);
      }
    }
    expect(checked).toBeGreaterThan(50);
  });
});
