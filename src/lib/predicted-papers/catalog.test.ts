import { describe, expect, test } from 'vitest';
import { durationLabel, frontCover, getPaperEntry, listedSubjects, paperSlug, predictedPaperSitemapPaths, predictedSubjectForBank, type PredictedManifest } from './catalog';

const paper = (slug: string, free: boolean, published: boolean) => ({ slug, paper: 1, set: 'A' as const, title: '', durationMinutes: 90, maxMarks: 80, calculator: false, questions: 9, topics: [], sha256: '', free, published });
const manifest: PredictedManifest = { subjects: [
  { slug: 'ib-maths-aa-sl', usual: {}, papers: [paper('paper-1-set-a', true, true), paper('paper-1-set-b', false, true), paper('paper-1-set-c', false, false)] },
  { slug: 'a-level-maths-9709', usual: {}, papers: [paper('paper-1-set-b', false, false)] },
] };

describe('catalog', () => {
  test('lists only subjects with a published paper, in catalogue order', () => {
    expect(listedSubjects(manifest).map(s => s.slug)).toEqual(['ib-maths-aa-sl']);
    expect(listedSubjects({ subjects: [] })).toEqual([]);
  });

  test('a subject whose bank is behind a release gate stays unlisted until the bank is displayed', () => {
    const aLevel: PredictedManifest = { subjects: [{ slug: 'a-level-maths-9709', usual: {}, papers: [paper('paper-1-set-a', true, true)] }] };
    const released = { PASTPAPERPREP_ENABLE_IGCSE_RELEASE_BANKS: 'true', PASTPAPERPREP_IGCSE_RELEASE_ASSETS_VERIFIED: 'true' };
    expect(listedSubjects(aLevel, {})).toEqual([]);
    expect(predictedPaperSitemapPaths(aLevel, {})).toEqual([]);
    expect(predictedSubjectForBank('a-level-maths-9709', aLevel, {})).toBeUndefined();
    expect(listedSubjects(aLevel, released).map(s => s.slug)).toEqual(['a-level-maths-9709']);
  });

  test('sitemap: hub, subject and free paper only', () => {
    expect(predictedPaperSitemapPaths(manifest)).toEqual(['/predicted-papers', '/predicted-papers/ib-maths-aa-sl', '/predicted-papers/ib-maths-aa-sl/paper-1-set-a']);
    expect(predictedPaperSitemapPaths({ subjects: [] })).toEqual([]);
  });

  test('a bank links to its predicted papers only once one is published', () => {
    expect(predictedSubjectForBank('ib-sl', manifest)?.slug).toBe('ib-maths-aa-sl');
    expect(predictedSubjectForBank('a-level-maths-9709', manifest)).toBeUndefined();
    expect(predictedSubjectForBank('igcse-physics-0625', manifest)).toBeUndefined();
  });

  test('front cover: the board\'s calculator, working and accuracy rules, and its formula sheet', () => {
    const p2 = frontCover('igcse-maths-0580', false);
    expect(p2.instructions.join(' ')).toMatch(/calculators must not be used/i);
    expect(p2.formulaSheet?.href).toMatch(/^https:\/\/www\.cambridgeinternational\.org\//);
    expect(frontCover('igcse-maths-0580', true).instructions.join(' ')).toMatch(/3 significant figures.*1 decimal place for angles/);
    const p1 = frontCover('a-level-maths-9709', true);
    expect(p1.instructions.join(' ')).toMatch(/3 significant figures, or 1 decimal place for angles in degrees, unless/);
    expect(p1.formulaSheet).toEqual({ label: 'List of formulae (MF19)', href: expect.stringContaining('list-of-formulae') });
    const ib = frontCover('ib-maths-aa-hl', false).instructions.join(' ');
    expect(ib).toMatch(/exactly or correct to three significant figures/);
    expect(ib).toMatch(/formula booklet/);
    expect(frontCover('ib-maths-aa-sl', true).instructions.join(' ')).toMatch(/graphic display calculator/);
  });

  test('lookups and labels', () => {
    expect(getPaperEntry('ib-maths-aa-sl', 'paper-1-set-c', manifest)?.published).toBe(false);
    expect(getPaperEntry('ib-maths-aa-sl', 'nope', manifest)).toBeUndefined();
    expect(paperSlug(2, 'B')).toBe('paper-2-set-b');
    expect([durationLabel(120), durationLabel(110), durationLabel(90)]).toEqual(['2 hours', '1 hour 50 min', '1 hour 30 min']);
  });

  test('the committed manifest: every free paper file exists and matches its hash', async () => {
    const { readFileSync } = await import('node:fs');
    const { bundlePaper, bundleText, sha256 } = await import('./bundle');
    const real = JSON.parse(readFileSync('src/data/predicted-papers/manifest.json', 'utf8')) as PredictedManifest;
    const free = real.subjects.flatMap(s => s.papers.filter(p => p.free).map(p => ({ s: s.slug, p })));
    expect(free.length).toBeGreaterThan(0);
    for (const { s, p } of free) {
      const file = `src/data/predicted-papers/${s}/${p.slug}.json`;
      const text = bundleText(bundlePaper(JSON.parse(readFileSync(file, 'utf8')), d => readFileSync(file.replace(/\.json$/, `/${d}`), 'utf8')));
      expect(sha256(text), file).toBe(p.sha256);
    }
  });
});
