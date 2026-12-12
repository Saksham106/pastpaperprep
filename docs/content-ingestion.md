# Content ingestion runbook

Updated: 26 August 2026

This is the operational source of truth for adding or rebuilding PastPaperPrep question banks. It was reconstructed from the twelve private source-bank inputs, their tests and build scripts, the initial ingestion history on Swati's agent, and the current production application. The checked-in code and manifests win if this document ever drifts.

## Current verified baseline

| Bank | Source repository | Papers | Questions | Referenced WebP assets |
| --- | --- | ---: | ---: | ---: |
| Cambridge IGCSE Mathematics 0580 | `Saksham106/igcse-0580-topic-practice` | 225 | 4,174 | 8,348 |
| IB Mathematics HL / AA HL | `Saksham106/ib-maths-aa-hl-topic-practice` | 110 | 893 | 3,291 |
| IB Mathematics SL / AA SL | `Saksham106/ib-maths-aa-topic-finder` | 64 | 596 | 1,560 |
| IB Mathematics AI HL | `Saksham106/ib-maths-ai-hl-topic-practice` | 57 | 484 | 1,607 |
| IB Mathematics AI SL | `Saksham106/ib-maths-ai-sl-topic-practice` | 44 | 386 | 1,163 |
| Cambridge IGCSE Additional Mathematics 0606 | `Saksham106/igcse-additional-mathematics-0606-topic-practice` | 147 | 1,656 | 3,312 |
| IB Chemistry HL | `Saksham106/ib-chemistry-topic-practice` | 51 | 1,083 | 3,234 |
| IB Chemistry SL | `Saksham106/ib-chemistry-topic-practice` | 51 | 810 | 2,243 |
| IB Physics HL | `Saksham106/ib-physics-topic-practice` | 51 | 1,111 | 3,109 |
| IB Physics SL | `Saksham106/ib-physics-topic-practice` | 51 | 774 | 2,087 |
| IB Biology HL | `Saksham106/ib-biology-topic-practice` | 51 | 1,139 | 3,107 |
| IB Biology SL | `Saksham106/ib-biology-topic-practice` | 54 | 936 | 2,443 |
| **Total** |  | **948** | **13,972** | **35,138** |

The application copies each source bank's generated `site/data/questions.json` to:

- `src/data/raw/igcse.json`
- `src/data/raw/ib-hl.json`
- `src/data/raw/ib-sl.json`
- `src/data/raw/ib-ai-hl.json`
- `src/data/raw/ib-ai-sl.json`
- `src/data/raw/igcse-additional.json`
- `src/data/raw/ib-chemistry-hl.json`
- `src/data/raw/ib-chemistry-sl.json`
- `src/data/raw/ib-physics-hl.json`
- `src/data/raw/ib-physics-sl.json`
- `src/data/raw/ib-biology-hl.json`
- `src/data/raw/ib-biology-sl.json`

Premium WebPs live in private Cloudflare R2 under bank-specific prefixes. Free preview WebPs remain in the private Supabase Storage bucket `question-assets`. The runtime retention plan is authoritative for that split.

## Non-negotiable rules

1. **The rendered source crop is authoritative.** Extracted text is for search and accessibility and may flatten mathematical notation.
2. **Keep raw PDFs private and out of Git.** Every source repository ignores `data/raw/` and extraction caches.
3. **Use a reviewed source manifest.** Do not let a crawler invent production records directly from a listing page.
4. **Acquire only allow-listed HTTPS PDF URLs.** Revalidate redirects, check the `%PDF-` signature, limit file size, and constrain every output path.
5. **Use deterministic IDs.** A question ID must remain stable when text, labels, or crops are rebuilt.
6. **Treat question and mark-scheme images as a pair.** Fail closed if question numbering, crop ownership, or per-paper mark totals disagree.
7. **Classification is syllabus-constrained and evidence-backed.** Rules may generate candidates; ambiguous records go into the durable manual-review overlay.
8. **Never silently publish generated answers as official.** Official mark-scheme crops are labelled official. Reconstructions and independent solutions are labelled as such.
9. **Do not expose source PDFs or private Storage paths to locked clients.** PastPaperPrep resolves canonical question IDs to trusted paths on the server.
10. **Do not assume an upload rerun replaces a corrected asset.** The current uploader uses `x-upsert: false` and treats duplicate keys as existing. A corrected file at an existing key needs an explicit reviewed replacement and hash verification.

## Repository roles

The source repositories are the ingestion workspaces. They contain:

- reviewed source manifests;
- acquisition, crop, transcript, classification, build, and validation scripts;
- manual classification overlays;
- generated runtime JSON;
- generated WebP question and mark-scheme crops;
- bank-specific tests.

The private `Saksham106/pastpaperprep` repository is the commercial application. It should receive only normalized runtime JSON and derived WebPs, never the raw paper corpus or ad-hoc extraction artifacts.

The old GitHub Pages sites are no longer the delivery layer. Their URL roots remain in `src/lib/assets.ts` only so historical relative asset paths can be deterministically mapped to private Storage object keys.

## Recommended workspace

The existing upload script expects this exact temporary layout:

```text
/tmp/pastpaperprep-sources/
  igcse/
  igcse-additional/
  ib-hl/
  ib-sl/
  ib-ai-hl/
  ib-ai-sl/
  ib-chemistry/
  ib-physics/
  ib-biology/
```

Clone the private repositories:

```bash
rm -rf /tmp/pastpaperprep-sources
mkdir -p /tmp/pastpaperprep-sources
gh repo clone Saksham106/igcse-0580-topic-practice /tmp/pastpaperprep-sources/igcse
gh repo clone Saksham106/igcse-additional-mathematics-0606-topic-practice /tmp/pastpaperprep-sources/igcse-additional
gh repo clone Saksham106/ib-maths-aa-hl-topic-practice /tmp/pastpaperprep-sources/ib-hl
gh repo clone Saksham106/ib-maths-aa-topic-finder /tmp/pastpaperprep-sources/ib-sl
gh repo clone Saksham106/ib-maths-ai-hl-topic-practice /tmp/pastpaperprep-sources/ib-ai-hl
gh repo clone Saksham106/ib-maths-ai-sl-topic-practice /tmp/pastpaperprep-sources/ib-ai-sl
gh repo clone Saksham106/ib-chemistry-topic-practice /tmp/pastpaperprep-sources/ib-chemistry
gh repo clone Saksham106/ib-physics-topic-practice /tmp/pastpaperprep-sources/ib-physics
```

Use Python 3.11+, [`uv`](https://github.com/astral-sh/uv), Node.js, PyMuPDF, Pillow, and, for the SL crop pipeline, NumPy. The source repositories' commands install transient Python dependencies through `uv`; do not add packages to the Next.js application unless its runtime actually needs them.

## End-to-end pipeline

### 1. Define coverage and provenance

Before downloading anything, update the bank's source manifest with:

- canonical paper ID;
- qualification/course era;
- year and session;
- paper/component/time zone/option;
- question-paper URL;
- mark-scheme URL when one exists;
- independent fallback source where the bank requires it;
- known cancellation, reconstruction, or publication status.

The manifest is a reviewed inventory, not a scrape cache. Confirm the expected paper count before acquisition.

Current source policies:

- IGCSE uses verified Best Exam Help or Exam Easy sources. PapaCambridge stamps a tiled watermark, licence footer and trace ID into its PDFs, and some hosts (studyhatch.com) rehost those copies, so never publish bytes from either. See `docs/papacambridge-watermark-repairs.md`.
- IB uses exact IB Docs PDF records from the reviewed manifest.
- IGCSE May/June 2020 released papers are retained but marked as cancelled-examination releases.
- IB May 2020 is excluded because the examinations were cancelled.
- Some 2026 IB papers have no official mark schemes. Those records use clearly labelled independent solutions or reviewed reconstructions rather than pretending an official answer exists.

### 2. Acquire raw PDFs safely

#### IGCSE

```bash
cd /tmp/pastpaperprep-sources/igcse
python -m src.acquisition --year 2026 --paper 2
```

Omit the filters only after a small slice succeeds. The acquirer fetches a complete question-paper/mark-scheme pair before atomically committing either file.

#### IB HL

```bash
cd /tmp/pastpaperprep-sources/ib-hl
uv run --with pymupdf python scripts/acquire_manifest.py
```

#### IB SL

Use the reviewed `data/source-manifest-*.json` files and the bank's `scripts/acquire_manifest.py`. Keep 2017–2021, 2022–2025, and 2026 source groups separate because their layouts and mark-scheme availability differ.

After acquisition, verify that every expected file is a non-empty, decodable PDF, and that none carries a third-party watermark:

```bash
python3 -I scripts/scan-source-watermarks.py <raw-pdf-directory>
```

It exits nonzero and lists any file with another site's metadata, page text, links or stamps. Best Exam Help's cover-page stamp on older papers is flagged too; it never reaches topic crops. Never commit `data/raw/`.

### 3. Detect question boundaries and render crops

The pipelines use PDF text geometry first, not free-form OCR:

- detect sequential top-level question headings;
- detect mark-scheme question rows after the actual criteria table;
- assign multi-page continuation regions to the owning question;
- remove headers, footers, answer-booklet areas, and blank slivers;
- render at a fixed scale/DPI;
- write WebP atomically;
- decode the finished file and record a SHA-256 digest;
- reuse an existing crop only when the recorded mapping and digest still match.

#### IGCSE

```bash
cd /tmp/pastpaperprep-sources/igcse
uv run python scripts/build_crops.py --force --workers 8
uv run python scripts/normalize_papers_from_sources.py
```

`data/crop-boundary-overrides.json` is the reviewed exception list for broken or missing PDF text-layer headings. Keep exceptions explicit; do not weaken the global detector to accommodate one malformed paper.

#### IB HL

```bash
cd /tmp/pastpaperprep-sources/ib-hl
uv run --with pymupdf --with pillow python scripts/normalize_and_build_crops.py
```

#### IB SL

```bash
cd /tmp/pastpaperprep-sources/ib-sl
uv run --with pillow python scripts/build_verified_reconstructions.py
uv run --with pymupdf --with pillow --with numpy python scripts/build_question_crops.py
uv run --with pymupdf --with pillow python scripts/build_markscheme_crops.py
```

The SL crop code includes bounded handling for recovered pages and red-ink removal. Do not apply those transformations globally to clean official PDFs.

### 4. Build the searchable transcript

Use PyMuPDF blocks/words clipped to the exact crop bounds. Clean page furniture and corrupt private-use glyphs, but preserve the original crop as the display authority.

Reject a record when:

- the transcript is implausibly short;
- printed marks cannot be recovered where the bank requires them;
- question numbers are non-sequential;
- question marks do not sum to the paper maximum;
- a source page or crop mapping is missing.

Do not rewrite the question from an LLM summary. That caused the original prototype to display a paraphrase instead of the exact exam question. The fix was image-first delivery with transcripts collapsed and explicitly secondary.

### 5. Classify against the official syllabus

The current architecture is deliberately hybrid:

1. A versioned, controlled syllabus taxonomy defines valid topics and skills.
2. High-precision math-aware rules generate evidence-backed candidates.
3. Question text is primary evidence; official mark-scheme text may disambiguate method.
4. Generic marking prose is not evidence.
5. Low-confidence or conflicting records are manually adjudicated using the question crop, diagram, and answer evidence.
6. Manual decisions are stored by canonical question ID in `data/classification-manual-reviews.json` and reapplied on every rebuild.
7. The generated classification manifest must cover every question exactly once or the build fails.

Current durable manual-review overlays contain:

- IGCSE: 339 records;
- IB HL: 282 records;
- IB SL: 331 records.

Do not replace this with an unconstrained LLM batch. At this scale, plausible wrong labels are worse than an explicit review queue.

#### IGCSE

```bash
cd /tmp/pastpaperprep-sources/igcse
uv run python scripts/build_classification_manifest.py
```

#### IB HL

```bash
cd /tmp/pastpaperprep-sources/ib-hl
uv run --with pymupdf --with pillow python scripts/classify_questions.py
```

#### IB SL

```bash
cd /tmp/pastpaperprep-sources/ib-sl
python3 scripts/build_classification_manifest.py
```

### 6. Build and validate each bank

#### IGCSE

```bash
cd /tmp/pastpaperprep-sources/igcse
uv run python scripts/build_data.py
uv run python scripts/validate_bank.py
uv run pytest -q
node --check site/app.js
node tests/pdf_export_smoke.js
```

#### IB HL

```bash
cd /tmp/pastpaperprep-sources/ib-hl
uv run --with pytest --with pymupdf --with pillow pytest -q
uv run --with pymupdf --with pillow python scripts/build_data.py
uv run --with pymupdf --with pillow python scripts/validate_bank.py
node --check site/app.js
node tests/pdf_export_smoke.js
```

#### IB SL

```bash
cd /tmp/pastpaperprep-sources/ib-sl
python3 scripts/build_data.py
python3 scripts/validate_bank.py
uv run --with pytest --with pymupdf --with pillow --with numpy pytest -q
node --check site/app.js
node tests/pdf_export_smoke.js
```

The expected outputs are each repository's `site/data/questions.json` plus WebPs under `site/questions/` and `site/markschemes/`.

### 7. Import normalized metadata into PastPaperPrep

From the PastPaperPrep repository root:

```bash
cp /tmp/pastpaperprep-sources/igcse/site/data/questions.json src/data/raw/igcse.json
cp /tmp/pastpaperprep-sources/igcse-additional/site/data/questions.json src/data/raw/igcse-additional.json
cp /tmp/pastpaperprep-sources/ib-hl/site/data/questions.json src/data/raw/ib-hl.json
cp /tmp/pastpaperprep-sources/ib-sl/site/data/questions.json src/data/raw/ib-sl.json
cp /tmp/pastpaperprep-sources/ib-ai-hl/site/data/questions.json src/data/raw/ib-ai-hl.json
cp /tmp/pastpaperprep-sources/ib-ai-sl/site/data/questions.json src/data/raw/ib-ai-sl.json
cp /tmp/pastpaperprep-sources/ib-chemistry/site/data/questions-hl.json src/data/raw/ib-chemistry-hl.json
cp /tmp/pastpaperprep-sources/ib-chemistry/site/data/questions-sl.json src/data/raw/ib-chemistry-sl.json
cp /tmp/pastpaperprep-sources/ib-physics/site/data/questions-hl.json src/data/raw/ib-physics-hl.json
cp /tmp/pastpaperprep-sources/ib-physics/site/data/questions-sl.json src/data/raw/ib-physics-sl.json
cp /tmp/pastpaperprep-sources/ib-biology/site/data/questions-hl.json src/data/raw/ib-biology-hl.json
cp /tmp/pastpaperprep-sources/ib-biology/site/data/questions-sl.json src/data/raw/ib-biology-sl.json
```

After changing any imported data JSON, run `npm run generate:json-types`. TypeScript reads the small generated `*.d.json.ts` next to each large JSON file instead of the data itself; `npm test` fails while they are out of date.

Then verify the canonical totals before touching Storage:

```bash
node - <<'NODE'
const fs = require('node:fs');
const banks = ['igcse', 'igcse-additional', 'ib-hl', 'ib-sl', 'ib-ai-hl', 'ib-ai-sl', 'ib-chemistry-hl', 'ib-chemistry-sl', 'ib-physics-hl', 'ib-physics-sl', 'ib-biology-hl', 'ib-biology-sl'];
let questions = 0;
let papers = 0;
let assets = 0;
for (const bank of banks) {
  const data = JSON.parse(fs.readFileSync(`src/data/raw/${bank}.json`, 'utf8'));
  const refs = data.questions.flatMap((question) => [
    ...(question.questionImages || []),
    ...(question.markschemeImages || []),
    ...((question.officialMarkscheme || {}).images || []),
  ]);
  const uniqueRefs = new Set(refs);
  if (uniqueRefs.size !== refs.length) throw new Error(`${bank}: duplicate asset references`);
  console.log(bank, { papers: data.papers.length, questions: data.questions.length, assets: refs.length });
  questions += data.questions.length;
  papers += data.papers.length;
  assets += refs.length;
}
console.log({ papers, questions, assets });
NODE
```

For the current corpus, this must report 853 papers, 12,332 questions, and 31,697 unique bank-prefixed referenced assets. The hybrid retention split is 4,386 Supabase preview objects (including the 2020 Biology, Chemistry, and Physics preview years) and 27,311 premium objects eligible for R2 after production verification.

#### Multiple-choice answer letters

On MCQ rows with a verified letter, "Show answer" and PDF answers show the letter instead of the mark-scheme crop. Letters come from the production `answer` field (IGCSE 0610/0620/0625/0654, official provenance only) and from `src/data/reviewed-mcq-answer-letters.json`, which overrides it:

```json
{ "version": 1, "banks": { "ib-chemistry-hl": { "2016-may-tz0-hl-p1-q1": { "answers": ["B"], "note": null } } } }
```

`answers` holds one letter, or several when the board accepted more than one; `note` is a short official exception or `null`. Import a reviewed file with `npx tsx scripts/import-reviewed-mcq-answer-letters.mts <file>`: it keeps only rows this checkout has, drops removed questions (`answers: []`), and must be re-run once new papers land (receipt: [reviewed-mcq-answer-letters.md](reviewed-mcq-answer-letters.md)). A printed official key can itself be wrong: 0654/23 Oct/Nov 2020 rows 8–14 are out of step with the paper, so five rows carry corrected letters whose note says so ([0654-w20-23-mcq-key-misprint.md](0654-w20-23-mcq-key-misprint.md)). `src/lib/mcq-answer-letters.ts` decides MCQ rows from data (one-mark questions on IGCSE science components 1x/2x, 0455 `P1`, IB science `P1`/`P1A`) and fails the build on an unknown bank or question ID, a non-MCQ row, or anything other than unique letters A–D. Letters reach readers only through the server-only asset manifest (sign and free routes, the static free index for free years) and the PDF signer, never the bank index.

### 8. Upload private assets

The current storage model is hybrid: premium assets live in the private Cloudflare R2 bucket, while free-preview assets remain in the private Supabase bucket. Start by confirming the reviewed local baseline:

```bash
npm run storage:plan
```

Sync the referenced corpus to R2 with a temporary bucket-scoped write token:

```bash
R2_ACCOUNT_ID='REDACTED' \
R2_BUCKET_NAME='pastpaperprep-assets' \
R2_SYNC_ACCESS_KEY_ID='REDACTED' \
R2_SYNC_SECRET_ACCESS_KEY='REDACTED' \
UPLOAD_CONCURRENCY=16 \
npm run r2:sync

npm run r2:verify
```

The sync derives object keys from runtime JSON references, uploads only referenced WebPs, and verifies the resulting inventory. Shared source roots such as IB Chemistry and the Physics HL/SL source repository are therefore not uploaded twice; every key is bank-prefixed to prevent collisions. Source repositories are resolved as siblings of the main checkout, so the script also works from a linked worktree. IB science 2016–2019 extension rows reference full GitHub Pages URLs; their key is the URL path below the bank's public root (exactly as `storageObjectPath` derives it), and their source file comes from the committed `docs/ib-science-storage/<bank>.pending-upload-manifest.json`, whose sha256 must match the local bytes. Delete the temporary write token immediately after verification; production uses a separate read-only runtime token.

Then add only missing free-preview assets to Supabase:

```bash
NEXT_PUBLIC_SUPABASE_URL='https://PROJECT.supabase.co' \
SUPABASE_SECRET_KEY='sb_secret_REDACTED' \
npm run storage:sync-previews
```

The preview sync is deliberately fail-closed: it uses `upsert: false`, refuses existing size mismatches, uploads no premium objects, never deletes or overwrites objects, and verifies exact byte sizes after the run.

Do not use the legacy `scripts/upload-question-assets.mjs` uploader for current releases. It predates the hybrid R2/Supabase architecture and does not cover every current bank. Likewise, `storage:reconcile --apply` is a destructive migration-only operation requiring its exact confirmation count; it is not part of a normal new-bank release and must be separately reviewed.

Never paste real credentials into documentation, shared command history, Git, or chat. Keep production secrets in the provider dashboard or an ignored local environment.

**Gated release banks (0455, 0610, 0620, 0625, 0654) and the A Level / CS banks** are not covered by `r2:sync`. Upload their reviewed additions with `scripts/igcse-release.mjs --upload <bank>`, or with the create-only upload Worker below.

Source acquisition, segmentation, classification and their gates live in the shared ingestion toolkit, the sibling repo `../ppp-ingestion-toolkit`; this repo keeps the runtime generators, release and upload tooling.

#### R2 upload Worker (`scripts/r2-upload-worker/`)

A temporary Worker writes a bank's crops into the private bucket through an R2 binding, so this machine only streams bytes. The bank's manifest is bundled in as an allowlist (key, SHA-256, size); a random token is set as the Worker secret and stored only in `<work>/upload-worker.json` (mode 0600, outside the repo, never printed). Writes are create-only (`If-None-Match: *`), R2 checks the SHA-256, and each object is read back and re-hashed. An existing key is never replaced: same bytes count as already uploaded, different bytes stop the run. Log rows and the `igcse-upload-receipt-v1` receipt match the old Wrangler uploader, so `--finalize` works unchanged.

```bash
W=~/.cache/ppp-upload-work/<bank>
node scripts/r2-upload-worker/upload.mjs deploy   --bank <bank> --work $W   # deploys, then waits for the Worker to answer 403 when unauthenticated
node scripts/r2-upload-worker/upload.mjs selftest --work $W                 # proves create-only on a scratch key
node scripts/r2-upload-worker/upload.mjs upload   --bank <bank> --work $W   # resumable; writes the log and receipt under docs/ and data/storage/
node scripts/generate-igcse-release.mjs --finalize <bank>                   # as before
node scripts/r2-upload-worker/upload.mjs delete   --work $W                 # deletes, then confirms the Worker no longer answers its probe
```

`scripts/upload-computer-science-wrangler.mjs` no longer uploads: Wrangler has no conditional put, so it cannot be create-only. It only re-reads objects already in the bucket, logs them and writes the receipt; an absent key stops it with a pointer to the Worker.

Every real deploy, upload, copy and delete needs explicit owner approval, asked in the session that runs it. Tests use in-memory fakes only.

Then compose a `verified_readback` receipt over the full regenerated manifest. Carry earlier objects over only when they are byte-identical to the previous verified receipt's manifest; accept new objects only with a matching readback line. Run `generate-igcse-release.mjs --finalize <bank>` and commit the manifest, receipt, finalized runtime and log together. See `docs/2026-paper-gaps-r2-upload-receipt.md` and `scripts/igcse-2026-release-finalization.mjs` for the proof pattern. Finalized candidate-state tests then run against the exactly reconstructed candidate, never a weakened copy.

For a corrected asset that keeps the same key, use a separate reviewed replacement operation, verify the remote object hash/content, then exercise the exact question and answer through the signed-URL API before release.

### 8b. Record image sizes

Bank pages reserve each crop's real box before it loads, so cards don't jump while students scroll (CLS). The sizes live in `src/data/image-sizes/<bank>.json` (by storage path) and `src/data/image-shapes/<bank>.json` (question images per question, carried by the card metadata so the loading placeholder already has the image's shape). Re-run the script whenever a bank, a year, or a crop repair is added, after the free copy is published. A crop replaced without a re-run fails `generate:asset-manifest` (prebuild) with a pointer back here:

```bash
# Same release gates as the CI build job, so every released bank gets a manifest.
PASTPAPERPREP_ENABLE_IGCSE_RELEASE_BANKS=true PASTPAPERPREP_IGCSE_RELEASE_ASSETS_VERIFIED=true \
PASTPAPERPREP_ENABLE_IB_ECONOMICS_PRODUCTION=true PASTPAPERPREP_IB_ECONOMICS_ASSETS_VERIFIED=true \
NODE_ENV=production npm run generate:asset-manifest
npx tsx scripts/generate-image-sizes.mts            # or --bank <slug>; --no-bucket skips the public bucket
npm run generate:bank-index && npm run generate:asset-manifest   # picks the sizes up (prebuild does this too); commit src/lib/bank-index-manifest.ts
```

It reads each WebP header only (first 30 bytes), never decodes or changes an image, and writes nothing to storage. Free-year crops are read from `free.pastpaperprep.com` with 64-byte range requests. Paid crops come from the sibling ingestion folders, matched by SHA-256 where a receipt records it (R2 upload logs, `*ImageHashes`, content-addressed repair names), otherwise by file name plus folder, and only when every local copy agrees. A crop found both ways must have the same size in both, or the script fails. A crop it cannot measure this run (offline, `--no-bucket`, local copy gone) keeps its committed size; a re-measured size that differs from the committed one fails the run. Nothing is written until every bank has passed. `--allow-coverage-loss` drops unmeasured sizes on purpose, and `--allow-size-changes` accepts a re-measured size after a reviewed replacement. A crop with no size keeps the old fixed 1400×1000 box. Image sizes reach the page in the static `public/free-assets/<bank>.json` and the `/api/assets/*` responses (`sizesPx`); question-image shapes ride in the static `public/bank-index/` files and on the first page of cards (`imageSizes`).

`../ppp-ingestion-toolkit` already records `width` and `height` for every crop it renders (`ppp_ingest/steps/segment.py`). It could write `src/data/image-sizes/<bank>.json` for a new bank directly.

### 8c. Trim multiple-choice tails on screen

A multiple-choice crop runs to the bottom of its exam page, so the last question on a page carries blank space and often the "© UCLES … / Turn over" footer. `src/data/question-trims/<bank>.json` records, per question, how much of the last image to show; cards and the zoom draw only that part, and the stored image never changes. Re-run after 8b whenever a bank, a year or a crop repair is added:

```bash
# Same release gates as 8b (it reads generated/asset-manifest and public/bank-index).
npx tsx scripts/generate-question-trims.mts           # or --bank <slug>
npm run generate:bank-index                           # picks the trims up (prebuild does this too)
```

It uses the PDF export's rule (`planBlankTailTrim` in `src/lib/pdf-trim.ts`): only blank rows and a lone footer band at the very bottom go. Only byte-identical images are measured: free-year crops downloaded from `free.pastpaperprep.com`, paid crops from the sibling folders whose SHA-256 equals the one the upload manifests or logs recorded. Anything unverifiable stays untrimmed. Each entry pins the image's pixel size; the server drops a trim whose size no longer matches `image-sizes`, and the page shows the whole image if the loaded one differs. Audit before committing: see docs/audits/2026-12-11-question-trims/ (every hidden strip read by text recognition, 1% compared by eye). It caught CBSE lines that look like footers, so CBSE banks trim blank space only. Read-only: nothing is uploaded, replaced or deleted.

### 9. Verify the commercial application

Run the application gates:

```bash
npm run test
npm run lint
npm run build
git diff --check
npm audit --omit=dev
```

Then perform targeted QA before deployment:

- every bank count and filter count is correct;
- each bank's reviewed free-year policy unlocks only the intended questions while newer years remain locked;
- locked payloads contain no premium transcript, answer, source URL, or Storage path;
- a paid user can open question and answer assets;
- a solution-only answer still exports and consumes PDF quota;
- multi-page questions and mark schemes preserve page order;
- PDF questions, answers, and combined modes render correctly;
- source links point to the correct complete paper and page;
- a corrected Storage object is actually the new file, not a skipped duplicate;
- download and signing quotas still fail closed.

## Resuming a failed run

1. Do not delete the raw corpus first.
2. Read the last successful manifest/report and identify the first missing or invalid paper.
3. Re-run acquisition for that paper/year slice.
4. Re-run crop generation without `--force` when the bank supports digest-based reuse.
5. Use `--force` only for reviewed source/boundary changes.
6. Rebuild classification; the manual overlay will be reapplied.
7. Rebuild runtime JSON and run the full bank validator.
8. Compare counts, IDs, asset references, and hashes before copying into PastPaperPrep.
9. Upload only after local validation passes.

Atomic writes and digest checks make most stages resumable. A partial output is not a valid bank merely because the script produced some files.

## Adding a new bank

Do not start by editing the Next.js UI. First create a source repository with:

- `data/source-manifest.json`;
- ignored `data/raw/` and extraction directories;
- deterministic paper/question ID rules;
- safe acquisition with host allow-listing and path containment;
- source-faithful crop generation;
- transcript extraction;
- official, versioned taxonomy;
- durable manual-review overlay;
- fail-closed runtime builder and validator;
- tests for known layout and classification edge cases.

Only after the bank validates independently should you add its slug/config to PastPaperPrep, import its normalized JSON, upload assets under a new Storage prefix, add product entitlements, and update the reviewed free-year policy and access tests.

Two picker checks apply to every bank, new ones included:

- `src/lib/bank-picker-parity.test.ts` builds each bank's topic and subtopic picker from the public bank index (what the bank page loads) and from the full data, and fails if they differ. Picker logic must not depend on fields the index drops (`courseEra`, provenance, secondary subtopics).
- When a bank spans a syllabus change and older papers keep their old subtopic names, add it to `src/lib/earlier-syllabus.ts`: the first exam year of the current syllabus, and for each old name the current subtopics that cover the same skills (or `"removed"` / `"none"`). The bank page then lists old names under "Earlier syllabus" with "Now: …" links, and the test fails if a shown old name is unmapped or points at a name the bank doesn't have.

## AI banks (added August 2026)

The AI SL and AI HL banks reuse the IB-HL pipeline end to end. Working copies:
`git@github.com:Saksham106/ib-maths-ai-hl-topic-practice.git` and
`git@github.com:Saksham106/ib-maths-ai-sl-topic-practice.git`.

Coverage decisions made during the build:

- Sessions: May + November 2021–2025, every paper with its official markscheme.
- The extra May-2023 time-zone papers ("More Papers M23") have no official markschemes and are excluded.
- May 2026 AI papers exist as scans without official markschemes; they follow the 2026 independent-solution
  policy only if a reviewed reconstruction is prepared first. They are not in the current corpus.
- Taxonomy: five guide topics; SL carries the SL subtopic vocabulary, HL adds the AHL-only extensions
  (graph theory, Markov chains, complex numbers, matrices/eigenvalues, Poisson, further calculus,
  differential equations). Both live in `data/classification-taxonomy.json` per repo and mirror into
  `src/lib/taxonomy.ts` in the application.
- Classification: rule pass plus a durable manual-review overlay (118 HL / 159 SL records) applied on
  every rebuild. Confidence is fail-closed; unresolved records block `build_data`.

Pipeline commands match "#### IB HL" above, run inside each AI repository.

### AI bank release state

- Private assets were uploaded and verified under `ib-ai-hl/` and `ib-ai-sl/`.
- Migration `20260826220000_add_ib_maths_ai_banks.sql` was applied and read back in production.
- `bundle_all` covers both banks; separate Stripe prices are unnecessary unless individual-bank sales are introduced later.
- Verified counts: AI HL 48 papers / 409 questions / 1,353 assets; AI SL 38 papers / 334 questions / 1,002 assets.

## IB Economics HL/SL May 2026 addition (October 2026)

26 official May 2026 questions (HL 17, SL 15) are appended to the production Economics runtime (HL 128 / 49 papers, SL 104 / 38) with no env flag. The 2021-2025 rows, papers and asset entries stay a byte-identical prefix (`node scripts/verify-ib-economics-2026-may-addition.mjs`); the 287 new crops were uploaded create-only and read back, and `ib-economics-storage-release-receipt-with-2026-may.json` is the combined verified receipt. Rights are user-attested (2026-10-15). The 20 PDFs are planned only until published and verified. Details and receipts: `docs/ib-economics-2026-may-official-papers.md`. Source lane: `ib-economics-topic-practice` branch `feat/may-2026-official` (`scripts/may_2026_lane.py`, `may_2026_tagging.py`, `build_may_2026_site_data.py`).

## Cambridge IGCSE Mathematics 0580 Core 2026 addition (October 2026)

The 0580 bank serves 225 papers / 4,174 questions / 8,348 WebPs: the historical 217 papers / 3,967 questions (Extended 2016–2026 plus Core 2021–2025) and 8 Core 2026 papers / 207 questions (February/March 12 and 32; May/June 11, 12, 13, 31, 32 and 33; 80 marks each). Do not copy the source `site/data/questions.json` over `src/data/raw/igcse.json`: 22 Extended rows and `extendedRuntimeSha256` carry app-side corrections. Import only `route == "Core"` rows and papers for the new year, as the 2021–2025 Core import did.

The 3,967-row bank is a frozen historical baseline (SHA-256 `74f919b5…`): the section overlay v3/v4 inputs, legacy filter seal, public baseline, calibrated model overlay, classification-v2 release and print geometry stay pinned to it. The 207 rows and 8 papers were inserted verbatim from source branch `feat/2026-core-acquisition` (`c4fc802`) at the existing within-year position: after the Extended February/March papers and before `0580-2026-june-21`. The header gains `coreClassificationArtifacts`, which lists both Core lanes. `coreClassificationArtifact` and `coreClassificationSha256` are unchanged and still name the 2021–2025 Jev lane.

Jev could not run for 2026 (TypeSafe HTTP 402). The rows carry the source's manual two-pass review, a first pass, a blind second pass and written adjudication, labelled `manual-two-pass-review-v1` with `reviewStatus: manually-classified-mvp`. Never relabel them as Jev. `src/lib/igcse-0580-core-release.test.ts` requires Jev `jev-1.13.0` for 2021–2025 and the manual provenance for exactly the 207 pinned 2026 IDs.

- Receipt: `docs/igcse-0580-2026-core-addition.json` (base/merged hashes, insertion position, header addition, row and crop hashes). `src/lib/igcse-0580-additions.mjs` splits the merged bank back to the base: `reconstruct0580BaseText` byte for byte, `split0580Raw` by semantic hash. The historical tests run on that base plus "exactly these 207 rows". `python3 scripts/verify-0580-2026-core-merge.py [--base-ref origin/main]` proves every historical row, paper and header value is unchanged and in order, and that removing the additions reproduces the old file's bytes.
- Numbered statements: `docs/0580-2026-core-addition-sections-v4.json` holds part-level QP/MS evidence against the official Core statements (model review of the original crops, corroborated by the source classification and adjudications). It is not independent gold. `python3 scripts/build-0580-direct-source-v4.py [--check]` appends it to `src/data/igcse-0580-section-retrieval-v3.json` without changing any historical row or the v4 report. Links show as `source_image_model_0580_v4`. 205 rows are linked (282 links). `0580-2026-june-12-q4` and `0580-2026-march-32-q2` (estimate an irregular area by counting squares; no Core statement) stay unresolved and keep topic/legacy retrieval only.
- Print geometry: `node scripts/build-print-geometry-0580-addition.mjs --source <source worktree> [--check]` writes `src/data/print-geometry-0580-2026-core.json`. It also re-derives `src/data/print-geometry-0580.json` exactly from the same worktree.
- Receipt and dry-run upload plan: `npx tsx scripts/build-0580-2026-core-addition-receipt.mts --source <source worktree> [--check]`.
- `node scripts/reconcile-0580-sections-v3.mjs` reconciles the reconstructed base and still reproduces `docs/0580-section-reconciliation-v3.json` byte for byte.

The 414 premium WebPs (`igcse/core-questions/0580-2026-*.webp`, `igcse/core-markschemes/0580-2026-*.webp`) were **uploaded and read back on 13 October 2026** (`docs/2026-paper-gaps-r2-upload-receipt.md`). `docs/igcse-0580-2026-core-r2-upload-plan.json` lists every key, source path, SHA-256, MD5 and size, and is marked executed only because the committed readback log verifies each object. 2026 is not an igcse free year, so nothing went to Supabase. `npm run r2:sync` resolves igcse files from the sibling main source checkout (`igcse-0580-topic-practice/site`), which now includes the Core 2026 branch. The whole-paper archive (`src/data/paper-archives/igcse.json`) is unchanged, so the eight Core 2026 papers do not appear under Full past papers until a separate whole-paper release.

## Cambridge IGCSE Economics 0455 2026 addition (October 2026)

0455 is a gated release bank (`src/data/production/igcse-economics-0455.json`, served only through the `getIGCSERuntimeArtifact` release gate). It is not a raw bank, so the table above does not list it and the copy-`questions.json` flow does not apply. The candidate holds 106 papers / 1,862 questions / 4,548 private WebPs: the finalized 2019–2025 release (98 papers / 1,723 questions / 4,200 objects, verified readback) plus 8 papers / 139 questions for 2026 (February/March 12 and 22; May/June 11, 12, 13, 21, 22 and 23). `0455-2026-s-11-q26` was officially removed by Cambridge (printed key: removed, mark 0). It is segmented and audited in the source but never served.

The 2019–2025 rows are a frozen baseline: the finalized, Jev-corrected runtime (git blob `4c9bb0b7…`, runtime `585200ac…`, content `1ebc3138…`). They stay byte-identical, in order, and `production`/`classified`. Do not rebuild them with the historical generator path. It still reproduces the original candidate `629eb2cd…` (`--check-historical`), but not the Jev corrections or the finalized states. The 2026 rows label against the 2023_2025 registry: Cambridge's single-year 2026 syllabus has unchanged content (source `research/extension-2026/era-decision-2026.json`). They carry `classificationVersion: economics0455_extension_2026`, the source's blind-census confidence, and `source_paired_review_completed_pending_release` until finalization.

- Regenerate: `ECON0455_SOURCE_ROOT=<source worktree> node scripts/generate-igcse-economics-0455-runtime.mjs [--check]`. It writes the minified runtime and the private index from the baseline plus the 2026 lane (source `feat/2026-acquisition`, `0b7c8e3`; receipt `1a2f1de4…`).
- Prove the pure insertion: `node scripts/verify-0455-2026-addition.mjs`.
- Receipt and dry-run upload plan: `PASTPAPERPREP_IGCSE_ECONOMICS_SOURCE_ROOT=<source worktree> node scripts/build-0455-2026-addition-receipt.mjs [--check]` writes `docs/igcse-economics-0455-2026-addition.json` and `docs/igcse-economics-0455-2026-r2-upload-plan.json`.
- Pins: `src/lib/igcse-runtime.ts` (counts, candidate `c54a9b4c…`, `assert0455Extension2026`), `RELEASE_BANKS` and the 2026 cohort in `scripts/igcse-release.mjs` / `scripts/generate-igcse-release.mjs`, and `src/lib/catalog.ts`.

**Release (done 13 October 2026).** With owner approval, the 348 new objects were uploaded create-only and read back (`docs/2026-paper-gaps-r2-upload-receipt.md`) under the existing `igcse-economics-0455/releases/combined-2019-2025-e82f835aa7d/` prefix, so the 4,200 verified objects were not re-uploaded. `data/storage/igcse-economics-0455.manifest.json` now holds all 4,548 objects, and its `verified_readback` receipt combines the earlier verified receipt with the readback log. `--finalize` sealed runtime `8f173933…`: the 139 2026 rows are `production`/`classified`, and `assert0455Extension2026` pins the finalized content, manifest and receipt seals. `node scripts/igcse-2026-release-finalization.mjs` proves the receipt and that the committed runtime is exactly `finalizeRelease()` over the candidate; the candidate itself (`c54a9b4c…`) is reconstructed exactly for the candidate-state tests and `--check` tooling. `npm run r2:sync` does not handle 0455. A later reviewed addition goes through `scripts/igcse-release.mjs --upload` and `generate-igcse-release.mjs --finalize` (or an equivalent create-only upload with a receipt the same proof accepts). The whole-paper archive (`src/data/paper-archives/igcse-economics-0455.json`) is unchanged, so the 2026 papers do not appear under Full past papers until a separate whole-paper release.

## Cambridge IGCSE Biology 0610 May/June 2026 addition (October 2026)

0610 is a gated release bank (`src/data/production/igcse-biology-0610.json`, served only through the `getIGCSERuntimeArtifact` release gate), like 0455. The candidate holds 316 papers / 5,211 questions / 14,733 private WebPs: the finalized 4,913-row release (298 papers / 13,953 objects, verified readback: 2021–2025 from the official-rebuild path, 2019, 2020 and February/March 2026 from the extension importer) plus 18 May/June 2026 papers / 298 questions (components 11–13, 21–23, 31–33, 41–43, 51–53, 61–63; 240 one-mark MCQs, 58 structured). The 2026 rows are on the 2026–28 syllabus (`courseEra: 2026_2028`, routed through the 2023_2025 registry, which has the same 61 addresses). `0610-2026-s-43-q5` serves 15 marks: the mark scheme withdraws 5(a) [3] but the question paper prints it and [Total: 15], and the QP wins as for `0610-2019-s-31` (owner-approved; recorded in `extension2026MayJune.paperException`).

Material secondaries: the extension importer used to drop `classification.final.material_secondaries`. It now maps them as the official-rebuild path maps 2021–2025 secondaries (`scripts/data/0610-secondary-topics-decision.md`). The 200 finalized extension rows that carry them were resealed metadata-only first (`node scripts/reseal-biology-0610-secondaries.mjs --check`, proof `node scripts/verify-0610-secondary-topics-repair.mjs`): five secondary/subtopic fields change, no asset or key changes, the storage manifest and receipt stay the verified pair, and `runtimeArtifact.secondaryTopicsRepair` chains after the Pollution repair. 46 of the 298 new rows carry secondaries (36 before the PR #282 re-check, which added single-mark parts that wholly assess another subtopic, e.g. `0610-2026-s-42-q4` now also lists 4.1, 13.1, 7.4 and 14.3).

The finalized 4,913 rows are a frozen baseline: main's finalized file (`0a0b224`) plus that reseal (runtime `b93df7a1…`, content `b72e0246…`). They stay byte-identical, in order, and `production`/`classified`. The 298 rows are `authorized_production_candidate` / `candidate_not_approved` until finalization. Do not rerun the historical importer path for the live file. `--check-historical` still reproduces the original candidate `9e97cd0c…`, and `scripts/generate-igcse-biology-0610-production.mjs` (the 2021–2025 overlay) is historical and keeps its 4,913-row guard.

- Regenerate: `PASTPAPERPREP_IGCSE_BIOLOGY_SOURCE_ROOT=<source worktree> node scripts/generate-igcse-biology-0610-extension-candidate.mjs [--check]`. It writes the pretty-printed runtime and the private index from the baseline plus the May/June lane (source `feat/2026-may-june-acquisition` = source `main`, `fce6f05d`; assembly `1676df5b…`, receipt `2351a01d…`, crops from the assembly's `segmentation_lane`, `data/segmentation/full-extension-2026-mj`). Every crop is re-hashed against the assembly.
- Prove the pure insertion: `node scripts/verify-0610-2026-mj-addition.mjs [--base-ref <ref>]`.
- Receipt and dry-run upload plan: `PASTPAPERPREP_IGCSE_BIOLOGY_SOURCE_ROOT=<source worktree> node scripts/build-0610-2026-mj-addition-receipt.mjs [--check]` writes `docs/igcse-biology-0610-2026-mj-addition.json` and `docs/igcse-biology-0610-2026-mj-r2-upload-plan.json`.
- Pins: `src/lib/igcse-runtime.ts` (counts, candidate `3f2ec8f2…`, source candidate `c2dcc1d7…`, `assert0610Extension2026MayJune`, the prefix-aware Pollution and secondaries asserts), `RELEASE_BANKS` and `BIOLOGY_COHORTS` in `scripts/igcse-release.mjs`, the cohorts in `scripts/generate-igcse-release.mjs` (2021–2025 3,441 and extension 1,472 stay finalized; May/June 298 `eb34baa1…`; whole extension 1,770 `f257b8f0…`), and `src/lib/catalog.ts`. The free year stays 2021.

**Release (done 13 October 2026).** With owner approval, the 780 new objects (443 QP, 337 MS; 11,990,894 bytes) were uploaded create-only and read back (`docs/2026-paper-gaps-r2-upload-receipt.md`) under the existing `igcse-biology-0610/releases/combined4913-v1-9e97cd0c0455/` prefix, so the 13,953 verified objects were not re-uploaded. `data/storage/igcse-biology-0610.manifest.json` now holds all 14,733 objects, and its `verified_readback` receipt combines the earlier verified receipt with the readback log. `--finalize` sealed runtime `d27b4dbb…` (written minified, as `--finalize` does): the 298 May/June rows are `production`/`classified`, and `assert0610Extension2026MayJune` pins the finalized content, manifest and receipt seals. The Pollution and secondaries checks still pin the 4,913-row prefix and the storage pair the addition recorded. `node scripts/igcse-2026-release-finalization.mjs` proves the receipt and that the committed runtime is exactly `finalizeRelease()` over the candidate. The candidate itself (`d2c34543…`, pretty-printed) is reconstructed exactly for the candidate-state tests and for `--check` in the generator, verifier and receipt builder. The historical verified manifest/receipt pair is read from main (`0a0b224`). `npm run r2:sync` does not handle 0610. The whole-paper archive (`src/data/paper-archives/igcse-biology-0610.json`) is unchanged, so the May/June papers do not appear under Full past papers until a separate whole-paper release.

**PR #282 repair (owner-approved, 14 October 2026 UTC).** The review found that the written/practical mark-scheme crops were whole-page bands, so 21 questions' crops also showed a neighbour's rows (e.g. `0610-2026-s-42-q4` opened with 3(b)), and that `0610-2026-s-42-q4` lacked secondaries. The source lane now re-cuts shared pages at the printed question boundary (`ms_question_row_ownership` overrides, `docs/extension-2026-mj-content-pipeline.md` in the source repo). The 24 re-cut crops get content-addressed names, so they are new object keys. They were uploaded create-only and read back (`docs/igcse-biology-0610-2026-mj-ms-ownership-r2-upload-plan.json`, `docs/2026-0610-ms-ownership-r2-upload-log.jsonl`). The 24 objects they replace drop out of the manifest and stay in the bucket, unreferenced; deleting them needs owner approval. The candidate was rebuilt (`3f2ec8f2…`), the receipt was composed over the previous verified receipt (14,709 carried byte-identical, 24 new), and `--finalize` sealed runtime `495712c9…` (content `6606b21c…`, manifest `651baec5…`, receipt `155a454e…`). The 4,913 earlier rows, the 13,953 earlier objects and the private-index prefix are unchanged (`node scripts/verify-0610-2026-mj-addition.mjs`). `scripts/igcse-2026-release-finalization.mjs` rebuilds the first verified release of the addition (`d2c34543…`, manifest `5dfe4e11…`, receipt `001e9d9d…`) byte-exactly from main's pair and the first log, then checks the repair chain on top.

**Historical crop repair (owner-approved, 14 October 2026).** The finalized 4,913 rows had three crop problems. On 2021–2025 written rows, shared-page mark-scheme bands showed a neighbour's rows. The 2019, 2020 and February/March 2026 written rows served one-line mark-scheme slivers. Twenty questions were cut off before their last parts. The same source method as PR #282 fixed all three, using reviewed ledgers in the source repo. The fix is delivered as a reviewed overlay, `src/data/reviewed-biology-historical-crop-repairs.json`, applied in `normalizeQuestion`, so the finalized runtime, its storage pair and every seal stay byte-identical. It covers 425 questions: 419 mark-scheme lists, 21 question-paper lists, and one mark, `0610-2019-s-31-q3` (4 → 10, the printed `[Total: 10]`). The 626 new objects were uploaded create-only and read back. The PR #292 review restored `0610-2019-w-63-q1` MS page 4, whose `Question | Mark scheme` header the source lane did not recognise. That added one object. Receipt: `docs/0610-historical-crops-repair.md`. Rebuild with `PASTPAPERPREP_IGCSE_BIOLOGY_SOURCE_ROOT=<source> node scripts/build-0610-historical-crop-repairs.mjs [--check]`.

## Cambridge IGCSE Additional Mathematics 0606 (added August 2026)

The 0606 bank covers 147 verified question-paper/mark-scheme pairs: 2016–2025, June 2026 components 11, 12, 13, 21, and 22, and February/March 2026 components 12 and 22. June 2026 component 23 is explicitly excluded because an official mark scheme was unavailable; do not publish a question-paper-only record.

The bank contains 1,656 questions and 3,312 question/mark-scheme WebPs. Crop generation uses reviewed per-paper overrides only where the PDF text layer cannot reliably expose top-level question or mark-scheme boundaries. A forced deterministic rebuild must reproduce the complete manifests and pass bounded visual samples before release.

### February/March 2026 addition (October 2026)

The 1,633-row bank above is a frozen historical baseline: the production target, consensus reconciliation, legacy filter seal, direct-source v4 bundle and offline ledger stay pinned to its SHA-256 (`4d385d4e…`). The 23 Feb/March 2026 rows (components 12 and 22, 80 marks each) are a separate reviewed addition, inserted verbatim from the source repository's `site/data/app-additions/igcse-additional-2026-march.json` before `0606-2026-june-11-q1` (papers after `0606-2026-june-22`). They keep the delivered `reviewStatus: source-structured-draft`. Their `accessibleText` (the screen-reader transcript) is the one exception to "verbatim": the delivered text is PDF extraction with flattened maths and barcode control characters, so the app serves reviewed transcriptions read from the question crops instead (`docs/igcse-0606-2026-march-transcripts.json`, bound to each delivered text hash and crop hash). That overlay supersedes the source text; the source repository's file is unchanged and still hash-pinned.

- Receipt: `docs/igcse-0606-2026-march-addition.json` (base/merged hashes, row hashes, per-row text and crop hashes). `src/lib/igcse-0606-additions.mjs` splits the merged bank back to the pinned base, and the historical tests run against that base.
- Numbered statements: `docs/0606-2026-march-addition-sections-v4.json` (part-level QP/MS evidence, model review corroborated by the source adjudications); `python3 scripts/build-0606-direct-source-v4.py [--check]` appends it to `src/data/igcse-0606-section-retrieval-v3.json` without changing any historical row. `0606-2026-march-12-q10` uses a reviewed current-era topic projection (see `docs/igcse-0606-current-era-review.md`).
- Print geometry: `node scripts/build-print-geometry-0606-addition.mjs --source <source worktree> [--check]` writes `src/data/print-geometry-0606-2026-march.json`; `--validate-sidecar` re-derives all 1,633 historical pairs exactly.
- Offline ledger: `node scripts/0606-offline-reconciliation.mjs`.
- Receipt, served rows and upload plan: `npx tsx scripts/build-0606-2026-march-addition-receipt.mts --source <source worktree> [--check]`. Without `--check` it applies the transcript overlay to the 23 rows in `src/data/raw/igcse-additional.json` (historical rows untouched); after changing a transcript run it, then `python3 scripts/build-0606-direct-source-v4.py` and `node scripts/0606-offline-reconciliation.mjs` (input fingerprints and the merged hash), then `--check`.

The 46 premium WebPs were **uploaded and read back on 13 October 2026** (`docs/2026-paper-gaps-r2-upload-receipt.md`). `docs/igcse-0606-2026-march-r2-upload-plan.json` lists every key, source path, SHA-256, MD5 and size, and is marked executed only because the committed readback log verifies each object. The sibling main source checkout now includes the March branch, so `npm run r2:sync` resolves these files. The whole-paper archive (`src/data/paper-archives/igcse-additional.json`) still lists the 145 historical papers, so the two March papers do not appear under Full past papers until a separate whole-paper release.

Production assets were uploaded and hash-verified under `igcse-additional/questions/` and
`igcse-additional/markschemes/`. Migration `20260826230000_add_igcse_additional_bank.sql`
was applied and read back in production; replay updates the product name without reactivating
a bank that an operator deliberately disabled.

The controlled primary taxonomy is the normalized union of the official [2017–2019](https://www.cambridgeinternational.org/images/203403-2017-2019-syllabus.pdf), [2020–2022](https://www.cambridgeinternational.org/Images/414438-2020-2022-syllabus.pdf), and [2025–2027](https://www.cambridgeinternational.org/Images/662470-2025-2027-syllabus.pdf) Cambridge syllabuses because the bank spans multiple syllabus revisions. It contains: Set language and notation; Functions; Quadratic functions; Indices and surds; Factors of polynomials; Equations, inequalities and graphs; Simultaneous equations; Logarithmic and exponential functions; Straight-line graphs; Coordinate geometry of the circle; Circular measure; Trigonometry; Permutations and combinations; Series (including the historical Binomial expansions topic); Vectors in two dimensions; Matrices; and Calculus (historically Differentiation and integration). Do not force older set, surd, or matrix questions into the current-only taxonomy, and do not substitute the broader 0580 taxonomy. Unresolved classifications block the runtime build.

## Open-source tools worth using

The existing custom pipeline already solves the important domain-specific work: exact exam-question boundaries, mark-scheme ownership, deterministic IDs, syllabus classification, manual review, and fail-closed validation. Do not replace it with a generic document-AI stack for novelty.

| Repository | Best use here | Decision |
| --- | --- | --- |
| [PyMuPDF](https://github.com/pymupdf/PyMuPDF) | Fast PDF text geometry, page rendering, clipping, and block/word coordinates | **Keep as the core parser/renderer.** Review its AGPL/commercial licensing before distributing ingestion tooling outside the private operator workflow. |
| [OCRmyPDF](https://github.com/ocrmypdf/OCRmyPDF) | Add a searchable Tesseract text layer to genuinely scanned PDFs | **Adopt as an optional pre-processing fallback**, not for clean born-digital papers. MPL-2.0. |
| [PaddleOCR](https://github.com/PaddlePaddle/PaddleOCR) | OCR/layout recovery for damaged scans and difficult multilingual pages | **Spike on known failures only.** Apache-2.0; heavier and more likely than geometry-based extraction to alter math. |
| [Marker](https://github.com/datalab-to/marker) | PDF-to-Markdown/JSON extraction for transcript comparison | **Useful as a secondary cross-check**, never as the authoritative question renderer. Apache-2.0. |
| [Docling](https://github.com/docling-project/docling) | Structured document conversion and layout inspection | **Optional evaluation tool** for future mixed document sources. MIT; unnecessary for the current clean exam corpus. |
| [HURIDOCS PDF Document Layout Analysis](https://github.com/huridocs/pdf-document-layout-analysis) | Dockerized page-region segmentation and formula/table extraction | **Do not add now.** It may help a future hostile-layout corpus, but it is infrastructure-heavy compared with the current deterministic scripts. Apache-2.0. |
| [MinerU](https://github.com/opendatalab/MinerU) | Broad PDF-to-structured-data experimentation | **Hold.** Its GitHub license metadata is not explicit enough for casual adoption, and the stack is overkill for this workflow. |

The right near-term improvement is **OCRmyPDF as a bounded fallback plus a regression corpus of malformed scans**. Everything else should earn adoption by outperforming the current pipeline on known failures without changing crop ownership, math fidelity, or deterministic output.

## Known failure modes

- A keyword classifier matched `sin` inside `using`, massively over-labelling trigonometry. Use mathematical boundaries and regression tests.
- Generated summaries were presented as the question itself. Keep source images primary.
- A malformed PDF text layer hid a question heading. Add a reviewed per-paper boundary override.
- A question continued onto another page and the next heading captured its tail. Validate physical reading order and continuation ownership.
- A generic mark-scheme instruction page looked like question rows. Start only after the real criteria table/complete sequence.
- Candidate handwriting appeared in a 2026 scan. Clean/reconstruct only with explicit labelling and review.
- An upload rerun found duplicate object keys and skipped them. Verify replacements instead of trusting the progress counter.
- Classifications looked complete but used stale or partial IDs. Require exact manifest/runtime ID equality.

## What not to do

- Do not scrape and publish whatever a listing page currently returns.
- Do not use OCR/LLM text as the visual source of truth for equations.
- Do not let an LLM assign unrestricted labels.
- Do not bury ambiguous classifications under a default topic.
- Do not commit raw PDFs or secrets.
- Do not upload browser-supplied paths.
- Do not weaken global validation to accommodate one broken paper.
- Do not adopt a large document-AI platform until a measured failure case justifies it.
