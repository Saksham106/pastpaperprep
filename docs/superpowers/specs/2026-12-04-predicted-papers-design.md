# 2027 predicted papers: design

Date: 2026-12-04. Status: **approved by the owner 2026-12-04** (design + both mockups). Mockups: `docs/superpowers/mockups/predicted-papers/subject.html` and `paper.html`. Terms check: `2026-12-04-ib-ai-terms-check.md`.

## Why

Rivals sell 2027 "predicted" or mock papers: Pastopic ($10 per pack, 3 mocks + worked solutions), PapaCambridge guess papers, PMT, TutorChase, RevisionDojo, IB Math Revision ("Prediction Papers"), Exam-Mate. Search demand peaks February to May, and mock season starts in January. We have what they lack: a tagged bank with official mark schemes and per-paper topic frequency. "Predicted papers" is the name students and teachers search for, so we use that exact name.

**Quality is the product.** A wrong mark scheme or an impossible question costs more trust than the feature earns.

## Goals

- Full-length, original, AI-written papers for May/June 2027 (IB: May 2027), in the real paper's style, length and mark allocation.
- Every question has a Cambridge/IB-style mark scheme (M1/A1/B1…), a worked solution, and an independent solve by a second model that agrees with the mark scheme.
- Paper totals, durations and calculator rules come from the cited syllabus table (`data/paper-archives/assessment-structure.json`), never guessed.
- Sit the paper on-site with a timer and self-marking, or download a PDF.
- A free sample per subject that is indexable and needs no sign-up.

## Non-goals (this pilot)

- Core tier 0580, other 9709 papers, IB Maths HL Paper 3, IB Maths AI, sciences. Later rounds reuse the pipeline.
- Grade predictions or boundaries for predicted papers. We may show the real paper's latest published thresholds as a rough guide only, labelled as such.
- Saving scores to Supabase. The practice-results session is building score storage; v1 keeps attempts in the browser and joins that work later.

## Anti-goals

- Any wording that suggests leaked or official papers. Footer line on every page: "Practice papers based on past-paper patterns. Not the real 2027 papers. Not made or endorsed by Cambridge / the IB."
- Near-copies of real questions (same numbers or same context).
- Clutter. The pages follow the mockups: plain lists, one primary action.

## Scope (owner decisions, 2026-12-04)

| Subject | Papers | Sets | Free sample |
|---|---|---|---|
| IGCSE Maths 0580 Extended | Paper 2 (non-calc, 2 h, 100), Paper 4 (calc, 2 h, 100) | A, B, C | Paper 2 Set A |
| A Level Maths 9709 | Paper 1 (1 h 50, 75), Paper 3 (1 h 50, 75) | A, B, C | Paper 1 Set A |
| IB Maths AA HL | Paper 1 (no calc, 2 h, 110), Paper 2 (calc, 2 h, 110) | A, B, C | Paper 1 Set A |
| IB Maths AA SL | Paper 1 (no calc, 1 h 30, 80), Paper 2 (calc, 1 h 30, 80) | A, B, C | Paper 1 Set A |

24 papers. Durations and marks above are from the cited table: 0580 2025–2027 (source 5, p. 9), 9709 2026–2027 (source 65, pp. 14–15), IB 2021–2026 entries. **IB 2027 entries must be added from the current guide with citations before IB generation** (the builder fails without exactly one entry).

- **IB is in** (owner, 2026-12-04: "I give IB material as a query to generative AI, it's fine"). The IB's site bans IB material "as a query… with any generative AI tool" without written permission from ai@ibo.org (verified in a browser 2026-12-04, see terms check). The owner has accepted that risk; recorded here so it is a known decision.
- **Free/paid:** one free paper per subject (4 total). The rest unlock with any plan covering that bank (one bank, Build Your Plan, All Access, Lifetime, and the exam pass when it ships). No new Stripe product.
- **Location:** own hub. `/predicted-papers`, `/predicted-papers/<subject>`, `/predicted-papers/<subject>/<paper>-set-<x>` (e.g. `/predicted-papers/igcse-maths-0580/paper-2-set-a`).
- **Exemplars:** at least 10 real past questions with their official mark schemes per question written (owner: "at least 10").

## Approaches considered (generation)

1. **Blueprint first, then question by question, then verify (chosen).** A script turns real-paper data into a blueprint for each set (slots with topic, marks, position); the writer fills each slot from 10+ exemplars; a second model solves blind; checks gate the result. Most control over marks, topics and correctness; costs more model calls.
2. **Whole paper in one prompt.** Cheapest and reads naturally, but totals drift, topics repeat and errors hide among 25 questions. Rejected.
3. **Code-generated templates with random numbers.** Always correct arithmetic, but stilted and can't cover proofs, geometry reasoning or IB Section B. Rejected; we only use code for checking and diagrams.

## Generation pipeline

All in a new script folder `scripts/predicted-papers/` plus a run folder outside Git for intermediate files (`research/predicted-papers/<run>/`, ignored). Runs as one Workflow at a time; writer and checker agents get small inputs.

1. **Blueprint (deterministic, `blueprint.mjs`).** Inputs: the bank's questions for that paper number in the current syllabus era (0580 2025+; 9709 2020-era papers, prefer 2023+; IB 2021+), only complete inventories (`completeInventory`). Outputs per paper number:
   - question-count range, marks per position (short items first on 0580 P2 and IB Section A, long structured questions later), section split for IB (Section A / B marks from real papers),
   - frequency per **subtopic** (main topics saturate on 0580: all nine appear in nearly every paper), share of papers and average marks,
   - for each set, a slot list whose marks sum exactly to the syllabus total. Topics in ≥80% of papers appear in every set; the rest are weighted by frequency; sets A/B/C cover different subtopics where possible, so the three together cover the most frequent ones. Seeded and reproducible.
2. **Exemplars.** For each slot: 10+ real questions from the same subtopic and a similar mark size (widen to the main topic, then to the other papers of the same syllabus, if fewer than 10). Each exemplar = question text (`accessibleText` / `summary`), question crop and mark-scheme crop (local files, never committed), or IB `markschemeTranscript` where present.
3. **Writer (Opus).** Per slot, writes structured JSON: stem and parts, marks per part, answer-line type, optional diagram spec, mark scheme rows (answer, marks, partial-mark guidance using the board's codes: 0580 B/M/A + SC and "oe", 9709 M1/A1/B1/DM1 with "AG", IB M1/A1/R1/AG/(M1)), and a worked solution. Rules: new numbers, contexts and wording; same command words and difficulty as the exemplars; answers "nice" where the real papers are (non-calculator papers must be solvable by hand).
4. **Diagrams from code.** Geometry, graphs, grids, Venn diagrams, histograms and cumulative-frequency curves are drawn as SVG from the writer's spec by a small renderer (exact measurements, "NOT TO SCALE" where the board uses it). Graph-paper questions get a printed grid. The rendered image goes to the solver, so a diagram that doesn't match the text fails the solve.
5. **Independent solve (second model, blind).** A different model from the writer (Fable 5.2; fall back to Sonnet 5.5) sees only the question and diagram image, solves it, and returns final answers per part. Where the answer is computable, a Python/SymPy check runs as well.
6. **Agreement gate.** Every part's final answer must match the mark scheme within the paper's accuracy rule (0580: 3 sf unless stated, angles 1 dp; 9709: 3 sf, angles 1 dp; IB: 3 sf unless stated). On mismatch the writer sees the solver's working and either fixes the question or mark scheme; a fresh blind solve then runs again. Two failed rounds → the slot is regenerated; a third failure goes on a review list for the owner.
7. **Mark-scheme audit (Sonnet).** Marks in the scheme equal the printed marks per part; method/accuracy dependencies make sense; answer-only routes get the right marks; "show that" answers are given; non-calculator questions need no calculator.
8. **Originality check (script).** Compare each question against the whole bank: word 5-gram overlap and shared number sets. Anything above threshold is rewritten.
9. **Paper check (script).** Total equals the syllabus maximum; question count within the real range; duration and calculator rule from the table; topic coverage report. The paper's JSON records the blueprint seed, models and check results (a receipt).
10. **Owner review.** The first sample paper goes to the owner before the other 23 are generated.

### Study how each paper is written first (owner, 2026-12-04)

Before any paper number is generated, `scripts/predicted-papers/blueprint-report.mts` writes an owner-readable blueprint from the tagged bank (`src/lib/predicted-papers/paper-report.ts`). First one: `docs/superpowers/predicted-papers-sample/0580-paper-4-blueprint.md`.

| Owner asked for | Where it is |
|---|---|
| Question count, marks per question, total from the syllabus | Report "How the real papers are written"; total and duration from `assessment-structure.json` |
| Topic mix, frequency, which topics are "due" | Report topic table: share of papers since 2017 and in the current syllabus, last seen, "due" (in ≥50% of papers, missing from the latest series) |
| Part structure, difficulty curve | Parts per question; mean marks and parts by position band. Slot marks follow a real paper position by position, so the curve is kept |
| Command words, diagram/graph frequency | Command-word shares; share of questions with a diagram, grid, graph or table, overall and by band |
| Mark-scheme conventions | Board codes in the report; the audit opens at least 3 official scheme images per question |
| Only current-syllabus topics | Slots come only from current-syllabus papers (0580 2025+); older papers count only for subtopics still set |
| Real past questions per slot as style examples | 10+ per slot (owner asked for at least 10, above the 3–5 first suggested), with official mark-scheme crops |
| One new question per slot, new numbers and contexts | Writer brief; the originality check rejects reused wording or number sets |
| Originality, blind solve, syllabus and difficulty checks | Gate: originality + blind solve + audit (automated). Syllabus: slot subtopic must be in the current-syllabus list. Difficulty: the audit checks fit to position and marks. Both of those become explicit gate fields in plan 2 |
| Whole-paper examiner review against real papers | After assembly, one reviewer reads the whole paper beside its template paper: coverage, curve, repetition, length. Done by hand for the 0580 P2 sample; an agent step in plan 2 |
| Score predictions after the 2027 papers | Plan 2 follow-up: tag the May/June 2027 papers, compare with our slots (subtopic hit rate per paper), adjust weights |

Planner rule added after the first blueprint: a topic set in at least 80% of papers always gets a slot, even when it is spread over subtopics that are each rarer. It swaps out the weakest repeated non-core slot. Plans that already cover every such topic are unchanged (the 0580 P2 Set A sample is unchanged).

Pacing: ~24 papers × ~20 questions ≈ 500 questions, each with write, solve and audit. Run one subject at a time to stay inside the usage cap.

## Data

- One JSON per paper: `src/data/predicted-papers/<subject>/<paper>-set-<x>.json` with `meta` (subject, paper, set, session "May/June 2027", duration, max marks, calculator, source citation id), `questions[]` (number, parts with LaTeX-in-text, marks, answer type, diagram SVG path, `markScheme[]`, `workedSolution`, `topic`, `subtopic`), and `receipt` (seed, models, gate results).
- Diagrams as SVG files next to the JSON.
- PDFs (question paper + mark scheme) generated from the same JSON by script.
- **Storage (owner, 2026-12-04):** free samples are committed in the repo. The 20 paid papers (JSON + SVG + PDFs) live in **private R2** and are loaded on the server only after the access check. The upload at release needs the owner's OK.

## Site

- **Hub** `/predicted-papers`: one card per subject. Linked from the header ("Predicted papers"), each bank page, and that subject's `/past-papers` library.
- **Subject page** (mockup 1): papers grouped by paper number, a card per set (Free / With your plan), best score from this browser, "What Paper 2 usually tests" list from `topicFrequency`, a four-line "How these are made", the disclaimer.
- **Paper page** (mockup 2): rendered HTML paper (KaTeX through the existing explanation-math renderer, SVG diagrams); sticky bar with timer (reuse `PaperAttemptTimer`), PDF and "Mark my paper". States: Sitting → Marking → Results.
  - Sitting: questions with optional answer boxes (saved in the browser); students can also work on paper.
  - Marking: under each question, the mark scheme table and a worked solution; the student picks their mark (0…max); a question grid shows progress.
  - Results: total, marks by topic, links into the bank filtered to the topics they dropped marks on.
  - "Ask Pepper to check my working" opens Pepper mark mode with the question and scheme as context (v1: link with context if cheap, else later).
- **Access:** free sample is public and indexable. Paid papers: anyone sees the title, structure and topic list; questions, schemes and PDFs need `hasBankAccess` for the bank. Locked view shows "Unlock with <plan>" to pricing.
- **SEO:** titles such as "IGCSE Maths 0580 Predicted Papers 2027 | PastPaperPrep"; hub, subject pages and free papers in the sitemap; paid paper pages indexable with their structure only (no question text); Article/FAQ structured data only if the existing SEO helpers make it cheap.
- **Analytics:** `predicted_paper_open`, `predicted_paper_mark_open`, `predicted_paper_complete` (bank, paper, set, free/paid; score only as a percentage band).

## Settled calls (mine; owner can override)

- **Where exemplar images come from:** the local ingestion folders (0580 `../igcse-0580-topic-practice/site/{questions,markschemes}`, 9709 `../cambridge-a-level-mathematics-9709-topic-practice/data/segmentation/full/assets`, IB `../ib-maths-aa-hl-topic-practice/site` and the SL equivalent). The writer (Opus) reads them as images. The pipeline runs only on the owner's Mac, never in CI, and copies no crop into the repo.
- **Models:** writer Opus 5.5; blind solver Fable 5.2 (a different model); audit Sonnet 5.5. If Fable is unavailable, the solve runs twice on Sonnet with different prompts plus SymPy, and both must agree.
- **Review gate:** the owner reviews the first sample paper. After approval, the other 23 are generated with the same gates and go into one PR; the PR lists every slot that needed regeneration and any on the review list. The owner's PR review is the sign-off; nothing publishes before merge.
- **Access mapping:** paid papers unlock with `hasBankAccess` for the bank: `igcse` (0580), `a-level-maths-9709`, `ib-hl` (AA HL), `ib-sl` (AA SL). Any plan covering the bank unlocks all its papers and sets. The free sample needs no sign-up.
- **Data depth:** complete inventories exist for every paper number in scope (e.g. 0580 since 2025: 11 Paper 2s, 10 Paper 4s). Where a slot has fewer than 10 exemplars, widen as in step 2 rather than fail.
- **Timing:** aim to merge before January mock season. One PR; if a subject isn't ready in time, ship the ready ones and say so.

## Left to the builder

- Exact component split (reuse `PaperWorkspace` styles where they fit, or a new `src/components/predicted-papers/`).
- PDF tooling (existing `pdf-export.ts` or print-to-PDF from the page).
- The diagram renderer's spec format.
- Originality thresholds (calibrate on a few real-vs-real comparisons).

