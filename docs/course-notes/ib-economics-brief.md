# IB Economics notes: writer and verifier brief

This brief covers one lesson per item of the IB Economics course (guide first assessment 2022), SL and HL: 61 content lessons (topics 1–4 = units 1–4) and 4 exam-skills lessons (topic 5).

**Audience:** students aged 16–18, including students who are stuck and learning the topic from this lesson alone. An IB Economics teacher will review the lessons.

**Read first:**
- `docs/course-notes/aa-style-guide.md` §1–10, §13, §16 and §19: voice, lesson shape, blocks, worked examples, checks, glossary, links, mistakes, figures and the "don't" list. Everything there applies, except where this brief says otherwise.
- `docs/course-notes/process-v3.md` and `docs/course-notes/review-errata.md`. These rules apply to economics directly: 1, 9, 10, 11, 13, 28, 32, 33, 34, 36, 37, 38, 41, 43 and 44.
- `docs/audits/2026-12-06-notes-review/README.md` (main checkout, untracked): what the deep review of the other seven courses found. Avoid these from the first draft:
  - standalone lines that drop their conditions;
  - recall-only checks with giveaway hints;
  - missing data and diagram questions;
  - ANSWER lines that stop short;
  - HL content left untagged in SL lessons.

**Examples of the standard:** `src/content/notes/ib-biology/lessons/` (a non-maths IB course with `explanation` answers) and any `ib-chemistry` lesson. Copy their shape, depth and tone, not their content.

## Inputs

| What | Where |
|---|---|
| Your item, e.g. `2.12` (dashed `2-12`) | the task message |
| Source pack | `../../../research/course-notes-economics/packs/<dashed>.json` from this worktree. *Never copy question text, extracts, data, set-ups or the guide's wording from it.* |
| What the pack holds | the guide bullets with their HL marks, the required diagrams and calculations, past questions with mark-scheme text (2022+ first), the definitions the mark schemes accept, glossary terms you own and use, prerequisites, assessment |
| Official guide | `../../../research/course-notes-economics/sources/econ-guide-2022-may2020-update.pdf`, with its text in `guide.txt` next to it. HL-only content is bold in the PDF; the pack marks it already. |
| Items and levels | `src/content/notes/ib-economics/items.json` |
| Format and rules | `src/lib/course-notes/types.ts`, `validate.ts` and `inline.ts`; `scripts/notes/verify_kinds.py` (the `KINDS` table and each checker's docstring) |
| Diagram helper | `../../../research/course-notes-economics/scripts/diagrams.py` (usage at the top of the file) |

## Outputs (only these files; several writers share the worktree)

1. `src/content/notes/ib-economics/lessons/<dashed>.json`
2. `src/content/notes/ib-economics/glossary/<dashed>.json`.
   - It holds `TODO:` stubs for the terms the glossary plan says you own. Write a real definition for every one.
   - Don't add terms the plan doesn't list, and don't touch other items' glossary files.
3. `src/content/notes/ib-economics/figures/<dashed>-<what>.svg`, made with the diagram helper (see Figures).
4. `../../../research/course-notes-economics/writer-notes/<dashed>.md`, only for a deliberate deviation, one line each, with the reason.

Never run git, vitest, `build-content-index.mjs` or `write-receipts.mjs`. No sidecars: every answer fits a verify kind.

## SL and HL

- **The lesson's `level`** comes from `items.json`: "SL" or "AHL".
- **SL lesson:**
  - Teach SL bullets in normal content.
  - Teach any HL-only bullet, diagram or calculation in it (marked `level: "AHL"`) in content marked `"level": "AHL"`: a whole section, or single blocks. This includes HL-only *calculations* on SL topics, such as the tax-incidence areas in 2.11 and the welfare-loss area in 2.12. The SL path teaches the diagram; the HL block computes from it.
  - Give each AHL goal `"level": "AHL"`.
  - The SL path must make complete sense on its own.
- **AHL lesson:** no level marks needed inside.
- **`hlNote`:** use it only for a short pointer from an SL lesson to HL material taught in another lesson.
- **Cover exactly the 2022 guide.** Teach every bullet, every listed diagram and every listed calculation at its level.
  - Don't teach pre-2022 content the guide dropped, even when a 2021 pack question examines it. That includes cross-price elasticity, the kinked demand curve, terms of trade, productive efficiency and short-run cost curves as their own topic. The HL cost and revenue lesson (2.18; guide 2.11) asks only for profit, MC, MR, AC and AR from data.
  - A short "beyond the syllabus" aside is allowed only when it prevents a misconception.
- **Key concepts:**
  - The guide's nine concepts (scarcity, choice, efficiency, equity, economic well-being, sustainability, change, interdependence, intervention) are lenses, not content.
  - Name one where it sharpens an evaluation point.
  - Don't add a concept section to every lesson.

## Lesson shape (every content lesson)

Students use these notes to learn a unit from scratch and to revise before Paper 1–3. Keep one predictable shape so they can scan:

1. **Each teaching section** runs: an everyday situation in one or two sentences ("A café raises the price of a latte…"), then the exact `definition` block, then the theory, then the diagram as a figure plus **numbered drawing steps** (axes → original curves → equilibrium → the shift → new equilibrium → what to label and shade), then the chain of reasoning, then a check.
2. **Worked examples** follow the papers: a "using a diagram, explain" answer (Paper 2 (c)–(f) style), the guide's calculation where it lists one, and one evaluation example.
3. **A closing section "Evaluate and apply"** (content lessons whose topic Paper 1 (b) or Paper 2 (g) can ask about): the evaluation points for this topic, 1–2 real-world examples, and one 15-mark plan.
   - Across the lesson, cover both evaluation routes when the topic appears on Paper 2: a Paper 1 (b) plan using real-world examples, and a Paper 2 (g)-style answer that quotes a short invented extract (3–5 lines of text or a small table) and uses it as evidence.
   - Don't re-teach how essays are marked. Link to the exam-skills lessons: `{{lesson:5.2}}` for Paper 1, `{{lesson:5.3}}` for Paper 2, `{{lesson:5.4}}` for Paper 3.
4. **Diagrams owned elsewhere** (AD/AS, a basic supply-and-demand market) are linked to the lesson that teaches them; redraw only the version this lesson needs.

## Economics writing

- **Terms:**
  - Use the guide's terms: "price elasticity of demand (PED)", "deflationary/recessionary gap", "monetarist/new classical", "common pool resources", "average price level", "real GDP".
  - Use the precise wording the mark schemes reward. A price change causes a *change in quantity demanded* (a movement), never "demand increases". A tax shifts supply *vertically up by the tax per unit*. Real values are *adjusted for inflation*.
- **Definitions:**
  - A Paper 2 "Define" is worth 2 marks. Every `definition` block and glossary entry gives the full meaning that earns both marks, as the pack's mark-scheme definitions show.
  - Keep the economic term exact and the rest plain.
- **Chains of reasoning:**
  - Explain cause → mechanism → effect, one link per sentence ("Interest rates fall, so borrowing is cheaper, so consumption and investment rise, so AD shifts right").
  - Mark schemes award the links, not the end point.
- **Evaluation** is how 15-mark and 10-mark answers reach the top band. Teach it with the guide's own handles:
  - short run versus long run;
  - stakeholders (consumers, producers, workers, government, the environment, foreign firms);
  - priorities and value judgements;
  - assumptions and ceteris paribus;
  - size of effect (elasticities, the multiplier);
  - time lags, costs and alternatives.

  Always end with a justified judgement.
- **Real-world examples.** Paper 1 (b) markbands require them.
  - In lessons that feed an evaluation question, give 1–2 short examples of well-documented policies or events, with the country and year (e.g. a sugar tax, a carbon-pricing scheme, a minimum-wage rise, a currency peg).
  - Check rates and amounts against the primary source (the law, regulation or official report), not a news summary: packages often mix rates.
  - State only facts you can source. No live statistics (today's interest rate, a current exchange rate) and no figures that change.
  - Put a source URL for each example in your writer notes; the fact-check pass reads them.
  - When unsure, describe the policy without numbers.
- **Neutral tone.** Present schools of thought (Keynesian versus monetarist/new classical, market-based versus interventionist) fairly. Judgements in model answers come from the stated context, not from ideology.
- **Money and units:** amounts with a currency symbol or code from the question ($, €, £, ¥, or an invented currency for invented countries). Use percentages with %, and quantities with their units ("units per week", "millions of tonnes"). Indices (CPI, HDI, Gini) have no unit.

## Figures (diagrams)

- **Every diagram the guide lists for your item** is a figure made with `diagrams.py`; never hand-write or hand-edit an SVG.
  - Write the spec to `../../../research/course-notes-economics/figure-specs/<figure id>.json`.
  - Render it with `python3 -I ../../../research/course-notes-economics/scripts/diagrams.py <spec> src/content/notes/ib-economics/figures/<figure id>.svg`. `scripts/example-tax.json` next to it is a worked spec.
  - Look at it: `../../../research/course-notes-economics/scripts/preview_svg.sh /tmp/econ-<item> <svg>` writes a PNG you can Read. Check that labels don't overlap, every curve is labelled, and the areas are the ones the text names.
  - The helper's header lists every option. Use them rather than hand-placing points: `"keynesian": {"flat", "kink", "yfe"}` for the Keynesian AS, x/y `"marks"` for an axis label such as Yfe, `"segment": true` for a line drawn only between its two points, `"labelDx"`/`"labelDy"` to nudge a curve label, and `"tone"` on `texts`. Fix every `WARNING:` it prints (a label off the canvas), usually by raising the axis max.
  - Flow diagrams (circular flow, poverty cycle) use the spec's `flow` form. Describe arrows as cause → effect, never "clockwise" or "the same way round": branch paths often run the other way. A payoff matrix or a data table is a KaTeX `array` in the text, not a figure.
- **The figure block's `alt` is exactly the spec's `alt`** (it becomes the SVG `<title>`). `python3 -I ../../../research/course-notes-economics/scripts/check_figures.py . <item>` checks this, and that every SVG matches its spec.
- **Exam conventions**, which every figure follows and the text teaches:
  - **Axes:** label both, e.g. "Price" / "Quantity"; "Average price level" / "Real GDP" (or "Real output"); "Costs, revenue" / "Output". Where the original value matters, mark it P₁, Q₁ or Yp (Yfe).
  - **Curves:** label every one (D, S, S + tax, MSC, MPC, MSB, MPB, AD, SRAS, LRAS, AS, MC, AC, AR = D, MR, D$, S$).
  - **Equilibria:** mark them with dotted lines to both axes. Arrows show the direction of a shift, and the new curve gets a subscript (D₁ → D₂).
  - **Shaded areas** are lettered (a, b, c …) in figures that checks ask about. Shade the welfare-loss triangle so it points to the social optimum.
  - **Geometry:** a linear MR has twice the slope of AR. MC cuts AC at its minimum. LRAS is vertical at potential output. The Keynesian AS has horizontal, upward-sloping and vertical sections.
  - **Draw only diagrams the guide uses.** No kinked demand curve, no productive-efficiency diagram. A diagram the guide lists under another item may appear when a 2022+ mark scheme in your pack rewards it for this topic (e.g. a commodity-price volatility diagram in 4.15); note the mark-scheme id in writer notes.
- **Title and alt text** describe exactly what the SVG shows, curve by curve and area by area (errata rules 33 and 43). Check every label against the text and the alt text. Describe each area by all its boundaries (which curves, and the price and quantity at each corner), never "up to Q₂": surplus areas are often trapezia.
- A figure that only repeats another lesson's diagram links to that lesson instead.

## Numbers and calculations

- **No data booklet.** The guide gives the formulas students must know. Every value comes from the question.
- **The guide's calculations:**
  - SL: PED, YED, PES; GDP and GNI (nominal, real with a deflator, per capita); growth rate; unemployment rate; CPI inflation with weights; real interest rate; price in another currency; currency change; BoP items.
  - HL: CS/PS and welfare-loss areas; price-control and tax/subsidy effects on stakeholders; profit, MC, MR, AC and AR from data; weighted price index; tax paid and average tax rate; the multiplier and its effect on GDP; free-trade, tariff, quota and subsidy areas; opportunity costs for comparative advantage. Lorenz construction from quintile data is a figure, not a verify.
- **Calculators:** Paper 1 has none. Papers 2 and 3 allow one, but a four-function calculator is enough. No keystroke blocks.
- **Formulas:**
  - `learn` formulas carry their name, symbol key and condition on the line (errata rule 32). PED = %ΔQd ÷ %ΔP is negative for a normal demand curve. Say whether you quote its absolute value.
  - The multiplier: the course follows the IB convention that MPC is the share of extra income spent on *domestic* output, so MPC + MPS + MPT + MPM = 1 and 1/(1 − MPC) = 1/(MPS + MPT + MPM). Use whichever the question's data fits, and say this once where MPC is defined (3.17).
- **Accuracy:** follow the question. Otherwise use 2 decimal places for money and ratios and 1 for percentages. Never quote more precision than the data justify (errata rule 37).

## Answers: every example and check carries `verify`

Each example and check carries `"verify": { "kind": …, "truth": …, …options }`. The gate checks the published answer, and every multiple-choice distractor must fail.

- **Calculations:** `exact`, `rounded`, `money` (with `dp`) or `numeric`, with `unit` where it matters. Use `signed` where the sign is the point (PED, a BoP balance).
- **Word answers in multiple choice:** `choice`, with options as words or short phrases. The gate rejects options that are numbers or maths. Diagram areas are written as words ("areas b and c"), and a numeric answer uses a numeric kind. Write distractors from real misconceptions: the pack's mark-scheme lines and the verifier list below.
- **Prose answers in worked examples** ("Define", "Explain", "Using a diagram, explain", "Discuss", "Evaluate", "To what extent", "Recommend"): `explanation`.
  - `requires` lists the marking points as phrases the answer must contain. An entry can be a list of alternatives.
  - `forbids` lists misconception phrases the answer must avoid.
  - **2–5 mark answers:** write the full answer, one marking point per sentence.
  - **10 and 15 marks (Paper 1, Paper 2 (g)) and Paper 3 (b):** write a plan, then one fully written paragraph (the analysis link or the evaluation), then the concluding judgement. Mark which top-band descriptor each part meets. Don't write whole essays.
- **Checks** are multiple choice or numeric only. Test exam skill, not the sentence just read:
  - read a diagram or a data table;
  - pick a shift versus a movement;
  - choose the stakeholder who gains;
  - spot a broken chain of reasoning;
  - calculate.

  Hints nudge without giving the answer away. At least one check per section uses a figure or a table (a KaTeX `array` in the check's prompt counts). This includes the "Evaluate and apply" section; the validator doesn't catch a miss.
- **`truth` is the computation from the question's own data**, not your answer typed back in: `"((90-120)/120)/((6-5)/5)"` for a PED, `"1/(0.2+0.15+0.05)"` for a multiplier, `"0.5*(14-10)*(300-200)"` for a welfare-loss area. A check's key must follow from what the question states (errata rule 28).

## Originality, glossary, length

- **Originality:** invent every example and check from scratch, with different countries, products, contexts and numbers from every pack question. Invented countries are fine. A lint fails any block that shares 3+ numbers with a pack question (2 of them not round), and any 8-word run copied from the pack (including the guide and the Paper 2 extracts).
- **Glossary links:** the first prose use of every planned term you own or use must be a `[[id|label]]` link. `validate-lesson.mjs --fix` adds the links; afterwards read your goals and definition blocks and remove any duplicate or crowded links it added (one link per term per section, at most two in a goal line). Link to terms other items own; never define them. In SL content, don't link a term owned by an AHL lesson: explain it in plain words.
- **Prerequisites:** start from the pack's `prerequisites`.
- **Sections, examples and reading time:**
  - Group related bullets into few teaching sections: 1–3 bullets → 2–3 sections; 4–7 → 3–4; 8+ → 4–6. Count a bullet that lists many separate items (4.9.2's eleven barriers) as several.
  - **List-heavy sections** with no diagram (barriers, policy lists): definition → each item as a short numbered paragraph with its one-line chain → a check that makes the student apply one item to a case.
  - **Worked examples:**
    - two in a section that teaches a calculation or a diagram the papers ask often; one in a short descriptive section. AHL examples don't count towards an SL section's number. When length is tight, turn the second example into a numeric or diagram check rather than cutting it;
    - every section has at least one check;
    - every lesson has at least one "using a diagram, explain" example and one evaluation example;
    - add a calculation wherever the guide lists one.
  - **Length:** run `validate-lesson.mjs --fix`, which sets `readingMinutes`. Aim for 15–25 minutes, up to 30 for list-heavy lessons and exam-skills lessons. In an SL lesson with HL content, the SL path is the binding limit (≤ 25 min) and the HL blocks may take the total to 30. Never more than 35 minutes. Cut repetition and wordy prose before examples, and record any overrun in writer notes.
- **Interactives:** none for this course.
- **Mistakes and exam tips:**
  - Ground them in the pack's mark-scheme lines and the misconceptions below, rewritten.
  - Mistakes and exam tips have no `level` field. In an SL lesson, start an HL-only one with "HL: ".
  - Exam tips use the economics command terms (`command-terms.json`) and say what earns the marks.
  - Name the paper and part where it helps: Paper 1 (a) 10 marks, Paper 1 (b) 15 marks; Paper 2 (a)–(f) and (g); Paper 3 (a) and (b).
- **Takeaways and cheat sheet (the 12-06 short-sheet rules):**
  - The takeaways section holds 3–6 `cheatSheet` rows. Put the two most useful first: the short cheat sheet keeps about two rows per lesson, formulas first, then rules with a condition or trap word. Use `learn` formulas with name, key and condition, and facts that hold on their own (errata rule 1).
  - Diagram rows read "Diagram: …" and name the axes and the curves.
  - Never a fact that restates a formula row.

## Writer: done when

`node scripts/notes/validate-lesson.mjs --course ib-economics <item> --fix` prints PASS for every check, and `check_figures.py . <item>` prints PASS (the checker's Python is `../../../research/aa-course-notes/.venv/bin/python`). Then reply with only:

```
SECTION: <item> <title>
STATUS: done | blocked
COVERAGE: <guide bullet id> -> <section ids>, one line per bullet, diagrams and calculations included
JUDGEMENT CALLS: <scope choices, anything uncertain, or none>
```

## Verifier

Read the lesson blind, against the pack, the guide pages and this brief. Work out every answer yourself and redraw every diagram in your head from its curves.

1. **Accuracy:**
   - Every statement, chain of reasoning, step, answer, option, figure and area is correct economics.
   - Each `verify.truth` is computed from the question's data and matches the question text.
   - Each figure's geometry matches its labels, title and alt text.
2. **General statements.** For every definition, rule, cheat-sheet line, takeaway and exam tip, look for a counterexample or an unstated condition (errata rule 1). Check these classic errors explicitly:
   - **Markets:**
     - "demand rises" for a price fall (it is a movement along the curve);
     - supply "shifts left" by a tax (a per-unit tax shifts it vertically up by the tax);
     - the burden of a tax falls on the more *inelastic* side;
     - a binding price ceiling sits below equilibrium and a binding floor above it;
     - a subsidy lowers the price by the full subsidy only when demand is perfectly inelastic or supply perfectly elastic.
   - **Elasticity:**
     - slope is not elasticity, and PED varies along a straight-line demand curve;
     - PED sign conventions;
     - total revenue rises with a price cut only when demand is price elastic;
     - inferior goods have negative YED, necessities 0–1, luxuries above 1;
     - primary commodities have low PED and PES *relative to* manufactures.
   - **Market failure:**
     - MSC above MPC for a negative production externality; MSB above MPB for a positive consumption externality;
     - the market overproduces demerit goods and underproduces merit goods;
     - the welfare-loss triangle lies between the market and social-optimum quantities;
     - public goods are non-rivalrous *and* non-excludable, and "provided by the government" or "merit good" doesn't make a good public;
     - common pool resources are rivalrous and non-excludable;
     - moral hazard versus adverse selection.
   - **Market power (HL):**
     - every firm maximizes profit where MC = MR, but allocative efficiency is P = MC;
     - perfect competition earns normal profit in the long run, and so does monopolistic competition;
     - a natural monopoly has falling average costs over the whole market demand;
     - concentration ratios measure the share of the largest firms, not their market power directly.
   - **Macroeconomics:**
     - GDP versus GNI (net income from abroad);
     - nominal versus real;
     - the deflator formula;
     - the unemployment rate is unemployed ÷ labour force (not population);
     - the natural rate excludes cyclical unemployment;
     - disinflation (falling inflation) versus deflation (a falling price level);
     - cost-push versus demand-pull diagrams;
     - LRAS vertical at potential output; Keynesian AS shape and gaps;
     - the monetarist/new classical self-correction claim stated as that school's view.
   - **Policy:**
     - the central bank sets monetary policy and the government fiscal policy;
     - expansionary versus contractionary direction;
     - real interest rate ≈ nominal − inflation;
     - quantitative easing described correctly;
     - multiplier formula conditions;
     - crowding out via interest rates;
     - automatic stabilizers need no new decision;
     - supply-side policies shift LRAS, and some of them also shift AD.
   - **Inequality:**
     - a Gini of 0 is perfect equality;
     - a Lorenz curve further from the diagonal is more unequal;
     - a progressive tax has an average rate that rises with income;
     - equality versus equity;
     - absolute versus relative poverty.
   - **Trade and the BoP:**
     - comparative advantage comes from opportunity cost, not absolute output;
     - tariff areas: consumer loss, producer gain, government revenue, two welfare-loss triangles;
     - trade creation versus diversion;
     - a depreciation makes exports cheaper abroad and imports dearer at home;
     - the BoP sums to zero, and a current-account deficit is not a "BoP deficit";
     - the Marshall–Lerner condition is that the sum of the PEDs for exports and imports is greater than 1;
     - the J-curve worsens the deficit first.
   - **Development:**
     - growth versus development;
     - HDI components;
     - GNI per capita at PPP;
     - correlation versus causation in development data;
     - aid and FDI effects stated as possible, with their conditions.
3. **Real-world facts:** each example is correctly named, dated and described. Check it against the source in the writer notes, or one you find. Remove any claim you can't confirm.
4. **Coverage and levels:**
   - every guide bullet, listed diagram and listed calculation is taught and covered by a goal at its level;
   - HL content is marked, and the SL path stands alone;
   - nothing beyond the 2022 guide is presented as required.
5. **Exam fit:**
   - command terms are used as `command-terms.json` defines them;
   - definitions earn 2 marks;
   - explanation examples match their marks;
   - exam tips about marks match the markbands and mark schemes (errata rule 38).
6. **Teaching:**
   - a stuck 16-year-old could follow it;
   - checks test exam skill and their hints help;
   - figures match the text and the alt text.
7. **Originality:** no pack set-up, extract wording, country-and-number combination or guide wording reused.

Run `validate-lesson.mjs` and `check_figures.py`, preview every figure with `preview_svg.sh` and read the PNGs, and probe one example or multiple-choice id with a wrong answer: `../../../research/aa-course-notes/.venv/bin/python scripts/notes/check-math.py --course ib-economics --verify <item> <id> '<wrong answer>'` must FAIL.

**You fix minors yourself.** Edit only this item's lesson, glossary and figure files, re-run `validate-lesson.mjs` until it passes, and list each fix. **Don't fix criticals:** report them with the correct economics, and a fixer will act on them.

- **critical:**
  - wrong economics, a wrong answer, a wrong figure or a wrong diagram geometry;
  - a general statement that is false as written;
  - an unsourced or false real-world claim;
  - a bullet, diagram or calculation not taught;
  - HL content unmarked in an SL lesson;
  - a `truth` that isn't computed from the question;
  - copied pack set-ups;
  - anything that would leave a student unable to follow the lesson.
- **minor:** everything else worth fixing.

Reply with only:

```
SECTION: <item>
VERDICT: pass | minor-fixed | critical
CRITICAL: <numbered: json path — what is wrong, with the correct economics — the fix>, or none
FIXED: <numbered minors you fixed>, or none
CHECKS: validate-lesson <PASS/FAIL>; wrong-answer probe <FAILED as expected / passed wrongly>
```

## Format traps (found in the pilot)

- **Dollar signs.** `$` delimits KaTeX everywhere, and the checkers split on every `$`, including `\$`. In prose (`explanation` answers, `requires`/`forbids` phrases, `choice` options) write "dollars" or "3 dollars"; keep `\$` inside maths only. In a KaTeX `array` or `\text{}` write currencies as words ("\text{euros}"); `€` there makes KaTeX warn.
- **`choice` options** are words: each needs a word of 3+ letters and no maths. Write "the 7 to 9 band", "Q₂" (Unicode subscripts), "areas b and d".
- **No markdown bold or italics** in text blocks: the renderer doesn't draw them. Start a line with a label word and a full stop ("Stakeholders. …") instead.
- **Tables:** a data table is a KaTeX `array` in its own text block (teaching), or inside the check prompt (when the check reads it).
- **`papers`** comes from the pack's `paperCounts` at both levels: an SL lesson whose topic HL Paper 3 examines lists P3 too.
- **Welfare-loss and surplus questions** state their assumptions in the question itself (no externality, straight-line curves), so the key follows from what is written.
- **Incidence and elasticity claims** name both sides: "demand is less elastic than supply", never "demand is elastic" alone.
- **Paper 1 sets no calculations** and has no calculator. Its examples use simple numbers, and tips must not imply Paper 1 asks for calculations.
- **Dated figures** from a body that revises its estimates (CBO, IMF, World Bank) name the report and its year.
- **A term owned by another item** gets a glossary link and, if needed, a one-line reminder, never a `definition` block.
- **The 10/15-mark model answer** is always three visibly separate parts: the plan, one fully written paragraph (analysis or evaluation), then the concluding judgement in its own block, each tagged with the top-band descriptor it meets. A verifier treats a merged one as a minor to fix.
- **Paper 2 (c)–(f) 4-mark questions** ("Using a diagram, explain"): a correct diagram OR an accurate explanation earns 1–2; both earn 3–4. Worked examples show both, and say so.
- **IB rubric stems** ("Using real-world examples, evaluate the view that…") trip the 8-word copy lint. Vary the stem ("…evaluate whether…", "Discuss the extent to which…"); the command term is what matters.

## Exam-skills lessons (5.1–5.4)

The content-lesson shape doesn't apply. A skills lesson teaches how one paper is answered and marked, from the guide's assessment pages, the markbands and the pack's full mark schemes:
- what the paper is (time, marks, choice of questions, calculator or not, SL/HL) and how marks split by part;
- what each markband level asks for, turned into what a student writes, keeping the markband's words where they matter; mark caps from 2022+ mark schemes worded as "mark schemes have capped…", not as fixed rules;
- a time plan and a reusable answer plan per question type;
- worked examples on invented questions from different units: the plan, one fully written paragraph per part type, and which descriptor each part meets;
- checks that test exam judgement: which answer reaches which band, what is missing, which example fits, what a command term asks for;
- the commonest ways marks are lost, from the mark schemes' caps and N.B. lines.
- mark caps and command-term frequencies tallied across the bank's full 2022+ mark schemes (`src/data/production/ib-economics-{sl,hl}.json`, `markschemeTranscript`), not the pack's sample: write "usually capped at N", with the exceptions;
- the markband's own verbs ("identified", "included", "partly explained"), not synonyms; a weak and a strong version of the same paragraph side by side, each tagged with its band.
3–4 sections, ≤ 30 minutes, no "Evaluate and apply" section. Link content lessons with `{{lesson:x.y}}` instead of re-teaching theory.
