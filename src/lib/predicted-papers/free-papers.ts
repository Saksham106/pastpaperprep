import 'server-only';

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { bundlePaper } from './bundle';
import type { BundledPaper } from './catalog';
import { getPaperEntry, getSubject } from './catalog';
import type { PredictedPaper } from './types';

/** Free predicted papers are committed under src/data/predicted-papers/<subject>/, diagrams in a folder of the same name (paper-2-set-a/q07.svg). */
export const FREE_PAPER_DIR = path.join(process.cwd(), 'src/data/predicted-papers');

/** Loads a free paper bundled for the page; undefined if the paper is not a published free paper. */
export function loadFreePaper(subject: string, slug: string, root = FREE_PAPER_DIR): BundledPaper | undefined {
  const entry = getPaperEntry(subject, slug);
  if (!getSubject(subject) || !entry?.free || !entry.published) return undefined;
  const file = path.join(root, subject, `${slug}.json`);
  const paper = JSON.parse(readFileSync(file, 'utf8')) as PredictedPaper;
  return bundlePaper(paper, diagram => readFileSync(path.join(file.replace(/\.json$/, ''), diagram), 'utf8'));
}
