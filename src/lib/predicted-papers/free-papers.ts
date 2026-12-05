import 'server-only';

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { bundlePaper } from './bundle';
import type { BundledPaper } from './catalog';
import { getPaperEntry, getSubject } from './catalog';
import type { PredictedPaper } from './types';

/**
 * Free predicted papers are committed under src/data/predicted-papers/<subject>/, diagrams in a folder of the same name
 * (paper-2-set-a/q07.svg). Paths are `join(process.cwd(), "<literal>", ...)` so file tracing ships only this folder;
 * a variable root made Turbopack trace ~10,000 project files into the route.
 */
export function loadFreePaper(subject: string, slug: string): BundledPaper | undefined {
  const entry = getPaperEntry(subject, slug);
  if (!getSubject(subject) || !entry?.free || !entry.published) return undefined;
  const paper = JSON.parse(readFileSync(path.join(process.cwd(), 'src/data/predicted-papers', subject, `${slug}.json`), 'utf8')) as PredictedPaper;
  return bundlePaper(paper, diagram => readFileSync(path.join(process.cwd(), 'src/data/predicted-papers', subject, slug, diagram), 'utf8'));
}
