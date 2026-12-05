# Predicted papers: generation pipeline + sample paper (plan 1 of 2)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the deterministic parts of the predicted-paper pipeline and use them, with writer/solver/audit agents, to produce one verified sample paper (IGCSE 0580 Paper 2 Set A) for the owner to review.

**Architecture:** TypeScript library code in `src/lib/predicted-papers/` (types, validation, blueprint, exemplar selection, answer comparison, originality, diagrams) with thin CLI scripts in `scripts/predicted-papers/`. Model work runs as Agent-tool subagents that read brief files and write JSON into a run folder outside Git; scripts gate their output. Plan 2 (site build) follows the owner's review of the sample.

**Tech Stack:** Node 22 `.mts` scripts (type stripping), Vitest, `katex` (review HTML), `sharp` (SVG → PNG for the solver), Python + SymPy in a `/tmp` venv for expression equality.

**Spec:** `docs/superpowers/specs/2026-12-04-predicted-papers-design.md`

## Global Constraints

- Paper duration and max marks come from `data/paper-archives/assessment-structure.json` via `assessmentFor()` in `scripts/assessment-structure.mts`; never typed in by hand. 0580 Paper 2 (Extended, component 22, 2027): 120 minutes, 100 marks, non-calculator.
- Exemplars: **at least 10** real questions with their official mark schemes per written question (owner, 2026-12-04).
- Mark codes: 0580 `B`, `M`, `A` (with a digit), `SC`, `oe`, `FT`, `isw`; 9709 `M1 A1 B1 DM1 AG` etc.; IB `M1 A1 R1 AG (M1)`.
- Accuracy rules for answer comparison: 0580 3 sf unless stated, angles 1 dp; 9709 3 sf, angles 1 dp; IB 3 sf unless stated.
- Models: writer `opus`, blind solver `fable` (fallback: two `sonnet` solves with different prompts + SymPy, both must agree), audit `sonnet`. At most 5 Opus agents running at once.
- Crops and source PDFs are read from the sibling ingestion folders and are **never** copied into the repo. Run folder: `/Users/sakshamgoel/Documents/ProjectsInternships/pastpaperprep/research/predicted-papers/<run-id>/` (outside the worktree, not committed).
- The free sample (`src/data/predicted-papers/igcse-maths-0580/paper-2-set-a.json` + its SVGs) is committed. No paid paper content is ever committed (paid papers go to private R2 in plan 2).
- Don't edit `src/lib/taxonomy.ts`. Targeted vitest runs use `--maxWorkers=2`.
- Footer/disclaimer copy (used in review HTML now, site later): "Practice papers based on past-paper patterns. Not the real 2027 papers. Not made or endorsed by Cambridge."

## Review Focus

1. Mark scheme rows for a part don't add up to the part's printed marks → validation rejects the paper (Task 1).
2. A non-calculator paper asks for a decimal answer only a calculator gives (e.g. √37 to 3 sf) → validation flags any `number` answer with `sf`/`dp` on a `calculator: false` paper unless the part also gives an exact form (Task 1).
3. The solver sees the answer by accident → the solver packet builder strips mark scheme, worked solution and answers; a test proves it (Task 4).
4. Equivalent answers judged different ("3.5", "7/2", "3.50"; "x = 3" vs "3") → comparison normalises; tests pin these (Task 4).
5. A near-copy of a real question (same context, numbers nudged) → originality check flags it; test with a doctored real 0580 question (Task 5).

---

## File structure

| File | Responsibility |
|---|---|
| `src/lib/predicted-papers/types.ts` | Paper/question/mark-scheme/answer types |
| `src/lib/predicted-papers/validate.ts` | Structural checks on a paper (marks, codes, calculator rule) |
| `src/lib/predicted-papers/bank-source.ts` | Per-bank config: data file, paper filter, subtopic key, crop path resolver |
| `src/lib/predicted-papers/blueprint.ts` | Real-paper profile → slot list per set |
| `src/lib/predicted-papers/exemplars.ts` | ≥10 exemplars per slot |
| `src/lib/predicted-papers/compare.ts` | Solver answer vs mark-scheme answer |
| `src/lib/predicted-papers/originality.ts` | Near-copy detection against the bank |
| `src/lib/predicted-papers/diagram.ts` | Diagram spec → SVG |
| `scripts/predicted-papers/*.mts` | CLIs: `plan-set`, `render-diagrams`, `solver-packets`, `gate`, `assemble`, `review-html` |
| `scripts/predicted-papers/sympy_equal.py` | Expression equality helper |
| `scripts/predicted-papers/briefs/{writer,solver,audit}.md` | Agent briefs |

---

### Task 1: Types and paper validation

**Files:**
- Create: `src/lib/predicted-papers/types.ts`, `src/lib/predicted-papers/validate.ts`
- Test: `src/lib/predicted-papers/validate.test.ts`

**Interfaces:**
- Produces:
  ```ts
  type Board = 'cambridge-igcse' | 'cambridge-a-level' | 'ib';
  type AnswerSpec =
    | { kind: 'number'; value: number; sf?: number; dp?: number; unit?: string; exact?: string }
    | { kind: 'exact'; value: string }        // e.g. "7/2", "4.07 \\times 10^{-4}"
    | { kind: 'expression'; value: string }   // SymPy-parsable, e.g. "27*x**12*y**6"
    | { kind: 'set'; values: string[] }       // several answers, order-free
    | { kind: 'show' }                        // "show that" (answer given)
    | { kind: 'drawing' };                    // sketch/construction, judged by audit only
  type MarkRow = { part: string; answer: string; marks: number; guidance: string };
  type QuestionPart = { label: string; text: string; marks: number; answer: AnswerSpec };
  type PredictedQuestion = { number: number; topic: string; subtopics: string[]; stem: string; diagram: string | null; parts: QuestionPart[]; marks: number; markScheme: MarkRow[]; workedSolution: string };
  type PaperMeta = { bankSlug: string; board: Board; subject: string; paper: number; component: string; route: string | null; set: 'A' | 'B' | 'C'; session: 'May/June 2027' | 'May 2027'; durationMinutes: number; maxMarks: number; calculator: boolean; title: string };
  type Receipt = { blueprintSeed: string; models: { writer: string; solver: string; audit: string }; gates: Record<number, { solveRounds: number; agreed: boolean; audit: 'pass' | 'fixed'; originality: number }> };
  type PredictedPaper = { meta: PaperMeta; questions: PredictedQuestion[]; receipt: Receipt };
  function validatePaper(paper: PredictedPaper): string[]   // empty = valid
  ```
  Text fields (`stem`, `text`, `answer`, `guidance`, `workedSolution`) are Markdown with LaTeX in `$…$`. A question without parts has one part with `label: ''`.

- [ ] **Step 1: Write the failing tests** in `validate.test.ts` using a small fixture paper (2 questions, maxMarks 5):
  - `test('valid paper has no errors')` → `expect(validatePaper(ok)).toEqual([])`
  - `test('question marks must equal the sum of part marks')` → error contains `Q1: parts 3 != question 2`
  - `test('paper total must equal meta.maxMarks')` → error contains `total 4 != 5`
  - `test('mark scheme rows for a part must add up to the part marks')` → error contains `Q2(a): scheme 1 != 2`
  - `test('mark codes must belong to the board')` → guidance with `R1` on a `cambridge-igcse` paper → error contains `Q2: code R1 not used by cambridge-igcse`
  - `test('non-calculator papers flag rounded decimals without an exact form')` → `{kind:'number', value: 6.08, sf: 3}` on `calculator: false` → error contains `needs a calculator`; adding `exact: '\\sqrt{37}'` clears it
  - `test('question numbers run 1..n')`
- [ ] **Step 2:** Run `npx vitest run src/lib/predicted-papers/validate.test.ts --maxWorkers=2`. Expected: FAIL (module missing).
- [ ] **Step 3:** Implement the types and `validatePaper`. Codes are read from `guidance` and `answer` cells with `/\b(B|M|A|SC|DM|R)\d\b|\bAG\b/`; allowed sets per board as in Global Constraints.
- [ ] **Step 4:** Run the test again. Expected: PASS.
- [ ] **Step 5:** Commit `feat(predicted-papers): paper types and validation`.

### Task 2: Bank source and blueprint

**Files:**
- Create: `src/lib/predicted-papers/bank-source.ts`, `src/lib/predicted-papers/blueprint.ts`, `scripts/predicted-papers/plan-set.mts`
- Test: `src/lib/predicted-papers/blueprint.test.ts`

**Interfaces:**
- Consumes: `PaperMeta` (Task 1); `assessmentFor`, `loadAssessmentStructure` from `scripts/assessment-structure.mts`.
- Produces:
  ```ts
  type BankRow = { id: string; paperId: string; paper: number; component: string; year: number; number: number; marks: number; topic: string; subtopic: string; text: string; questionImages: string[]; markschemeImages: string[] };
  type BankSource = { bankSlug: string; board: Board; subject: string; dataFile: string; route: string | null; rows(): BankRow[]; cropPath(image: string): string };
  const BANK_SOURCES: Record<'igcse-maths-0580' | 'a-level-maths-9709' | 'ib-maths-aa-hl' | 'ib-maths-aa-sl', BankSource>;
  type Slot = { position: number; marks: number; topic: string; subtopic: string; templatePaperId: string };
  type PaperProfile = { paperIds: string[]; questionCounts: number[]; subtopics: { subtopic: string; topic: string; share: number; meanMarks: number }[] };
  function profilePapers(rows: BankRow[], paper: number, minYear: number, maxMarks: number): PaperProfile
  function planSet(rows: BankRow[], profile: PaperProfile, set: 'A'|'B'|'C', priorSets: Slot[][]): Slot[]
  ```
  For 0580: `dataFile` `src/data/raw/igcse.json`, rows with `paper` 2 or 4 (Extended), `subtopic = detailedSubtopics[0] ?? primaryTopic`, `text = accessibleText`, `cropPath(img) = <IGCSE_DIR>/site/<img>` where `IGCSE_DIR = ../igcse-0580-topic-practice` relative to the main checkout. (9709/IB resolvers are added when those subjects run, in plan 2's generation tasks.)

- [ ] **Step 1: Write the failing tests** against the real 0580 data (`describe.skipIf(!existsSync(dataFile))`):
  - `profilePapers(rows, 2, 2025, 100)` uses only papers whose marks sum to 100 → `paperIds.length` ≥ 10; every share in (0, 1]; sorted by share desc.
  - `planSet(... 'A', [])`: marks sum to exactly 100; length equals the template paper's question count; every subtopic with share ≥ 0.8 appears; no subtopic appears twice unless the template paper has more slots than distinct subtopics.
  - Sets A, B, C use three different `templatePaperId`s, and B shares fewer than 60% of A's non-core subtopics.
  - Same inputs → identical output (determinism).
- [ ] **Step 2:** Run `npx vitest run src/lib/predicted-papers/blueprint.test.ts --maxWorkers=2`. Expected: FAIL.
- [ ] **Step 3:** Implement. Algorithm (the tests don't fix it):
  1. Complete papers = paper number matches, `year >= minYear`, marks sum to `maxMarks`, question numbers 1..n with no gaps.
  2. Template for set A/B/C = the 1st/2nd/3rd most recent complete paper (ties by paperId). Slot marks and the template's main topic per position are copied from it, so the total is exact.
  3. Assign subtopics by slot, largest marks first. Score each unused subtopic: `share × exp(-|ln(slotMarks / meanMarks)|) × (1.5 if its topic equals the template's topic at that position) × (0.6 if used in any prior set and share < 0.8)`. Pick the highest; ties by name. Core subtopics (share ≥ 0.8) not yet placed are forced into the best-scoring remaining slots before the last 25% of slots are filled.
  4. `plan-set.mts <bankKey> <paper> <set> <runDir>` writes `<runDir>/blueprint.json` (`{ meta, slots }`, with `meta` built from `assessmentFor` using year 2027 and the first component for that paper, e.g. `22`).
- [ ] **Step 4:** Run the tests. Expected: PASS. Then run `node scripts/predicted-papers/plan-set.mts igcse-maths-0580 2 A <runDir>` and check `blueprint.json` shows 100 marks, 120 minutes.
- [ ] **Step 5:** Commit `feat(predicted-papers): blueprint from topic frequency`.

### Task 3: Exemplars

**Files:**
- Create: `src/lib/predicted-papers/exemplars.ts`; extend `plan-set.mts` to write `<runDir>/slots/qNN.exemplars.json`
- Test: `src/lib/predicted-papers/exemplars.test.ts`

**Interfaces:**
- Consumes: `BankRow`, `BankSource`, `Slot` (Task 2).
- Produces: `type Exemplar = { id: string; marks: number; text: string; questionImages: string[]; markschemeImages: string[] }` (absolute crop paths); `function pickExemplars(rows: BankRow[], slot: Slot, paper: number, source: BankSource, min = 10, max = 12): Exemplar[]`.

- [ ] **Step 1: Write the failing tests:** for every slot of 0580 P2 Set A, `pickExemplars` returns ≥ 10 exemplars; all crop paths exist on disk (skip the suite if the ingestion folder is missing); same-subtopic same-paper rows come first; never returns a row from the template paper at the same position (the writer must not see the question it replaces).
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3:** Implement: candidates in order (a) same subtopic, same paper number; (b) same subtopic, other papers of the same syllabus; (c) same main topic, same paper number. Within each, sort by `|marks − slot.marks|` then year desc. Take up to `max`, at least `min`.
- [ ] **Step 4:** Run it. Expected: PASS.
- [ ] **Step 5:** Commit `feat(predicted-papers): exemplar selection`.

### Task 4: Solver packets and answer comparison

**Files:**
- Create: `src/lib/predicted-papers/compare.ts`, `scripts/predicted-papers/sympy_equal.py`, `scripts/predicted-papers/solver-packets.mts`
- Test: `src/lib/predicted-papers/compare.test.ts`

**Interfaces:**
- Consumes: `PredictedQuestion`, `AnswerSpec`, `Board` (Task 1).
- Produces:
  ```ts
  type SolverPacket = { number: number; stem: string; diagramPng: string | null; parts: { label: string; text: string; marks: number }[]; calculator: boolean };
  function toSolverPacket(q: PredictedQuestion, diagramPng: string | null, calculator: boolean): SolverPacket
  type SolverAnswer = { label: string; answer: string };
  function answersAgree(expected: AnswerSpec, got: string, board: Board): 'agree' | 'disagree' | 'needs-sympy' | 'not-checkable'
  ```
  `solver-packets.mts <runDir>` writes `<runDir>/solve/qNN.packet.json`. The gate (Task 6) calls `sympy_equal.py "<a>" "<b>"` (prints `true`/`false`) for `needs-sympy`.

- [ ] **Step 1: Write the failing tests:**
  - `toSolverPacket` output, serialised, contains none of the mark-scheme answers, the worked solution or any `answer` field (`expect(JSON.stringify(packet)).not.toContain('markScheme')`, and not the worked-solution text).
  - `answersAgree({kind:'number', value:3.5}, '7/2')`, `'3.50'`, `'y = 3.5'` → `'agree'`; `'3.4'` → `'disagree'`.
  - `answersAgree({kind:'number', value:6.0828, sf:3}, '6.08')` → `'agree'`; `'6.1'` → `'disagree'` (wrong accuracy).
  - Angles: `{kind:'number', value: 38.66, dp:1, unit:'°'}` vs `'38.7°'` → `'agree'`.
  - `{kind:'exact', value:'4.07 \\times 10^{-4}'}` vs `'4.07 x 10^-4'` → `'agree'`.
  - `{kind:'set', values:['3','-5']}` vs `'x = -5 or x = 3'` → `'agree'`.
  - `{kind:'expression', ...}` → `'needs-sympy'`; `{kind:'show'}` / `{kind:'drawing'}` → `'not-checkable'`.
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3:** Implement. Normalise by stripping `x =`-style prefixes, units, spaces, `\times`/`×`/`x` between number and `10^`; parse fractions and standard form; numbers agree when both round to the same value at the spec's `sf`/`dp` (default: board rule), or are within 1e-9 when no rounding applies. Set up SymPy: `python3 -m venv /tmp/venv-pp && /tmp/venv-pp/bin/pip install sympy`; the script uses `sympy.simplify(parse_expr(a) - parse_expr(b)) == 0`.
- [ ] **Step 4:** Run the tests. Expected: PASS. Check `/tmp/venv-pp/bin/python scripts/predicted-papers/sympy_equal.py "27*x**12*y**6" "(3*x**4*y**2)**3"` prints `true`.
- [ ] **Step 5:** Commit `feat(predicted-papers): blind solver packets and answer comparison`.

### Task 5: Originality check

**Files:**
- Create: `src/lib/predicted-papers/originality.ts`
- Test: `src/lib/predicted-papers/originality.test.ts`

**Interfaces:**
- Consumes: `BankRow`, `PredictedQuestion`.
- Produces: `function originality(q: PredictedQuestion, rows: BankRow[]): { score: number; closestId: string; reasons: string[] }` — `score` in [0,1], flagged when `score >= 0.35` or a reason is `same-numbers`.

- [ ] **Step 1: Write the failing tests** with the real 0580 rows: an untouched real question → score ≥ 0.8; the same question with one number changed and two words swapped → flagged; the mockup's ratio question ("red, blue and green pens… 18 more blue pens") → not flagged; a question whose set of ≥ 3 numbers equals a real question's in the same subtopic → reason `same-numbers`.
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3:** Implement: `score` = word 5-gram containment of the candidate's stem + parts in the bank text (lower-cased, numbers kept, punctuation dropped), max over rows; `same-numbers` when the candidate's multiset of numbers (excluding question/part labels and mark counts) with ≥ 3 members equals a row's. Calibrate the 0.35 threshold by printing real-vs-real scores across different 0580 papers (should sit well below 0.35) and record the observed max in a comment.
- [ ] **Step 4:** Run it. Expected: PASS.
- [ ] **Step 5:** Commit `feat(predicted-papers): originality check`.

### Task 6: Diagrams, briefs, gate and assembly

**Files:**
- Create: `src/lib/predicted-papers/diagram.ts`, `scripts/predicted-papers/render-diagrams.mts`, `scripts/predicted-papers/gate.mts`, `scripts/predicted-papers/assemble.mts`, `scripts/predicted-papers/briefs/writer.md`, `briefs/solver.md`, `briefs/audit.md`
- Test: `src/lib/predicted-papers/diagram.test.ts`, `scripts/predicted-papers/gate.test.ts`

**Interfaces:**
- Consumes: Tasks 1–5.
- Produces:
  ```ts
  type DiagramSpec =
    | { type: 'polygon'; points: [number, number][]; vertexLabels?: string[]; sideLabels?: (string | null)[]; angleLabels?: (string | null)[]; notToScale?: boolean }
    | { type: 'axes'; x: [number, number]; y: [number, number]; grid?: boolean; curves?: { points: [number, number][]; label?: string }[]; points?: { at: [number, number]; label: string }[] }
    | { type: 'venn'; sets: string[]; regions: Record<string, string>; universal?: string }
    | { type: 'bars'; kind: 'bar' | 'histogram'; categories: string[]; values: number[]; widths?: number[]; xLabel: string; yLabel: string };
  function renderDiagram(spec: DiagramSpec): string   // standalone SVG, black on white, 12px labels, "NOT TO SCALE" bottom-right when set
  ```
  - `render-diagrams.mts <runDir>`: for each `slots/qNN.json` with a `diagramSpec`, writes `diagrams/qNN.svg` and `diagrams/qNN.png` (sharp, 2× density) and sets the question's `diagram` to `qNN.svg`.
  - `gate.mts <runDir>`: reads `slots/qNN.json`, `solve/qNN.answers.json` (`SolverAnswer[]`) and `audit/qNN.json` (`{ verdict: 'pass' | 'fix'; notes: string[] }`); runs `answersAgree` (SymPy where needed), `originality`; writes `gate.json` = per question `{ agreed, disagreements: {label, expected, got}[], originality, audit }` and exits 1 if any question fails.
  - `assemble.mts <runDir> <outFile>`: builds `PredictedPaper` from blueprint meta + slots + gate results, runs `validatePaper`, refuses to write if it returns errors or any gate fails.
  - Writer output per slot (`slots/qNN.json`) = `PredictedQuestion` + optional `diagramSpec`.

- [ ] **Step 1: Write the failing tests:** `renderDiagram` returns well-formed SVG for each spec type (parse with a regex for `<svg` … `</svg>`, check vertex labels and "NOT TO SCALE" text appear); `gate.mts` on a fixture run folder (2 questions, one agreeing, one disagreeing) writes `gate.json` with `agreed: [true, false]` and exits 1.
- [ ] **Step 2:** Run `npx vitest run src/lib/predicted-papers/diagram.test.ts scripts/predicted-papers/gate.test.ts --maxWorkers=2`. Expected: FAIL.
- [ ] **Step 3:** Implement the renderer, scripts and the three briefs. Brief contents (exact rules):
  - **writer.md:** You write one original question per slot for <paper title>. Read the slot (`slots/qNN.slot.json`: position, marks, topic, subtopic) and every exemplar's question and mark-scheme image (`qNN.exemplars.json`, 10–12 of them). Match their command words, layout, difficulty for that position and mark allocation; use this board's mark codes exactly as the exemplars do. New numbers, new context, new wording; never reuse an exemplar's numbers or scenario. Non-calculator papers: every answer must be reachable by hand, give exact forms. Diagrams only via the four `DiagramSpec` types; if the idea needs another kind, choose another idea. Output `slots/qNN.json` matching `PredictedQuestion` (+ `diagramSpec`), with part marks summing to the slot's marks, mark-scheme rows per part summing to that part's marks, a worked solution a student can follow step by step, and an `answer` spec per part.
  - **solver.md:** You are sitting a real exam. For each packet in your list, read the question and its diagram image, solve it fully on paper rules (calculator per packet), and write `solve/qNN.answers.json` = `[{label, answer}]` with final answers only, at the accuracy the question asks (default 3 sf, angles 1 dp). If a question is ambiguous, impossible or the diagram contradicts the text, answer `"PROBLEM: <reason>"`. Do not open any other file in the run folder.
  - **audit.md:** For each question read `slots/qNN.json`, its diagram PNG and the board's conventions: printed marks match scheme marks per part; method marks precede dependent accuracy marks; correct-answer-only routes get the marks the exemplars would give; "show that" parts give the answer; non-calculator questions need no calculator; worked solution matches the scheme. Write `audit/qNN.json` `{verdict, notes}`; `fix` only for real errors, with the exact change.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat(predicted-papers): diagrams, agent briefs, gate and assembly`.

### Task 7: Generate and verify the sample (0580 Paper 2 Set A)

**Files:**
- Create: `scripts/predicted-papers/review-html.mts`, `src/data/predicted-papers/igcse-maths-0580/paper-2-set-a.json`, `src/data/predicted-papers/igcse-maths-0580/paper-2-set-a/qNN.svg`, `docs/superpowers/predicted-papers-sample/0580-paper-2-set-a.html`

**Interfaces:**
- Consumes: everything above. Run folder `R = …/research/predicted-papers/0580-p2-a-<yyyymmdd>/`.
- Produces: the committed sample JSON (valid under `validatePaper`) and a standalone review HTML.

- [ ] **Step 1:** `node scripts/predicted-papers/plan-set.mts igcse-maths-0580 2 A $R` → `blueprint.json`, `slots/qNN.slot.json`, `slots/qNN.exemplars.json`. Check: marks sum 100, ≥ 10 exemplars per slot.
- [ ] **Step 2: Write.** Dispatch writer agents (`model: opus`), 2 slots each, at most 5 at once, each told to read `briefs/writer.md` and its two slot files. Then `node scripts/predicted-papers/render-diagrams.mts $R`.
- [ ] **Step 3: Solve blind.** `node scripts/predicted-papers/solver-packets.mts $R`; dispatch solver agents (`model: fable`), 6 packets each, told to read `briefs/solver.md` and only their packet files and PNGs.
- [ ] **Step 4: Audit.** Dispatch 2 audit agents (`model: sonnet`), 12 questions each, with `briefs/audit.md`.
- [ ] **Step 5: Gate and fix loop.** `node scripts/predicted-papers/gate.mts $R`. For each failing question: send the writer (resume the same agent) the disagreement and audit notes; it fixes the question or scheme; re-render; re-solve that question with a **fresh** solver agent; re-gate. Two failed rounds → regenerate the slot from scratch; a third failure → list it in the review notes. Expected end state: `gate.json` all `agreed: true`, all audits pass/fixed, no originality flags.
- [ ] **Step 6: Assemble.** `node scripts/predicted-papers/assemble.mts $R src/data/predicted-papers/igcse-maths-0580/paper-2-set-a.json`; copy SVGs to the sibling folder. Expected: exit 0, total 100.
- [ ] **Step 7: Review HTML.** Implement `review-html.mts <paperJson> <outHtml>`: KaTeX `renderToString` for `$…$`, inline SVGs, the paper in order, then the full mark scheme table (Answer | Marks | Partial marks), worked solutions, a receipt table (solve rounds, audit result, originality score per question) and the disclaimer. Run it to write `docs/superpowers/predicted-papers-sample/0580-paper-2-set-a.html` and open it in the browser pane for a visual check.
- [ ] **Step 8: Own read-through.** Read every question and scheme as an examiner: anything odd (unnatural context, too easy/hard for its position, scheme quirks) gets fixed and re-gated before the owner sees it.
- [ ] **Step 9:** Run `npx vitest run src/lib/predicted-papers scripts/predicted-papers --maxWorkers=2`, `npm run lint`, `npm run typecheck`. Expected: all pass. Commit `content(predicted-papers): 0580 Paper 2 Set A sample for owner review`.
- [ ] **Step 10:** Send the owner the review HTML and the gate summary; stop until they review.

## After the owner's review (plan 2, written then)

Site build (hub, subject page, paper page, PDF, access, R2 loading, SEO, analytics), 9709 and IB resolvers + cited IB 2027 table entries, and generation of the other 23 papers.
