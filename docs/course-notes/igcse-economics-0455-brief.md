# IGCSE Economics 0455 notes: writer and verifier brief

This brief covers one lesson per item of Cambridge IGCSE Economics 0455, **syllabus for exams in 2027, 2028 and 2029**: 55 content lessons (topics 1–6, one per syllabus section, with large sections split as x.y.1, x.y.2 …) and 3 exam-skills lessons (topic 7). One tier: no Core/Extended, no level marks anywhere.

**Audience:** students aged 14–16, including students who are stuck and learning the section from this lesson alone. An IGCSE Economics teacher will review the lessons.

**Read first:**
- `docs/course-notes/aa-style-guide.md` §1–4, §6, §7, §9, §10, §13, §16 and §19 only: voice, lesson shape, blocks, worked examples, checks, glossary, links, mistakes, figures and the "don't" list. Skip the rest (no interactives, no calculator snippets, no levels). Everything you read applies unless this brief says otherwise.
- **`docs/course-notes/review-errata.md`**: the errors owner reviews caught in earlier courses. Build to them from the start; the verifier checks every rule that applies. The ones that bite an economics course: 1, 9, 28, 32, 33, 34, 37, 38, 41, 44, 46–55, 60, 61, 64, 67–72.

**Examples of the standard (copy their shape and depth, not their content or IB scope):** `src/content/notes/ib-economics/lessons/2-7.json` and `2-10.json` (diagram lessons with drawing steps, checks that read diagrams and tables, explanation examples). They are IB (older students, HL blocks, Paper 1/2/3 essays): this course is simpler, shorter and has no levels.

## Inputs

Research lives outside the repo: `R=/Users/sakshamgoel/Documents/ProjectsInternships/research/course-notes-0455`.

| What | Where |
|---|---|
| Your item, e.g. `2.6.1` (dashed `2-6-1`) | the task message |
| Source pack | read it with `python3 $R/scripts/pack_digest.py <item>` (syllabus lines, glossary duties, prerequisites, **past Paper 2 decisions**, 8 Paper 1 + 4 Paper 2 questions with mark schemes; `--all` for every question, `--contexts` for every set-up and option grid, `--grep WORD`). The full pack `$R/packs/<dashed>.json` is what the originality lint checks. *Never copy question text, set-ups, data, option grids or the syllabus wording.* |
| Syllabus (2027–2029) | `$R/sources/718148-2027-2029-syllabus.txt` (subject content pp. 11–26; command words p. 29) |
| 2027 specimen papers | `$R/sources/718808-2027-specimen-paper-1.txt`, `718809-…-paper-2.txt`, mark schemes `718804-…`, `718805-…` (Table A: the levels for part (d)) |
| Items | `src/content/notes/igcse-economics-0455/items.json` (each lesson's syllabus lines and bank labels) |
| Format and rules | `src/lib/course-notes/types.ts`, `validate.ts`, `inline.ts`; `scripts/notes/verify_kinds.py` (the `KINDS` table and the docstrings of `k_explanation`, `k_choice`, `k_money`, `k_rounded`) |
| Diagram helper | `$R/scripts/diagrams.py` (usage at the top of the file; `$R/scripts/example-tax.json` is a worked spec) |

## Outputs (only these files; several writers share the worktree)

1. `src/content/notes/igcse-economics-0455/lessons/<dashed>.json`, with `"edition": "igcse-economics-0455-2027"`, `"item"`, `"topic"` and `"level": "0455"` as in `items.json`.
2. `src/content/notes/igcse-economics-0455/glossary/<dashed>.json`. It holds `TODO:` stubs for the terms the glossary plan says you own. Write a real definition for every one. Don't add terms the plan doesn't list, and don't touch other items' glossary files.
3. `src/content/notes/igcse-economics-0455/figures/<dashed>-<what>.svg`, made with the diagram helper (see Figures), and their specs in `$R/figure-specs/<figure id>.json`.
4. `$R/writer-notes/<dashed>.md`, only for a deliberate deviation or a real-world source: one line each.

Never run git, vitest, `build-content-index.mjs` or `write-receipts.mjs`. No sidecars: every answer fits a verify kind.

**The gate** (this worktree sits under `.claude/worktrees`, so the research path is passed in):

```
export AA_RESEARCH_DIR=/Users/sakshamgoel/Documents/ProjectsInternships/research AA_NOTES_PYTHON=/Users/sakshamgoel/Documents/ProjectsInternships/research/aa-course-notes/.venv/bin/python
node scripts/notes/validate-lesson.mjs --course igcse-economics-0455 --fix <item>; \
  $AA_NOTES_PYTHON -I $R/scripts/check_figures.py . <item>; python3 $R/scripts/lint_practice.py . <item>
```

Run the three together in one call and fix every failure from that one output before re-running.

## Scope: the 2027–2029 syllabus

- **Cover exactly the syllabus lines in your item**, every line, at IGCSE depth. Respect its limits: "demand and supply diagrams relating to market failure are not required" (2.9: no MSC/MSB/welfare-loss diagrams); "diagrams / perfect or imperfect competition theory are not required" for competitive and monopoly markets (3.7: no cost/revenue curve diagrams there).
- **IGCSE 0455 has no AD/AS model, no multiplier, no Lorenz curve or Gini, no cross or income elasticity, no MR/MC.** Don't use them, even in an aside. Macro chains use "total demand" (the syllabus's words), employment, output and the price level in prose.
- **Content the 2027 syllabus removed** stays out (the pack's `assessment.changes2027` lists it): fixed exchange rates, the claimant count, principles of taxation (Adam Smith's canons), forms of business organisation (sole trader, plc), causes and forms of growth of firms, population pyramids, the "role of government" topic, changing patterns of employment, deflation beyond its definition, mobility of land, capital and enterprise. Older pack questions (syllabus 2020–2026 or 2017–2019) may examine these: use them for style only. New 2027 content is in your lines (e.g. environmental sustainability as a macro aim, minimum-wage diagrams, types of merger, ATC diagrams for economies of scale, seasonal unemployment, reasons for buying and selling currencies): teach it fully even though few past questions exist.
- **Split items.** A split lesson teaches only its own lines and links its sibling with `{{lesson:x.y.z}}` where it needs it. The two halves share a pack: compare your examples and checks with the sibling's lines so neither repeats the other.
- **Prerequisites:** start from the pack's `prerequisites`; cite with `{{lesson:x.y}}` only a lesson that teaches the point (errata 35).

## Papers (from 2027)

| Paper | What |
|---|---|
| 1 | 40 four-option multiple-choice questions on all content, 1 hour, 40 marks. Calculations and diagrams appear. Calculator allowed. |
| 2 | Structured questions, 2 hours, 80 marks, calculator allowed. **Section A:** one compulsory 20-mark question on unseen text and data about a real economy, parts (a)–(f) (specimen: (a) Calculate 2, (b) Identify 2, (c) Explain one 2, (d) Draw/Explain with a diagram 4, (e) Analyse the relationship in the data 4, (f) Discuss 6). **Section B:** three of four 20-mark questions, each (a) Define/Identify 2, (b) Explain two 4, (c) Analyse 6, (d) Discuss 8 (Table A levels). |

Bank questions from 2020–2026 used the older shapes (Paper 1: 30 questions; Paper 2: a 30-mark Section A with parts up to (h)). Name the paper style where it helps ("a Paper 1 question", "Paper 2 (b) asks for two explained reasons", "part (d) Discuss is marked by levels").

**Paper 2 Table A (part (d), 8 marks):** Level 3 (6–8): a reasoned discussion that accurately considers two sides, with clear and logical analysis; one side may be deeper, but both are developed; may point out uncertainties. Level 2 (3–5): reasoned discussion with clear analysis, may be one-sided or lack depth. Level 1 (1–2): relevant definitions or statements not developed. Model answers teach Level 3.

## Lesson shape (every content lesson)

1. **Each teaching section** runs: a short everyday situation (one or two sentences: a café, a bus company, a government, a worker), then the `definition` block for a term you own, then the idea, then (where the syllabus asks for a diagram) the figure plus **numbered drawing steps** (axes → original curves → equilibrium → the change → new equilibrium → labels), then the chain of reasoning, then a check.
2. **Chains of reasoning:** cause → mechanism → effect, one link per sentence ("Interest rates rise, so borrowing costs more, so households spend less on cars, so firms sell fewer and may cut output and jobs"). Paper 2 awards the links, not the end point.
3. **Worked examples by paper type**, spent where the pack's questions cluster:
   - a calculation wherever the syllabus lists one (PED, PES, costs, revenue, profit, budget balance, unemployment rate, inflation from a price index, current account balances, percentage changes, exchange-rate conversions), with `exact`, `rounded` or `money` verify;
   - an "Explain two …" (4 marks) answer: two points, each identified then developed;
   - an "Analyse …" (6 marks) answer: two or three developed chains (with a diagram where the question asks for one);
   - a "Discuss whether or not …" answer (6 or 8 marks): see "Discuss and decide" below.
4. **Closing section "Discuss and decide"** in every content lesson whose topic Paper 2 (d) can ask about (nearly all): the arguments on each side for this topic, what the outcome **depends on** (size of the change, elasticity, time period, who is affected, how the policy is funded, the state of the economy), and one full model answer to an invented "Discuss whether or not …" question, written as three visibly separate blocks: the case for (analysis), the case against (analysis), then a judgement that says what the answer depends on. Tag each block with the Table A wording it meets. An 8-mark model answer is about 200–260 words: write it in full (IGCSE answers are short enough).
   - **Choose the decision against the pack's `decisions` list (errata 70):** the digest prints every past Paper 2 Discuss/Analyse part on your labels. Your model question must not be one of those decisions in new words, nor the same policy-and-outcome pair with the market swapped. Pick a different policy, group, market or direction, and say in writer notes which past decisions you avoided.
5. **Diagrams owned elsewhere** (a basic demand and supply market) are linked to the lesson that teaches them; redraw only the version this lesson needs.

## Economics writing (Cambridge IGCSE style)

- **The syllabus's terms:** "extension/contraction in demand" for a movement along the curve (a price change), "increase/decrease in demand" for a shift; the same for supply. "Price elasticity of demand (PED)", "perfectly inelastic", "unitary", "perfectly elastic". "Total demand" in macro. "Real GDP", "real GDP per head", "Human Development Index (HDI)", "Consumer Prices Index (CPI)", "labour force survey". "Producers/firms". UK spelling (labour, specialisation, organisation, privatisation).
- **Definitions** earn 2 marks: every `definition` block and glossary entry states both elements a mark scheme wants ("Opportunity cost is the next best alternative forgone when a choice is made"; "the next best" is the second element).
- **Precision the mark schemes reward:** a price change causes a movement along the curve, never a shift of that curve; a tax on producers shifts supply to the left (up by the tax per unit); a subsidy shifts supply to the right; demand curves slope down because of the price effect only; "ceteris paribus" when a statement needs other things equal; a depreciation makes exports cheaper in foreign currency and imports dearer at home.
- **Evaluation handles** (for "Discuss"): short run versus long run; who gains and who loses (consumers, workers, producers/firms, government, the environment, other countries); the size of the change and elasticity; how it is funded and its opportunity cost; time lags; whether the government has the information; the state of the economy (recession or boom). Always end with a judgement that says what the answer depends on.
- **Real-world examples:** Paper 2 gives its own case material, and Section B lets students use examples they know, so lessons use invented contexts with plausible numbers. A real country, firm or policy may appear only as a stable one-line illustration you can source (put the URL in writer notes). No live statistics (today's interest rate, a current exchange rate, this year's inflation). Invented countries and currencies are fine.
- **Money and units:** amounts with a currency symbol or a currency named in the question ($, €, £, ₹ or an invented currency). Percentages with %. Quantities with their units ("kg per week", "units per month"). Indices (CPI, HDI) have no unit; an index's base year is 100.

## Numbers and calculations

- **No formula sheet.** The syllabus expects students to know: PED = %Δ quantity demanded ÷ %Δ price; PES = %Δ quantity supplied ÷ %Δ price; % change = (new − old) ÷ old × 100; TC = FC + VC; ATC = TC ÷ output; AFC = FC ÷ output; AVC = VC ÷ output; TR = price × quantity sold; AR = TR ÷ quantity (= price); profit = TR − TC; budget balance = government revenue − government spending (negative = deficit); unemployment rate = unemployed ÷ labour force × 100; inflation rate = % change in the CPI; current account balance = the sum of trade in goods, trade in services, primary income and secondary income balances; real GDP per head = real GDP ÷ population. Each `learn` formula row carries its name, its symbol key and any condition on the same line (errata 32).
- **PED sign:** PED for a normal downward-sloping demand curve is negative. Cambridge mark schemes accept the value with or without the minus sign for most questions; the lessons write the sign and say once (2.6.1) that it is often quoted as a positive number. Elasticity is not the slope: on a straight-line demand curve PED changes along the curve.
- **Index numbers and percentages:** a rise from 120 to 126 in an index is a 5% rise, not 6 percentage points; a fall in the inflation rate means prices rise more slowly, not that they fall (that is deflation).
- **Weighted price index (CPI):** IGCSE papers set simple weighted-index sums (weights × price relatives ÷ total weights); include one where 4.7.1 teaches the CPI.
- **Accuracy:** follow the question; otherwise 2 decimal places for money, 1 for percentages, 2 for elasticities, and never more precision than the data justify (errata 37). **Every calculated check states its precision in the prompt and publishes the rounded value with `tolerance: 0`** (errata 67); a whole-number answer says so.
- **In `verify.truth`, write the computation from the question's data:** `"((90-120)/120)/((6-5)/5)"` for a PED, `"(5600-4000)/4000*100"` for a percentage change, never your answer typed back in. A check's key must follow from what the question states (errata 28).
- **Calculators** are allowed in both papers. No keystroke blocks.

## Answers: every example and check carries `verify`

- **Calculations:** `exact`, `rounded` (with `dp` or `sf`), `money` (with `dp`), or a `numeric` check, with `unit` where it matters and `signed: true` where the sign is the point (a PED, a deficit, a fall).
- **Word answers in multiple choice:** `choice`, options as plain words or short phrases. Each option needs a word of 3+ letters and no maths; write "areas a and b", "D₂", "P₁" with Unicode subscripts. Distractors come from real misconceptions (the pack's mark schemes and Paper 1 options, the verifier list below).
- **Prose answers in worked examples** ("Define", "Explain", "Analyse", "Discuss"): `explanation`. `requires` lists the marking points as phrases the answer must contain (an entry can be a list of alternatives); `forbids` lists misconception phrases ("demand increases" for a price fall, "a tax shifts demand"). Write the answer as a full-mark response, one marking point per sentence, matching the marks. Phrases aren't tied to parts (errata 59): give each its direction, or split the parts.
- **Checks** are multiple choice or numeric only.
- **JSON quoting:** a double quote inside a string is `\"`. Edit lessons with the Edit tool or Python's `json.load`/`json.dump`; never build JSON in a Python raw string.

## Practice that is exam-ready (errata 45–72)

- **A check applies the idea** to a new case: a new market, a new data table, a diagram to read, a policy to trace, a calculation. Never ask a student to recognise a sentence they just read.
- **At least one check per section reads a figure or a table** (a KaTeX `array` in the check's prompt counts), including the "Discuss and decide" section (e.g. which argument fits which side, which point is analysis rather than assertion, which data line supports a judgement).
- **Paper 1 style:** about half of each lesson's checks should look like Paper 1 items: four options, one key, distractors from real slips (a shift where a movement is right, the wrong direction, the reverse ratio, a true statement that doesn't answer the question, the percentage-point slip).
- **A check is never the worked example above it again** (rules 48, 60): change the deciding condition, not just the numbers, and its answer must not be printed anywhere above it in the section.
- **Hints name the method, never the deciding fact** (rules 45, 46): "Work out the percentage change in quantity first", not "quantity fell by 20%".
- **Four options, each a real slip** (rule 47; three when no fourth real slip exists). The explain traces the most tempting wrong option to its slip, and that slip's number is recomputed. A wrong option has a different value from the key (rule 53).
- **The key never stands out** (rules 47, 54): not more than about 1.4 times the longest distractor; not the only option with "because", "so", "only", "may", "depends" or another qualifier; not the only negated or only affirmative one; not the union of the distractors or the extreme value; the distractors don't all share a phrase the key lacks. `lint_practice.py` flags most of these.
- **Include the exam's reverse question** where the topic has one (rule 56): from a PED value and a price change back to the change in quantity; from the new equilibrium back to which curve shifted; from TR and price back to quantity; from a change in an exchange rate back to its cause; from CPI values back to the inflation rate.
- **Avoid number collisions** (rule 55): no two quantities with the same value in one question.
- **Multi-part worked examples:** the ANSWER line covers every part and the verify checks every part (rule 49).

## Figures (diagrams)

- **Every diagram the syllabus lists for your item** is a figure made with `diagrams.py`; never hand-write or hand-edit an SVG. The 0455 diagrams: the PPC (points under/on/beyond, movements, shifts); demand and supply curves (movements, shifts, equilibrium, shortage and surplus at a disequilibrium price); demand and supply curves for different PED and PES (perfectly inelastic, unitary as a curve, perfectly elastic); total spending/revenue as a rectangle P × Q; maximum and minimum prices; an indirect tax and a subsidy shifting supply; the labour market (wage rate / quantity of labour; a national minimum wage); an ATC curve showing economies and diseconomies of scale; cost curves against output (TC, FC, VC; ATC, AFC, AVC); the foreign exchange market (price of the currency against the quantity of the currency). Nothing else (no AD/AS, no MSC/MSB, no MR/MC).
  - Write the spec to `$R/figure-specs/<figure id>.json`, render it with `python3 -I $R/scripts/diagrams.py <spec> src/content/notes/igcse-economics-0455/figures/<figure id>.svg`, then preview it: `zsh $R/scripts/preview_svg.sh /tmp/0455-<dashed> <svg files>` and Read each PNG. Labels must not overlap, every curve is labelled, the areas are the ones the text names. Fix every `WARNING:` the helper prints.
  - Use the helper's options rather than hand-placing points: `"smooth": true` curves (PPC, ATC), `"vertical"`/`"horizontal"` lines (perfectly inelastic/elastic, minimum wage), `"segment": true`, `"labelDx"`/`"labelDy"`, x/y `"marks"`, `"drops"` with `xlabel`/`ylabel`, lettered `"areas"`, `"arrows"`.
  - A unitary-elastic demand curve is a rectangular hyperbola (P × Q constant), never a straight line: draw it `smooth` through points with equal P × Q, or don't draw it.
- **The figure block's `alt` is exactly the spec's `alt`** (it becomes the SVG `<title>`); `check_figures.py` checks this and that every SVG matches its spec.
- **Exam conventions** every figure follows and the text teaches: label both axes ("Price ($)" / "Quantity (kg per week)"; "Wage rate" / "Quantity of labour"; "Price of currency in $" / "Quantity of currency"; "Average total cost" / "Output"); label every curve (D, S, D₁, D₂, S + tax, S with subsidy, ATC, PPC); dotted lines from each equilibrium to both axes with P₁/Q₁, P₂/Q₂; an arrow for the direction of a shift; lettered shaded areas only where a check asks about them.
- **Title and alt text** describe exactly what the SVG shows, curve by curve (errata 33, 43); describe each area by all its boundaries.

## Originality, glossary, length

- **Originality:** invent every example and check from scratch, with different markets, products, countries and numbers from every pack question (rule 61: a pack set-up reused without numbers is still copied, and so is a pack option grid in any order, rule 64; `pack_digest.py --contexts` lists them all). A lint fails any block that shares 3+ numbers (2 not round) with one part of a pack question, and any 8-word run copied from the pack, syllabus lines included. Cambridge's own stems ("Discuss whether or not …", "Explain two reasons why …") are fine: the lint skips only the run, so keep the rest of the question original.
- **Glossary links:** the first prose use of every planned term you own or use must be a `[[id|label]]` link; `--fix` adds them. Then read your goals and definition blocks and remove any duplicate or crowded link it added (one link per term per section, at most two in a goal line), and check each first link sits in teaching text, not in a hint or an explain. Link to terms other items own; never define them. A definition you own covers every case the course uses it for (rule 57).
- **Sections and examples:** group lines into few sections: 1–2 lines → 2–3 sections; 3–5 → 3–4; 6+ → 4–5. About 4–6 worked examples per lesson, spent where the pack's questions cluster; at least one `explanation` example and one calculation where the syllabus lists one. Every section has at least one check.
- **Length:** `--fix` sets `readingMinutes`. Aim for 15–25 minutes; up to 30 for a heavy lesson (many lines, several diagrams). Never more than 32. Keep each check to about 60–80 words including its explain. If you're over, cut repetition and wordy prose first, never the only example of a question type.
- **Interactives:** none.
- **Mistakes and exam tips:** ground mistakes in the pack's mark schemes and Paper 1 distractors, rewritten. Exam tips use the syllabus command words (`command-terms.json`: Analyse, Calculate, Define, Describe, Discuss, Explain, Give, Identify, State) and say what earns the marks; check any claim about marks against the pack's mark schemes (errata 38, 69: name the session or say "recent mark schemes").
- **Takeaways and cheat sheet:** the takeaways section holds 3–6 `cheatSheet` rows, the two most useful first (formulas, then rules with their condition or trap word). Diagram rows read "Diagram: …" and name the axes and the curves. Flag each fact once. A flagged line must be true read alone (errata 1, 32, 40).

## Format traps

- **Dollar signs.** `$` delimits KaTeX everywhere, and the checkers split on every `$`, including `\$`. In prose, `explanation` answers, `requires`/`forbids` phrases and `choice` options write "dollars" or "3 dollars" (or another currency word); keep `\$` inside maths only. In a KaTeX `array` or `\text{}` write currencies as words or as `\$` inside the maths.
- **No markdown bold or italics** in text blocks: the renderer doesn't draw them. Start a line with a label word and a full stop ("Who gains. …") instead.
- **Tables:** a data table is a KaTeX `array` in its own text block (teaching) or inside the check prompt (when the check reads it).
- **`papers`** lists `P1` and `P2` (every content lesson is examined on both).
- **`rounded` and `exact` read the value after the last `=`**, so prose goes before the maths.

## Exam-skills lessons (7.1–7.3)

The content-lesson shape doesn't apply. A skills lesson teaches how one paper is answered and marked, from the 2027 syllabus's assessment pages, the specimen papers and mark schemes, and the pack's real mark schemes (whole texts in `$R/extract/ms-full/`):
- what the paper is (time, marks, number of questions, choice, calculator) and how marks split by part;
- for Paper 2, what each part's command word asks for and how it is marked (point marking for (a)–(c); Table A levels for (d) and the Section A Discuss part), with the mark scheme's own words where they matter ("identification", "development", "two sides", "reasoned"); claims about marks tallied across the bank's real mark schemes, worded "recent mark schemes …" with the session when it varies (errata 38, 69);
- a time plan and a reusable answer plan per question type;
- worked examples on invented questions from different topics, with a weak and a strong answer side by side, each tagged with the marks or level it earns;
- checks that test exam judgement: which answer earns which marks, what is missing, what a command word asks for, which diagram label is wrong;
- the commonest ways marks are lost, from the mark schemes' guidance lines (e.g. "if more than two given, only the first three are considered", unlabelled axes, one-sided discussions).
3–4 sections, ≤ 30 minutes, no "Discuss and decide" section. Link content lessons with `{{lesson:x.y}}` instead of re-teaching theory. 7.1 practises Paper 1 technique (eliminating options, calculation items, diagram items, "which is NOT" items); 7.2 Section A (using the data: quoting and manipulating figures, "analyse the relationship" with an exception, the 6-mark Discuss using the source); 7.3 Section B (define, explain two, analyse with a diagram, the 8-mark Discuss) and drawing diagrams for marks.

## Writer: done when

The gate prints PASS for every check, `check_figures.py` prints PASS, and `lint_practice.py` prints 0 flags (or each remaining flag is a deliberate choice you list under JUDGEMENT CALLS). Then reply with only:

```
SECTION: <item> <title>
STATUS: done | blocked
COVERAGE: <syllabus line id> -> <section ids>, one line per line
DECISIONS AVOIDED: <the pack decisions your Discuss model answer and checks steer clear of>
JUDGEMENT CALLS: <scope choices, anything uncertain, or none>
```

## Verifier

Read the lesson blind, against the pack, the syllabus pages, `review-errata.md` and this brief. Work out every answer yourself and redraw every diagram in your head from its curves.

1. **Accuracy:** every statement, chain of reasoning, step, answer, option, figure and area is correct economics at IGCSE level; each `verify.truth` is computed from the question's data and matches the question text; each figure's geometry matches its labels, title and alt text.
2. **General statements.** For every definition, rule, cheat-sheet line, takeaway, mistake and exam tip, look for a counterexample or an unstated condition (errata 1, 68: test it against every example and table in the same lesson). Check these classic errors explicitly:
   - **Basic problem and PPC:** scarcity is finite resources against unlimited wants (not "shortage"); a free good has zero opportunity cost (air, sea water), not "free of charge to the user" (a public park is an economic good); opportunity cost is the *next best* alternative, one item, not all alternatives; a point inside the PPC means unemployed or inefficiently used resources; a point outside is unattainable *now*; a movement along the PPC has an opportunity cost; an outward shift needs more or better resources or technology, not fuller use of existing ones; a PPC is curved (concave) because resources are not equally suited to both goods.
   - **Factors of production:** land includes all natural resources (sea, minerals, forests); capital is man-made goods used to make other goods (not money); enterprise takes risks and organises the other factors, its reward is profit; interest is the reward to capital.
   - **Demand and supply:** a change in the good's own price moves along the curve (extension/contraction), every other influence shifts it; a fall in the price of a substitute decreases demand; a rise in the price of a complement decreases demand; an increase in costs of production decreases supply; a tax shifts supply, never demand; at a price above equilibrium there is a surplus (excess supply), below it a shortage (excess demand); the price mechanism removes them by price changes; a shift in demand and a shift in supply together make one of price or quantity uncertain unless the sizes are given.
   - **Elasticity:** PED = %ΔQd ÷ %ΔP (not ÷ the absolute change); inelastic is between 0 and 1 in absolute value, elastic above 1, unitary exactly 1; perfectly inelastic demand is a vertical line (PED 0), perfectly elastic horizontal (infinite); slope is not elasticity; total spending rises with a price cut only when demand is elastic, and is unchanged when unitary; the determinants of PED are substitutes (number and closeness), proportion of income, necessity/luxury or habit, time period, and the definition of the market (a brand is more elastic than the product); PES determinants: spare capacity, stocks, time period, mobility of factors, ease of storage; perishable goods have inelastic supply in the short run.
   - **Market failure (no diagrams):** social cost = private cost + external cost; social benefit = private benefit + external benefit; a demerit good is over-consumed because consumers underestimate its harm (information failure), a merit good under-consumed because they underestimate its benefit; public goods are non-rival **and** non-excludable, so the free-rider problem stops private provision (government provision or "free to use" doesn't make a good public; education and healthcare are merit goods, not public goods); monopoly can restrict supply and raise price.
   - **Intervention:** a maximum price works only below equilibrium (it causes a shortage), a minimum price only above (it causes a surplus); an indirect tax raises price by less than the tax unless demand is perfectly inelastic or supply perfectly elastic; a subsidy lowers price by less than the subsidy except in those cases; who bears more of a tax depends on PED and PES; privatisation moves ownership to the private sector, nationalisation to the public sector; regulation is rules, not a tax.
   - **Money and banks:** functions are medium of exchange, unit of account, store of value, standard of deferred payment; characteristics include acceptability, durability, portability, divisibility, homogeneity (uniformity) and scarcity; the central bank is the government's bank and banker to banks, issues notes and coins, and usually sets the interest rate (it is not the government); commercial banks accept deposits, lend and aim for profit.
   - **Households and workers:** higher interest rates encourage saving and discourage borrowing; higher income raises spending and saving (saving rises as a share of income); wage and non-wage factors; demand for labour is derived demand; trade unions bargain collectively; a national minimum wage above the equilibrium wage can cause unemployment (excess supply of labour) and below it has no effect; division of labour raises productivity but can bore workers and make output depend on each stage.
   - **Firms:** a horizontal merger joins firms at the same stage of the same industry, vertical at different stages (backward towards suppliers, forward towards customers), conglomerate in unrelated industries; internal economies of scale lower a firm's average cost as it grows, external ones come from the industry's growth; diseconomies raise average cost; productivity is output per worker (or per factor) per period, production is total output; fixed costs don't change with output in the short run; ATC = AFC + AVC; AFC falls as output rises; profit = TR − TC.
   - **Market structures (no diagrams):** a competitive market has many firms, low barriers to entry, similar products and little control over price; a monopoly is a single seller (legally, a firm with a large market share), with high barriers; monopoly can bring economies of scale and spending on research as well as higher prices and less choice.
   - **Macroeconomy:** the six aims (growth, low unemployment, low and stable inflation, balance of payments stability, redistribution of income, environmental sustainability); a budget deficit is spending greater than revenue *in a year* (not the national debt); progressive tax: the *percentage* of income paid rises as income rises; regressive: the percentage falls (an indirect tax is usually regressive); direct taxes are on income and wealth, indirect on spending; expansionary fiscal policy is lower taxes or higher spending; monetary policy changes interest rates, the money supply or the exchange rate; supply-side policy aims to raise the quantity or quality of resources (productive capacity); economic growth is an increase in real GDP; a recession is two consecutive quarters of falling real GDP; unemployment rate = unemployed ÷ labour force (not population); the labour force survey counts people without a job who are actively seeking work; frictional (between jobs), structural (decline of an industry, mismatch of skills or location), cyclical (lack of total demand in a downturn), seasonal (time of year); inflation is a sustained rise in the general price level; deflation a sustained fall; a fall in the inflation rate is not deflation; CPI uses a basket with weights from household spending; demand-pull vs cost-push; inflation redistributes from savers and lenders to borrowers when interest rates don't keep up.
   - **Development:** real GDP per head ignores distribution, non-market output and quality of life; HDI combines life expectancy, education (mean and expected years of schooling) and GNI per head; absolute poverty is income too low for basic needs, relative poverty is low income compared with others in the same country; birth rate and death rate are per thousand of the population per year; net migration = immigration − emigration; optimum population is the size that gives the highest output (income) per head with the existing resources and technology.
   - **Trade:** specialisation by country is based on lower opportunity cost or lower costs of production; free trade has no restrictions; a tariff is a tax on imports, a quota a physical limit, an embargo a ban; protection raises prices for domestic consumers and may invite retaliation; MNCs operate in more than one country; a floating exchange rate is set by demand and supply of the currency; appreciation raises the currency's value; higher interest rates attract hot money and raise demand for the currency; a depreciation makes exports cheaper abroad and imports dearer at home (the effect on the current account depends on PED for exports and imports); the current account is trade in goods, trade in services, primary income and secondary income; a current account deficit means more money flowing out on these items than in.
   - **Key length and form (rules 47, 54):** a key that is the longest by far, the only qualified one, the only negated one or the odd one out is critical.
3. **Coverage:** every syllabus line is taught and covered by a goal; nothing beyond the 2027–2029 syllabus is presented as required, and removed content (fixed exchange rates, claimant count, AD/AS, MSC/MSB diagrams) is absent.
4. **Exam fit:** command words used as `command-terms.json` defines them; definitions earn 2 marks; explanation examples match their marks; Discuss model answers meet Table A Level 3 with both sides developed and a judgement that says what it depends on; exam tips about marks match the mark schemes (errata 38, 69).
5. **Practice:** every check applies the idea and passes "Practice that is exam-ready". A recall-only check, a giveaway hint, a filler option, or a check that repeats the example above it is a finding.
6. **Structural originality (errata 61, 64, 70):** compare every worked example, model answer and check with the pack's `decisions` list and `--contexts`: the same decision in new words, the same policy-and-outcome pair, or a past option grid is critical.
7. **Teaching:** a stuck 14-year-old could follow it; figures match the text and alt text.

Run the gate, `check_figures.py` and `lint_practice.py`, preview every figure with `preview_svg.sh` and Read the PNGs, and probe one example or multiple-choice id with a wrong answer: `$AA_NOTES_PYTHON scripts/notes/check-math.py --course igcse-economics-0455 --verify <item> <id> '<wrong answer>'` must FAIL.

**You fix minors yourself.** Edit only this item's lesson, glossary, figure and spec files, re-run the gate until it passes, and list each fix. **Don't fix criticals:** report them with the correct economics; a fixer will act on them.

- **Critical:** wrong economics, a wrong answer, a wrong figure or geometry; a general statement false as written; a syllabus line not taught; content outside the 2027 syllabus taught as required; a `truth` not computed from the question; copied pack set-ups or decisions; a check that fails errata rules 46–49, 53, 54 or 60; anything that would leave a student unable to follow the lesson.
- **Minor:** everything else worth fixing.
