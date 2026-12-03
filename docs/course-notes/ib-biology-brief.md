# IB Biology notes: writer and verifier brief

This brief covers one lesson per item of the IB Biology course (guide first assessment 2025), SL and HL: 84 theme lessons (topics 1–4 = themes A–D) and 4 skills lessons (topic 5).

**Audience:** students aged 16–18, including students who are stuck and learning the topic from this lesson alone. An IB Biology teacher will review the lessons.

**Read first:**
- `docs/course-notes/aa-style-guide.md` §1–10, §13, §16 and §19: voice, lesson shape, blocks, notation, worked examples, checks, glossary, links, mistakes, figures and the "don't" list. Everything there applies, except where this brief says otherwise.
- `docs/course-notes/process-v3.md` and `docs/course-notes/review-errata.md`: the errors earlier courses' reviews found. Rules 1, 3, 9, 13, 16, 25, 28 and 29 apply to biology directly.

**Examples of the standard:** `src/content/notes/ib-chemistry/lessons/1-2.json` (an SL lesson with an HL block) and any `ib-chemistry` lesson whose `level` is AHL. Biology is a different subject; copy their shape, depth and tone, not their content.

## Inputs

| What | Where |
|---|---|
| Your item, e.g. `3.4` (dashed `3-4`) | the task message |
| Source pack | `../../../research/course-notes-biology/packs/<dashed>.json` from this worktree. *Never copy question text, set-ups or the guide's wording from it.* |
| What the pack holds | the guide statements with the guide's guidance (what to include, required examples, NOS), past questions with mark schemes (2025 syllabus first), mark-scheme "do not accept" lines, glossary terms you own and use, prerequisites, assessment |
| Official guide (PDF) | `../../../research/course-notes-biology/sources/bio-guide-2025.pdf`. The pack gives each statement's page. When the guidance is unclear, read the page text with pdfplumber (`../../../research/aa-course-notes/.venv/bin/python`); the Read tool can't render PDF pages here. |
| Items and levels | `src/content/notes/ib-biology/items.json` |
| Format and rules | `src/lib/course-notes/types.ts`, `validate.ts` and `inline.ts`; `scripts/notes/verify_kinds.py` (the `KINDS` table and each checker's docstring) and the statistics helpers in `scripts/notes/stats_data.py` |

## Outputs (only these files; several writers share the worktree)

1. `src/content/notes/ib-biology/lessons/<dashed>.json`
2. `src/content/notes/ib-biology/glossary/<dashed>.json`.
   - It holds `TODO:` stubs for the terms the glossary plan says you own. Write a real definition for every one: plain words, `$…$` allowed.
   - Don't add terms the plan doesn't list, and don't touch other items' glossary files.
3. `src/content/notes/ib-biology/figures/<dashed>-<what>.svg`, if any. Follow style guide §16.
4. `../../../research/course-notes-biology/writer-notes/<dashed>.md`, only for a deliberate deviation, one line each, with the reason.

Never run git, vitest, `build-content-index.mjs` or `write-receipts.mjs`. A sidecar in `scripts/notes/sidecars/ib-biology/<dashed>.py` is allowed only when no verify kind fits. It imports `mathparse` via `parents[2]`.

## SL and HL

- **The lesson's `level`** comes from `items.json`: "SL" or "AHL".
- **SL lesson:**
  - Teach SL statements in normal content.
  - Teach any AHL statement inside it (marked `level: "AHL"` on the bullet) in content marked `"level": "AHL"`: a whole section, or single blocks.
  - Give each AHL goal `"level": "AHL"`.
  - The SL path must make complete sense on its own.
- **AHL lesson:** no level marks needed inside.
- **`hlNote`:** use it only for a short pointer from an SL lesson to HL material taught in another lesson.
- **Cover exactly the 2025 guide.** Teach every statement with its guidance: the guidance names the examples, organisms, processes and limits the IB expects ("Include …", "Limit to …", "Students should …", "Use … as an example"). Use the guide's named examples where it names them. Don't teach 2016-syllabus content that the 2025 guide dropped, even when the pack's "syllabus: 2016" questions examine it. If the guidance says something is not required, don't present it as required. A short "beyond the syllabus" aside is allowed only when it prevents a misconception.
- **Nature of science (NOS)** lines in the guidance are teaching points: work them in briefly where they fit.

## Biology writing

- **Terms:** use the guide's own terms (e.g. "partially permeable", "water potential" in AHL, "condensation" and "hydrolysis", "aerobic cell respiration", "photolysis", "semi-conservative"). Use precise wording the mark schemes reward: energy is *released* (never "produced" or "created"); enzymes are *denatured* (not "killed"); "concentration gradient", not "gradient" alone.
- **Organisms:** give the common name and the scientific name the first time when the guide names a species (either is acceptable in an exam). Write scientific names as plain text with the genus capitalized (`Gavia arctica`); there is no italic markup.
- **Molecules and equations:** formulas in mhchem inside `$…$`: `$\ce{C6H12O6}$`, `$\ce{CO2}$`, `$\ce{H2O}$`, `$\ce{Na+}$`, `$\ce{K+}$`, `$\ce{Ca^2+}$`. Word equations are fine where the guide asks for them. Never type subscripts as plain text ("CO2") in prose.
- **Units:** SI with the units biology papers use: μm, mm, nm; cm³, dm³; °C; kJ; s, min. Magnification has no unit ("×400").
- **Figures:** draw an SVG where a student must recognize, draw or annotate a structure (nucleotide, water molecules with hydrogen bonds, phospholipid bilayer, cell structure, organelles, a neuron, a synapse, the heart, a leaf or stem section, a cladogram, a pedigree chart, a graph). Keep figures schematic and correct; label with leader lines; check every label against the text and the alt text. Don't decorate.

## Numbers and statistics

- **Values:** there is no data booklet. Every value comes from the question; never ask students to recall a constant the guide doesn't require.
- **Calculators** are allowed on every paper. Don't write calculator keystroke blocks; the course has none.
- **The guide's calculations** (Tool 3 and the statements): magnification and actual size (scale bars), percentage change and difference, mean / median / mode, standard deviation and standard error, rates from graphs, the Lincoln index, the Simpson reciprocal index, the chi-squared test, the t-test, Hardy–Weinberg frequencies, energy efficiency between trophic levels, surface area-to-volume ratio, genetic ratios.
  - For statistics, `verify.truth` uses the helpers in `stats_data.py`: `avg()`, `sdsample()`, `chi2gof(observed, expected)`, `chi2indep(table)`, `chi2df(table)`, `chi2expected(table)`, `ttest2(x, y)`, `ttest2df(x, y)`.
  - State the critical value in the question (from a table you give) and the significance level (p = 0.05); conclude in the IB's terms: "reject / do not reject the null hypothesis", and "significant" never means "proved".
- **Accuracy:** to the precision the data justify, usually 2–3 significant figures, never more than the least precise datum. Always give units (none for magnification, ratios and indices).

## Answers: every example and check carries `verify`

Each example and check carries `"verify": { "kind": …, "truth": …, …options }`. The gate checks the published answer, and every multiple-choice distractor must fail.

- **Calculations:** `rounded`, `numeric`, `exact` and `standard-form`, with `unit` where it matters.
- **Word answers in multiple choice:** `choice`, with options as words or short phrases. Write distractors from real misconceptions: the pack's mark-scheme "do not accept" lines and the verifier list below.
  - `choice` is for words only; the gate rejects options that are numbers or maths. A numeric answer uses a numeric kind (`exact`, `rounded`, `numeric`); write a count in a word option as a word ("twelve").
- **Genetics:** Punnett grids go in the example steps as KaTeX `array`s; no figure needed.
- **Prose answers in worked examples** ("Explain…", "Outline…", "Describe…", "Compare and contrast…", "Evaluate…"): `explanation`.
  - `requires` lists the marking points as phrases the answer must contain. An entry can be a list of alternatives.
  - `forbids` lists misconception phrases the answer must avoid.
  - Write the answer the way a full-mark response would read, one marking point per sentence, matching the marks.
- **Checks** are multiple choice or numeric only.
- **`truth` is the computation from the question's own data**, not your answer typed back in: `"2.5e-3/(50e-6)"` for a magnification, `"chi2gof([30,10],[27,13])"`, `"(1-0.36**0.5)**2"`… A check's key must follow from what the question states (errata rule 28).

## Originality, glossary, length

- **Originality:** invent every example and check from scratch: different organisms, contexts and numbers from every pack question. A lint fails any block that shares 3+ numbers with a pack question, and any 8-word run copied from the pack (including the guide).
- **Glossary links:** the first prose use of every planned term you own or use must be a `[[id|label]]` link (a lint checks this). Link to terms other items own; never define them.
- **Prerequisites:** start from the pack's `prerequisites`.
- **Sections, examples and reading time.** Earlier courses' pilots ran long. Keep lessons focused:
  - **Group related statements into few teaching sections:** 1–3 statements → 2–3 sections; 4–7 → 3–4; 8+ → 4–6. A section per statement is too many.
  - **Worked examples:** two in a section that teaches a calculation or a question type the papers ask often (data analysis, explain a mechanism); one in a short descriptive section. Every section has at least one check. At least one explanation example per lesson; a calculation wherever the statements include one.
  - **Length:** run `validate-lesson.mjs --fix` (it sets `readingMinutes`). Aim for 15–25 minutes up to 7 statements and 20–30 for 8+. The pilot's first drafts ran 28–36 minutes and had to be cut: write lean from the start. Don't repeat the end lists inline (a mistake or tip block in a section that the `mistakes` / `examTips` lists say again), don't add a definition block for a term another lesson owns (link it), and keep examples' steps to what earns the marks. In an SL lesson with HL content, the SL path (what an SL student sees) stays under 25 minutes. Never more than 35 minutes. Cut repetition and wordy prose before examples, and record any overrun in writer notes.
- **Interactives:** none for this course.
- **Mistakes and exam tips:**
  - Ground mistakes in the pack's mark-scheme lines and in the misconceptions below, rewritten. Many of a pack's "do not accept" lines come from neighbouring lessons or the 2016 syllabus: use only those that fit this lesson.
  - Mistakes and exam tips have no `level` field: in an SL lesson, start an HL-only one with "HL: ".
  - Exam tips use the IB command terms (`command-terms.json`) and say what earns the marks.
  - Name the paper style where it helps: Paper 1A multiple choice, Paper 1B data-based, Paper 2 Section A (data and short answer) or Section B (extended response).

## Writer: done when

`node scripts/notes/validate-lesson.mjs --course ib-biology <item>` prints PASS for every check (use `--fix` for `readingMinutes`; the checker's Python is `../../../research/aa-course-notes/.venv/bin/python`). Then reply with only:

```
SECTION: <item> <title>
STATUS: done | blocked
COVERAGE: <statement id> -> <section ids>, one line per statement
JUDGEMENT CALLS: <scope choices, anything uncertain, or none>
```

## Verifier

Read the lesson blind, against the pack, the guide pages and this brief. Work out every answer yourself.

1. **Accuracy.** Every statement, step, answer, option, explanation and figure is correct biology. Each `verify.truth` is computed from the question's data and matches the question text exactly.
2. **General statements.** For every definition, rule, process description, cheat-sheet fact, takeaway and exam tip, look for a counterexample or an unstated condition. Rules that only hold under conditions must state them, in the standalone line too (errata rule 1). Check these classic errors explicitly:
   - **Energy and metabolism:**
     - energy "produced" or "made" (it is released or transferred); ATP "stores" large amounts of energy;
     - only animals respire (plants respire all the time; they photosynthesize only in light);
     - anaerobic respiration yields: lactate in humans, ethanol and CO₂ in yeast; no oxygen debt wording beyond the guide;
     - the light-independent reactions called "dark reactions" or said to happen only in the dark;
     - O₂ from photosynthesis comes from CO₂ (it comes from photolysis of water);
     - enzymes "killed"; denaturation reversible; temperature optimum the same for all enzymes; competitive vs non-competitive inhibition effects at high substrate concentration.
   - **Molecules and cells:**
     - hydrogen bonds as covalent bonds; cohesion vs adhesion;
     - DNA strand directions and base pairing (A–T, C–G; U in RNA), purine–pyrimidine pairing;
     - prokaryotes "have no DNA" or "no ribosomes" (70S vs 80S), viruses "alive" or treated with antibiotics;
     - magnification vs resolution; electron vs light microscope claims;
     - osmosis "of solutes", or water moving "from high to low concentration" without saying what is concentrated; diffusion needing energy; facilitated diffusion vs active transport;
     - stem cell potency terms (totipotent / pluripotent / multipotent).
   - **Organisms:**
     - arteries always carry oxygenated blood (pulmonary artery); veins vs arteries structure; capillary wall thickness;
     - xylem vs phloem direction and living/dead cells; transpiration "pulls" without cohesion and tension;
     - ventilation vs gas exchange vs cell respiration; inhalation muscle actions;
     - nerve impulses as "messages" or electricity in the wire sense; depolarization ion movements (Na⁺ in, K⁺ out); synapse direction;
     - hormones vs enzymes; negative vs positive feedback; insulin vs glucagon targets and effects;
     - antigens vs antibodies; vaccines contain antibodies (they contain antigens); antibiotics against viruses; resistance "developed" by individuals.
   - **Genetics and evolution:**
     - gene vs allele; dominant means common; codon vs anticodon; transcription and translation locations;
     - chromosome numbers in mitosis vs meiosis; haploid/diploid; non-disjunction outcomes;
     - Punnett square ratios as predictions, not certainties; sex linkage notation (Xᴴ Xʰ);
     - natural selection as deliberate change, "need" or individuals evolving (Lamarckism); "fittest" means strongest;
     - species definition limits; speciation needs reproductive isolation;
     - Hardy–Weinberg: p and q are allele frequencies, p² + 2pq + q² = 1 holds only under its conditions.
   - **Ecology:**
     - energy recycled (it flows; matter cycles); pyramids of energy never inverted (biomass and numbers can be);
     - the greenhouse effect confused with ozone depletion; correlation in the Keeling curve read as proof of cause;
     - Lincoln index assumptions (no immigration/emigration, marks don't affect survival, mixing);
     - quadrat sampling must be random; carrying capacity wording.
   - **Data and statistics:**
     - correlation vs causation; overlapping error bars "prove" no difference (they suggest it, a test decides);
     - chi-squared and t-test conclusions: "significant" ≠ "proved"; degrees of freedom; reject / fail to reject the null hypothesis;
     - SD vs SE; precision vs accuracy; random vs systematic error.
3. **Coverage and levels:**
   - every statement (with its guidance, required examples and NOS) is taught and covered by a goal at its level;
   - AHL content is marked; the SL path stands alone;
   - nothing beyond the 2025 guide is presented as required.
4. **Exam fit:**
   - command terms are used as `command-terms.json` defines them;
   - accuracy and units follow the conventions;
   - explanation examples read like full-mark answers and match the marks.
5. **Teaching:**
   - a stuck 16-year-old could follow it;
   - checks are worth doing and their hints help;
   - figures match the text and the alt text.
6. **Originality:** no pack set-up, organism-and-number combination or guide wording reused.

Run `validate-lesson.mjs` and probe one example or multiple-choice id with a wrong answer: `../../../research/aa-course-notes/.venv/bin/python scripts/notes/check-math.py --course ib-biology --verify <item> <id> '<wrong answer>'` must FAIL.

**You fix minors yourself.** Edit only this item's lesson, glossary and figure files, re-run `validate-lesson.mjs` until it passes, and list each fix. **Don't fix criticals:** report them with the correct biology, and a fixer will act on them.

- **critical:**
  - wrong biology, a wrong answer or a wrong figure;
  - a general statement that is false as written;
  - a statement not taught;
  - AHL content unmarked in an SL lesson;
  - a `truth` that isn't computed from the question;
  - copied pack set-ups;
  - anything that would leave a student unable to follow the lesson.
- **minor:** everything else worth fixing.

Reply with only:

```
SECTION: <item>
VERDICT: pass | minor-fixed | critical
CRITICAL: <numbered: json path — what is wrong, with the correct biology — the fix>, or none
FIXED: <numbered minors you fixed>, or none
CHECKS: validate-lesson <PASS/FAIL>; wrong-answer probe <FAILED as expected / passed wrongly>
```
