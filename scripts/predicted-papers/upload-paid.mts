/**
 * Uploads paid predicted papers (bundled JSON, diagrams inlined) to the private R2 bucket at
 * predicted-papers/<subject>/<slug>.json. Dry run by default: lists what it would upload and checks every bundle against
 * the manifest hash and renders every text field as the site does (a paper that would break the page is refused). --apply uploads (OWNER APPROVAL REQUIRED before running it). Create-only: an existing object with
 * different bytes is refused. After uploading, publish with build-manifest.mts --publish <subject>/<slug>.
 * Needs R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME in the environment for --apply.
 * Usage: npx tsx scripts/predicted-papers/upload-paid.mts [--apply] [subject/slug ...]
 */
import { GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { renderProblems } from '../../src/components/predicted-papers/render-check';
import { bundlePaper, bundleText, sha256 } from '../../src/lib/predicted-papers/bundle';
import type { PredictedManifest } from '../../src/lib/predicted-papers/catalog';
import { privatePaperKey } from '../../src/lib/predicted-papers/private-paper-key';
import type { PredictedPaper } from '../../src/lib/predicted-papers/types';

const PAID_DIR = 'research/predicted-papers/out';
const args = process.argv.slice(2);
const apply = args.includes('--apply');
const only = new Set(args.filter(a => !a.startsWith('--')));
const manifest = JSON.parse(readFileSync('src/data/predicted-papers/manifest.json', 'utf8')) as PredictedManifest;

const uploads: { subject: string; slug: string; key: string; text: string }[] = [];
for (const subject of manifest.subjects) {
  for (const entry of subject.papers.filter(p => !p.free)) {
    const id = `${subject.slug}/${entry.slug}`;
    if (only.size && !only.has(id)) continue;
    const file = path.join(PAID_DIR, subject.slug, `${entry.slug}.json`);
    if (!existsSync(file)) { console.log(`skip ${id}: no ${file}`); continue; }
    const paper = JSON.parse(readFileSync(file, 'utf8')) as PredictedPaper;
    const text = bundleText(bundlePaper(paper, d => readFileSync(path.join(file.replace(/\.json$/, ''), d), 'utf8')));
    const problems = await renderProblems(paper);
    if (problems.length) throw new Error(`${id}: would not render on the site; fix and re-run the gate first:\n  ${problems.join('\n  ')}`);
    if (sha256(text) !== entry.sha256) throw new Error(`${id}: bundle does not match the manifest; run build-manifest.mts first`);
    uploads.push({ subject: subject.slug, slug: entry.slug, key: privatePaperKey(subject.slug, entry.slug), text });
  }
}
for (const extra of only) if (!uploads.some(u => `${u.subject}/${u.slug}` === extra)) throw new Error(`${extra}: not a paid paper in the manifest`);
console.log(`${uploads.length} paid papers${apply ? '' : ' (dry run)'}:`);
for (const u of uploads) console.log(`  ${u.key}  ${(u.text.length / 1024).toFixed(0)} KB`);
if (!apply) process.exit(0);

const env = (name: string) => { const v = process.env[name]?.trim(); if (!v) throw new Error(`${name} is not set`); return v; };
const bucket = env('R2_BUCKET_NAME');
const client = new S3Client({ region: 'auto', endpoint: `https://${env('R2_ACCOUNT_ID')}.r2.cloudflarestorage.com`, forcePathStyle: true, credentials: { accessKeyId: env('R2_ACCESS_KEY_ID'), secretAccessKey: env('R2_SECRET_ACCESS_KEY') } });
for (const u of uploads) {
  const existing = await client.send(new GetObjectCommand({ Bucket: bucket, Key: u.key })).then(o => o.Body?.transformToString('utf-8')).catch((e: { name?: string }) => { if (e.name === 'NoSuchKey') return undefined; throw e; });
  if (existing === u.text) { console.log(`same  ${u.key}`); continue; }
  if (existing !== undefined) throw new Error(`${u.key} exists with different bytes; refusing to overwrite`);
  await client.send(new PutObjectCommand({ Bucket: bucket, Key: u.key, Body: u.text, ContentType: 'application/json', IfNoneMatch: '*' }));
  console.log(`put   ${u.key}`);
}
console.log('Uploaded. Publish with: npx tsx scripts/predicted-papers/build-manifest.mts ' + uploads.map(u => `--publish ${u.subject}/${u.slug}`).join(' '));
