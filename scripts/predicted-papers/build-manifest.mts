/**
 * Writes src/data/predicted-papers/manifest.json: every assembled paper's public structure (no question text) and,
 * per subject and paper number, what the recent real papers usually test. Run on the owner's Mac after assembling.
 * Free papers come from src/data/predicted-papers/<subject>/, paid ones from research/predicted-papers/out/<subject>/.
 * A paid paper is `published` only once uploaded: pass --publish <subject>/<slug> (repeatable) after the upload;
 * flags already in the manifest are kept. Usage: npx tsx scripts/predicted-papers/build-manifest.mts [--publish s/slug ...]
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { renderProblems } from '../../src/components/predicted-papers/render-check';
import { bankSource } from '../../src/lib/predicted-papers/bank-source';
import { bundlePaper, bundleText, sha256, topicMarks } from '../../src/lib/predicted-papers/bundle';
import { PREDICTED_SUBJECTS, type ManifestPaper, type ManifestSubject, type PredictedManifest, type UsualTopics } from '../../src/lib/predicted-papers/catalog';
import type { PredictedPaper } from '../../src/lib/predicted-papers/types';

const FREE_DIR = 'src/data/predicted-papers';
const PAID_DIR = 'research/predicted-papers/out';
const OUT = path.join(FREE_DIR, 'manifest.json');
/** "Usually tests" window: current-syllabus papers. */
const USUAL_FROM = 2025;

const args = process.argv.slice(2);
const publish = new Set(args.flatMap((a, i) => (a === '--publish' ? [args[i + 1]] : [])));
const previous: PredictedManifest = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : { subjects: [] };
const wasPublished = new Set(previous.subjects.flatMap(s => s.papers.filter(p => p.published).map(p => `${s.slug}/${p.slug}`)));

const papersIn = (dir: string) => (existsSync(dir) ? readdirSync(dir).filter(f => /^paper-\d-set-[abc]\.json$/.test(f)).map(f => path.join(dir, f)) : []);

/** Per paper number: topics set in the real papers since USUAL_FROM, with how many papers set them and mean marks when set. */
function usualTopics(subject: string, paperNumbers: number[]): Record<string, UsualTopics> {
  const rows = bankSource(subject).rows();
  const out: Record<string, UsualTopics> = {};
  for (const paper of paperNumbers) {
    const byPaper = new Map<string, Map<string, number>>();
    for (const r of rows) {
      if (r.paper !== paper || r.year < USUAL_FROM) continue;
      const topics = byPaper.get(r.paperId) ?? new Map<string, number>();
      topics.set(r.topic, (topics.get(r.topic) ?? 0) + r.marks);
      byPaper.set(r.paperId, topics);
    }
    const stats = new Map<string, { papers: number; marks: number }>();
    for (const topics of byPaper.values()) for (const [topic, marks] of topics) {
      const s = stats.get(topic) ?? { papers: 0, marks: 0 };
      stats.set(topic, { papers: s.papers + 1, marks: s.marks + marks });
    }
    const years = rows.filter(r => r.paper === paper && r.year >= USUAL_FROM).map(r => r.year);
    out[String(paper)] = {
      papers: byPaper.size,
      from: Math.min(...years),
      to: Math.max(...years),
      topics: [...stats].map(([topic, s]) => ({ topic, papers: s.papers, marks: Math.round(s.marks / s.papers) }))
        .sort((a, b) => b.papers - a.papers || b.marks - a.marks || a.topic.localeCompare(b.topic)),
    };
  }
  return out;
}

const subjects: ManifestSubject[] = await Promise.all(PREDICTED_SUBJECTS.map(async subject => {
  const freeFiles = papersIn(path.join(FREE_DIR, subject.slug));
  // The reviewed copy in src/ wins over the run output of the same paper.
  const copied = new Set(freeFiles.map(f => path.basename(f)));
  const files = [...freeFiles, ...papersIn(path.join(PAID_DIR, subject.slug)).filter(f => !copied.has(path.basename(f)))];
  const papers = new Map<string, ManifestPaper>();
  for (const old of previous.subjects.find(s => s.slug === subject.slug)?.papers ?? []) papers.set(old.slug, old);
  for (const file of files) {
    const slug = path.basename(file, '.json');
    const paper = JSON.parse(readFileSync(file, 'utf8')) as PredictedPaper;
    const text = bundleText(bundlePaper(paper, d => readFileSync(path.join(file.replace(/\.json$/, ''), d), 'utf8')));
    const problems = await renderProblems(paper);
    if (problems.length) throw new Error(`${file} would not render on the site:\n  ${problems.join('\n  ')}`);
    const free = slug === subject.freePaper;
    if (free && !file.startsWith(FREE_DIR)) { console.warn(`skip ${subject.slug}/${slug}: the free paper is listed once copied to ${FREE_DIR}/${subject.slug}/`); continue; }
    papers.set(slug, {
      slug, paper: paper.meta.paper, set: paper.meta.set, title: paper.meta.title,
      durationMinutes: paper.meta.durationMinutes, maxMarks: paper.meta.maxMarks, calculator: paper.meta.calculator,
      questions: paper.questions.length, topics: topicMarks(paper), sha256: sha256(text), free,
      published: free || publish.has(`${subject.slug}/${slug}`) || wasPublished.has(`${subject.slug}/${slug}`),
    });
  }
  const list = [...papers.values()].sort((a, b) => a.paper - b.paper || a.set.localeCompare(b.set));
  return { slug: subject.slug, papers: list, usual: list.length ? usualTopics(subject.slug, [...new Set(list.map(p => p.paper))]) : {} };
}));

writeFileSync(OUT, `${JSON.stringify({ subjects } satisfies PredictedManifest, null, 2)}\n`);
for (const s of subjects) console.log(`${s.slug}: ${s.papers.map(p => `${p.slug}${p.free ? ' (free)' : p.published ? '' : ' (unpublished)'}`).join(', ') || 'none'}`);
