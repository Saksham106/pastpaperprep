# IB Business Management notes: writer and verifier brief

This brief covers one lesson per item of the IB Business Management course (guide first assessment 2024), SL and HL: 52 unit lessons (topics 1–5 = units 1–5), 14 toolkit lessons (topic 6) and 4 exam-skills lessons (topic 7).

**Audience:** students aged 16–18, including students who are stuck and learning the topic from this lesson alone. An IB Business Management teacher will review the lessons.

`R` = `/Users/sakshamgoel/Documents/ProjectsInternships/research/course-notes-business-management`.

**Read first:**
- `docs/course-notes/aa-style-guide.md` §1–10, §13, §16 and §19: voice, lesson shape, blocks, worked examples, checks, glossary, links, mistakes, figures and the "don't" list. Everything there applies, except where this brief says otherwise.
- `docs/course-notes/review-errata.md` (all of it) and `R/errata-54-62.md` (rules from the IGCSE Chemistry run). These matter most here: 1, 9, 19, 28, 32, 33, 35, 36, 37, 38, 44, 46–62.
- **Examples of the standard:** `src/content/notes/ib-economics/lessons/3-17.json` (calculation + evaluation) and `2-11.json` (diagram + HL block). Copy their shape, depth and tone, not their content.

## Inputs

| What | Where |
|---|---|
| Your item, e.g. `5.4` (dashed `5-4`) | the task message |
| Pack overview (read this, not the raw JSON) | `python3 R/scripts/pack_digest.py <item>` (`--all` for longer mark schemes). The full pack `R/packs/<dashed>.json` is the originality lint's source. *Never copy question text, case studies, data, set-ups or the guide's wording from it.* |
| What the pack holds | the guide lines with their HL marks, past questions with mark-scheme text (2024+ guide first), mark-scheme lines refusing wrong answers, glossary terms you own and use, prerequisites, assessment |
| Official guide | `R/sources/bm-guide-2024-ibdocs.pdf`, text in `R/sources/guide.txt` (syllabus pp. 29–42, toolkit pp. 19–21, formulae pp. 70–71, discount table p. 72, command terms pp. 73–74) |
| Items and levels | `src/content/notes/ib-business-management/items.json` |
| Format and rules | `src/lib/course-notes/types.ts`, `validate.ts` and `inline.ts`; `scripts/notes/verify_kinds.py` (the `KINDS` table and each checker's docstring) |
| Figure helper | `R/scripts/bm_diagrams.py` (every form documented at the top of the file) |

## Outputs (only these files; several writers share the worktree)

1. `src/content/notes/ib-business-management/lessons/<dashed>.json`
2. `src/content/notes/ib-business-management/glossary/<dashed>.json`: it holds `TODO:` stubs for the terms the glossary plan says you own. Write a real definition for every one. Don't add terms the plan doesn't list, and don't touch other items' glossary files.
3. `src/content/notes/ib-business-management/figures/<dashed>-<what>.svg`, made with the figure helper (see Figures).
4. `R/writer-notes/<dashed>.md`, only for a deliberate deviation or a real-world source, one line each.

Never run git, vitest, a build, `build-content-index.mjs` or `write-receipts.mjs`. No sidecars: every answer fits a verify kind.

## SL and HL

- **The lesson's `level`** comes from `items.json`: "SL" or "AHL".
- **SL lesson:** teach SL bullets in normal content. Teach any bullet marked `level: "AHL"` in content marked `"level": "AHL"` (a whole section, or single blocks), with AHL goals. The SL path must make complete sense on its own.
- **AHL lesson:** no level marks needed inside.
- **`hlNote`:** only for a short pointer from an SL lesson to HL material taught in another lesson. In SL content, don't link a term owned by an AHL lesson: explain it in plain words.
- **Cover exactly the 2024 guide.** Teach every bullet at its level. Don't teach content the 2024 guide dropped, even when a pre-2024 pack question examines it: e-commerce as its own topic (online selling is now a distribution channel under Place), "the external environment" as its own topic (now STEEPLE in the toolkit), fishbone diagrams, moving-average calculations, and old Paper 2 section C concept essays. A one-line "beyond the syllabus" aside is allowed only when it prevents a misconception.
- **Key concepts.** The guide's four concepts (creativity, change, ethics, sustainability) are lenses for evaluation, not content. Name one where it sharpens an evaluation point; don't add a concept section to every lesson.

## Lesson shape (unit and toolkit lessons)

Students use these notes to learn a topic from scratch and to revise before Papers 1–3. Keep one predictable shape so they can scan:

1. **Each teaching section** runs: a short situation in an invented business ("A bakery with two ovens…"), then the exact `definition` block for each term the section owns, then the teaching (features, advantages and disadvantages, when it suits), then a worked example, then a check.
2. **Worked examples follow the papers** (see Answers): calculations and "construct" tasks in Paper 2 style; "state / define / outline / explain one advantage and one disadvantage" in Paper 1 section A style; and one 10-mark evaluation example (Paper 1 or Paper 2 section B) per content lesson that a 10-mark question can be set on.
3. **A closing section "Evaluate and apply"** in every content lesson: the evaluation points for this topic (short term vs long term, stakeholders, cost, risk, the business's objectives and size, the reliability of the data, ethics and sustainability), which toolkit tools help (linked to topic 6), and one 10-mark plan on an invented case. Keep it to the points that matter for this topic.
4. **Calculations are the core of Paper 2.** Every guide line that implies a number (ratios, break-even, contribution, cash flow, depreciation, investment appraisal, variances, labour turnover, market share and growth, capacity, productivity, defect rate, CTB/CTM, PED, decision trees, critical path floats, descriptive statistics) gets a worked example with every step, then a numeric check.
5. **Toolkit lessons (topic 6)** teach the tool, then apply it to an invented case, then its limitations; the unit lessons that suggest the tool link to it with `{{lesson:6.x}}`. Size the evaluation to the pack: when the pack's questions on the tool are all construct/calculate parts, keep "Evaluate and apply" short and make the 10-mark plan optional.
6. **Weight examples to the pack.** Count the pack's questions by command term and paper (`pack_digest.py`) and give the commonest question types the most worked examples. Don't spend a worked example on a type the pack never sets.
7. **Overlap.** When two lessons touch the same content (causes of cash-flow problems: 3.11, not 3.10; sales forecasting from trends: 4.3, regression: 6.14), the owner named in the pack's `neighbours`/glossary teaches it and the other links with `{{lesson:x.y}}` in one line.
8. **No side-claims.** Every rule, number and "mark schemes usually…" statement comes from the guide, the formulae sheet or the pack's mark schemes. If you can't point to the source, cut it.

## Business management writing

- **Terms:** use the guide's terms and spellings ("organization", "centralization", "privately held company", "publicly held company", "profit before interest and tax", "acid test (quick) ratio", "capacity utilization rate", "just-in-case").
- **Definitions:** a "Define" is worth 2 marks: the mark schemes want the core meaning plus a second element (who, how, or why). Every `definition` block and glossary entry gives both, in one or two sentences, in your own words. Mark schemes say "do not credit examples" for definitions, so an example never replaces the meaning. Keep definitions short and precise.
- **Explain answers** follow the mark schemes: the point, then why it matters for this business (application to the case), then the consequence. "Explain one advantage and one disadvantage" (4 marks) is 2 + 2: each side identified and developed with the case.
- **Application.** Markbands reward using the stimulus: every worked answer names the business and uses at least one of its numbers or facts; "superficial use … not going beyond the name of the organization" stays in the 3–4 band.
- **Evaluation** (10-mark discuss / evaluate / examine / recommend / to what extent): arguments for and against, each substantiated with the case's evidence, a limitation of the stimulus (missing data, a forecast, one year only), and a justified conclusion that answers the question. Recommend questions choose one option and say why the other loses.
- **Neutral tone.** Weigh profit against ethics and sustainability fairly; judgements come from the case's objectives and evidence, not from ideology.
- **Original cases only.** Invent every business, person, place and number. Don't use IB case-study companies, their products or their stories. A real company may appear only in a one-line illustration of a well-documented, stable fact (e.g. a well-known franchise model), with no figures; put the source URL in writer notes. When unsure, invent.
- **Money and units:** every amount carries its currency ($ or an invented currency) and scale ("$000", "$m"); quantities carry units ("units per month"). Mark schemes refuse answers without the $ sign or the "m" of millions, so model answers always show them. Percentages with %, ratios as the formulae sheet gives them (a current ratio of 1.6, also written 1.6 : 1), days as "days", stock turnover as "times" or "days".

## Formulae and conventions (the formulae sheet is the authority)

Students get the formulae sheet in the exam (guide pp. 70–71). Use its exact definitions:
- Gross profit margin = gross profit ÷ sales revenue × 100; profit margin = profit before interest and tax ÷ sales revenue × 100; ROCE = profit before interest and tax ÷ capital employed × 100, where capital employed = non-current liabilities + equity.
- Current ratio = current assets ÷ current liabilities; acid test = (current assets − stock) ÷ current liabilities.
- HL: stock turnover (times) = cost of sales ÷ average stock, or (days) = average stock ÷ cost of sales × 365, with average stock = (opening + closing) ÷ 2; debtor days = debtors ÷ total sales revenue × 365; creditor days = creditors ÷ cost of sales × 365; gearing = non-current liabilities ÷ capital employed × 100.
- ARR = ((total returns − capital cost) ÷ years of use) ÷ capital cost × 100. HL: NPV = Σ present values of returns − original cost, with the discount table's 4-d.p. factors (guide p. 72); worked answers use the table, never (1 + r)⁻ⁿ.
- HL: capacity utilization rate = actual output ÷ productive capacity × 100; productivity rate = total output ÷ total input × 100.
- Not on the sheet, so students learn them (cheat-sheet `learn` rows with name, symbol key and condition, errata 32): contribution per unit = price − variable cost per unit; total contribution; break-even quantity = fixed costs ÷ contribution per unit; margin of safety = actual output − break-even output; target profit output = (fixed costs + target profit) ÷ contribution per unit; market share; market growth; labour turnover = staff leaving ÷ average number of staff × 100; defect rate; labour and capital productivity; CTB and CTM; straight-line and units-of-production depreciation; PED; variances; expected value and net gain; floats.
- **Final accounts layout.** Use the layout the 2024+ mark schemes in your pack use (`pack_digest.py --all`): profit and loss account from sales revenue through cost of sales, gross profit, expenses, profit before interest and tax, interest, profit before tax, tax, profit for the period, dividends, retained profit; balance sheet with non-current assets (and accumulated depreciation), current assets (cash, debtors, stock), total assets, current liabilities, net current assets, non-current liabilities, net assets, and equity (share capital, retained earnings). The guide's figures 6–11 (guide pp. 59–63, PDF pp. 65–69: render them with pdftoppm if you need them) are the layouts exams use, and exams call the accounts the **statement of profit or loss** and the **statement of financial position**: teach both names once. Lesson 3.4 owns the profit and loss account, 3.5 the balance sheet, 3.10 the cash-flow forecast, 3.14 budgets; later lessons copy their layout.
- **Exam data formats.** Paper 2 often gives the items unordered (an alphabetical list of balances to arrange into accounts) or a list of costs to sort into fixed and variable before calculating. Every finance or break-even lesson has at least one example or check that starts from data in that raw form, not from a pre-sorted table.
- **Accuracy:** follow the question; otherwise 2 decimal places for ratios and money, 1 or 2 for percentages, whole numbers for units and days. The break-even quantity itself is fixed costs ÷ contribution per unit and can be a fraction (the exact zero-profit output); round up only when the question asks for the fewest whole units to sell to avoid a loss or reach a target (errata 19). Never more precision than the data justify (errata 37).
- **Calculators:** a four-function calculator is enough; no keystroke blocks.

## Figures

- Every chart or diagram is a figure made with `R/scripts/bm_diagrams.py`; never hand-write or hand-edit an SVG.
  - Write the spec to `R/figure-specs/<figure id>.json`; render it with `python3 -I R/scripts/bm_diagrams.py <spec> src/content/notes/ib-business-management/figures/<figure id>.svg`. The helper prints the computed values (break-even quantity, expected values, floats, regression line): check them by hand before using them in a verify truth.
  - Look at it: `zsh R/scripts/preview_svg.sh /tmp/bm-<dashed item> <svg files>` writes PNGs you can Read. Check every label, number, arrow and line against the text and alt text.
- **Which form:** break-even charts `breakEven`; stock control `stockControl`; scatter and regression `scatter`; BCG, Ansoff, Porter, SWOT `matrix`; decision trees `decisionTree`; critical path `network`; Gantt `gantt`; force field `forceField`; organization charts `orgChart`; product life cycle `plc`; position maps `positionMap`; Maslow `pyramid`; flows (supply chain, circular models) `blocks` or `flow`. A table (P&L, balance sheet, cash-flow forecast, budget, Hofstede scores) is a KaTeX `array` in a text block, not a figure.
- **The figure block's `alt` is exactly the spec's `alt`** (it becomes the SVG `<title>`). `python3 -I R/scripts/check_figures.py . <item>` checks this, and that every SVG matches its spec.
- **Exam conventions** the figures follow and the text teaches: label both axes with units ("Output (units)", "Costs and revenue ($)"); label every line (TR, TC, FC); mark the break-even point and the margin of safety; a decision tree uses squares for decisions and circles for chance nodes, writes probabilities and expected values, and crosses out rejected branches; critical path nodes show EST top right and LFT bottom right; a BCG matrix puts high relative market share on the left.
- **Alt text** describes exactly what the SVG shows, line by line and value by value (errata 33, 43).
- **Break-even charts are drawn to scale** (the mark schemes cap a chart that isn't at 2 of 4): `breakEven` numbers both axes evenly and adds the fixed cost and break-even values as ticks. The helper prints a `scale ticks` line: the alt lists those values.

## Answers: every example and check carries `verify`

Each example and check carries `"verify": { "kind": …, "truth": …, …options }`. The gate checks the published answer, and every multiple-choice distractor must fail.

- **Calculations:** `money` (with `dp`), `rounded` (with `dp`, `\approx` in the answer), `exact` (whole numbers of units or days) or `numeric` in checks, with `unit` where it matters. `signed` where the sign is the point (a variance, net cash flow, NPV).
- **`truth` is the computation from the question's own data**, not your answer typed back in: `"3600/(90-60)"` for a break-even quantity, `"(0.6*500+0.4*(-200))-150"` for a net gain, `"(4800-3000)/5/3000*100"` for ARR (errata 28).
- **Word answers in multiple choice:** `choice`, options as words or short phrases, no maths. Write distractors from real misconceptions: the pack's mark-scheme lines and the verifier list below.
- **Prose answers in worked examples** ("Define", "Outline", "Explain", "Distinguish", "Discuss", "Evaluate", "Examine", "Recommend", "To what extent"): `explanation`, with `requires` (the marking points as phrases; an entry can be a list of alternatives) and `forbids` (misconception phrases). Give each phrase its direction and forbid the swapped one (errata 59).
  - 2–6 mark answers: write the full answer, one marking point per sentence, tagged with the marks it earns.
  - 10 marks: a plan, then one fully written paragraph, then the concluding judgement in its own block, each tagged with the markband descriptor it meets. Don't write whole essays.
- **Checks** are multiple choice or numeric only, ~60–80 words each. Test exam skill, not the sentence just read:
  - calculate from a small invented table;
  - read a chart, a cash-flow forecast or a set of accounts;
  - classify a case (which leadership style, which source of finance suits, which Ansoff strategy, which stakeholder conflict);
  - spot the flaw in an argument or the missing step in a calculation;
  - pick the answer that would earn the marks for a command term (every theory lesson has at least one: four answers to a 2–6 mark question, the key being the one that applies the case or gives the second element).

  Design rules from the pilot:
  - **Principle in the text, case in the check.** The text teaches the rule; the check applies it to a new case, so the key's words never repeat a sentence from the same section (the lint flags this).
  - **Compare-options checks** use data where the naive comparison and the correct one disagree (a bigger margin in units but a smaller share of forecast; higher total returns but a later payback).
  - **Multi-period construct checks** for cash flow, depreciation and budgets: ask for a figure two or three periods in, so the student has to carry balances forward.
  - **CPA:** at least one network has an activity with 0 < free float < total float, so the two floats are told apart.
  - **Distractors:** no phrase shared by all distractors but missing from the key (the lint flags this).

  Hints name the method, never the deciding fact (errata 46). At least one check per section uses a table, chart or figure. Each distractor is a real slip; three options are fine when there is no fourth real slip; the key never stands out by length or form (errata 47, 54). Teach the reverse question too (errata 56): from a break-even quantity back to the price, from a ratio back to the missing figure, from a closing balance back to the inflow.
- **Definition checks stay short and precise:** ask which of the one-line statements is the correct meaning, with distractors that are the near-misses students write (a cooperative "owned by the government"; a franchise "a joint venture").

## Originality, glossary, length

- **Originality:** invent every example and check from scratch: different businesses, products, places and numbers from every pack question. A lint fails any block that shares 3+ numbers with a pack question (2 of them not round), and any 8-word run copied from the pack (including the guide and the case studies). Grep the full pack for the product and set-up you plan to use (errata 61).
- **Glossary links:** the first prose use of every planned term you own or use must be a `[[id|label]]` link; `validate-lesson.mjs --fix` adds them. Afterwards read your goals, definition blocks and checks and remove duplicate or misplaced links (one link per term per section, at most two in a goal line). Link to terms other items own; never define them.
- **Prerequisites:** start from the pack's `prerequisites`.
- **Sections and examples:** 1–3 bullets → 2–3 sections; 4–7 → 3–4; 8+ → 4–6. Count a bullet that lists many separate items (seven rewards, eight sources of finance) as several. List-heavy sections: `definition` → each item as a short paragraph with when it suits and one drawback → a check that applies one item to a case. Every section has at least one check.
- **Length:** run `validate-lesson.mjs --fix`, which sets `readingMinutes`. Aim for about 20 minutes for a lesson with 1–2 bullets, 20–28 for most, up to 32 for list-heavy, calculation-heavy and exam-skills lessons. In an SL lesson with HL content, keep the SL path to about 28 minutes and let the HL blocks take the total to 32. Never more than 35. Cut repetition and wordy prose before examples, never a worked example.
- **Interactives:** none for this course.
- **Mistakes and exam tips:** ground them in the pack's mark-scheme lines, rewritten. No `level` field; in an SL lesson start an HL-only one with "HL: ". Exam tips use the command terms (`command-terms.json`) and say what earns the marks, naming the paper and section where it helps.
- **Takeaways and cheat sheet:** the takeaways section holds 3–6 `cheatSheet` rows, the two most useful first (the short sheet keeps about two per lesson): formulae with name, key and condition; rules with their condition (errata 1). Diagram rows read "Diagram: …" and name the axes and lines. Never a fact that restates a formula row.

## Writer: done when

`node scripts/notes/validate-lesson.mjs --course ib-business-management --fix <item>` prints PASS for every check, `python3 -I R/scripts/check_figures.py . <item>` prints PASS, and `python3 R/scripts/lint_practice.py . <item>` shows no flag you can't justify. Then reply with only:

```
SECTION: <item> <title>
STATUS: done | blocked
COVERAGE: <guide bullet id> -> <section ids>, one line per bullet
JUDGEMENT CALLS: <scope choices, anything uncertain, or none>
```

## Verifier

Read the lesson blind, against the pack, the guide pages and this brief. Work out every answer yourself.

1. **Accuracy:** every statement, step, answer, option, figure and table is correct business management; each `verify.truth` is computed from the question's data and matches the question text; each figure matches its alt text; every table adds up.
2. **General statements.** For every definition, rule, cheat-sheet line, takeaway and exam tip, look for a counterexample or an unstated condition (errata 1), including a variant the same lesson teaches (errata 68: "piece rates pay the same rate per unit" is false under Taylor's differential piece rate taught two paragraphs earlier). Check these classic errors explicitly:
   - **Entities and objectives:** sole traders and ordinary partners have unlimited liability; shareholders of privately and publicly held companies have limited liability; only a publicly held company sells shares to the public on a stock exchange; a cooperative is owned by its members (one member, one vote), not the state; an NGO is non-profit, which means surpluses are reinvested in its purpose, not that it never earns more than it spends; vision (long-term aspiration) vs mission (present purpose); strategic (long-term, whole business) vs tactical (shorter-term, part of the business).
   - **Growth:** economies of scale lower *average* (unit) cost, not total cost; external economies come from the industry's growth, not the firm's; a takeover is an acquisition, usually without the target management's agreement; a merger forms one business by agreement; a joint venture creates a new, jointly owned entity, a strategic alliance doesn't; a franchisee pays a fee and royalties and keeps the profit after them.
   - **HR:** span of control = direct subordinates only; delayering removes levels and widens spans; Herzberg's hygiene factors prevent dissatisfaction but don't motivate; Maslow's order (physiological, safety, love/belonging, esteem, self-actualization); Taylor assumes money motivates (piece rates); McClelland: achievement, affiliation, power; self-determination: autonomy, competence, relatedness; equity theory compares one's input–output ratio with others'; expectancy theory combines expectancy, instrumentality and valence; labour turnover = staff leaving ÷ average staff × 100; laissez-faire still has a leader; situational leadership adapts to the task and the team.
   - **Finance:** profit ≠ cash; revenue ≠ profit; capital expenditure buys non-current assets, revenue expenditure pays day-to-day costs (a repair is revenue expenditure); depreciation is a non-cash expense that reduces profit and the asset's book value; an overdraft and trade credit are short-term; retained profit is internal; share capital only for companies; leasing gives use, not ownership; gross profit = sales revenue − cost of sales; the formulae-sheet definitions above (profit margin and ROCE use profit before interest and tax; capital employed = non-current liabilities + equity); a current ratio of 1.5–2 and an acid test near 1 are rules of thumb that vary by industry; insolvency (unable to pay debts as they fall due) vs bankruptcy (the legal declaration; a company is liquidated); payback ignores returns after payback and the time value of money; ARR uses average annual profit over the capital cost; a positive NPV at the chosen discount rate means the returns beat that rate; a favourable variance is actual cost below budget or actual revenue above it.
   - **Cash flow:** net cash flow = inflows − outflows; closing balance = opening balance + net cash flow; next period's opening = this period's closing; depreciation never appears in a cash-flow forecast; a loan received is an inflow, its repayments outflows.
   - **Break-even:** contribution per unit = price − variable cost per unit; break-even quantity = fixed costs ÷ contribution per unit (round up to whole units when asked how many to sell); margin of safety = actual (or forecast) output − break-even output; total revenue starts at the origin and total cost at the fixed-cost level; a price rise lowers the break-even quantity, a rise in variable cost per unit or in fixed costs raises it; break-even assumes linear costs and revenue and that all output is sold.
   - **Marketing:** market share = firm's sales ÷ total market sales × 100; market growth = (new − old) ÷ old × 100; PED = %Δ quantity demanded ÷ %Δ price, and a price rise raises revenue only when demand is price inelastic; BCG uses *relative* market share and market growth; cash cows have high share in a low-growth market; diversification is the riskiest Ansoff strategy; predatory pricing aims to force rivals out and may be illegal; a loss leader is sold below cost to draw sales of other products; ATL = paid mass media, BTL = targeted, non-mass-media, TTL = both; quota sampling is not random; a niche market is small and specific, not necessarily high-priced.
   - **Operations:** capacity utilization and productivity rate by the formulae sheet; CTB = price per unit × quantity; CTM = fixed costs + variable cost per unit × quantity; JIT holds minimal stock, JIC holds buffer stock; reorder level = buffer stock + usage during the lead time; quality control inspects output, quality assurance builds quality into the process; offshoring moves work to another country (in-house or outsourced), outsourcing moves it to another firm (at home or abroad), reshoring brings it back home, insourcing brings it back in-house.
   - **Toolkit:** expected value = Σ probability × outcome; net gain = expected value − cost; probabilities at a chance node sum to 1; earliest start times take the latest predecessor (forward pass), latest finish times the earliest successor (backward pass); total float = LFT − duration − EST; free float = EST of the next activity − duration − EST of this one; critical activities have zero total float; STEEPLE has seven factors; SWOT strengths and weaknesses are internal, opportunities and threats external; Porter's focus strategies target a narrow segment; correlation isn't causation; extrapolation beyond the data is unreliable.
3. **Real-world facts:** each is correct and sourced in the writer notes; remove any you can't confirm.
4. **Coverage and levels:** every guide bullet is taught and covered by a goal at its level; HL content is marked and the SL path stands alone; nothing beyond the 2024 guide is presented as required.
5. **Exam fit:** command terms as `command-terms.json` defines them; definitions earn 2 marks; worked answers match their marks; exam tips about marks match the mark schemes in the pack (errata 38).
6. **Teaching:** a stuck 16-year-old could follow it; checks test exam skill; hints help; figures match the text.
7. **Originality:** no pack set-up, case company, product or number combination, and no guide wording reused.

Run `validate-lesson.mjs`, `check_figures.py` and `lint_practice.py`, preview every figure with `preview_svg.sh` and read the PNGs, and probe one example or multiple-choice id with a wrong answer: `../../../research/aa-course-notes/.venv/bin/python scripts/notes/check-math.py --course ib-business-management --verify <item> <id> '<wrong answer>'` must FAIL.

**You fix minors yourself.** Edit only this item's lesson, glossary and figure files, re-run `validate-lesson.mjs` until it passes, and list each fix. **Don't fix criticals:** report them with the correct business management; a fixer acts on them.

- **critical:** wrong business management, a wrong answer or figure; a general statement false as written; an unsourced or false real-world claim; a bullet not taught; HL content unmarked in an SL lesson; a `truth` not computed from the question; copied pack set-ups or IB case material; a key that gives itself away by form; anything that would leave a student unable to follow the lesson.
- **minor:** everything else worth fixing.

## Format traps (from the Economics and Chemistry runs)

- **Dollar signs.** `$` delimits KaTeX everywhere. A money amount is either a maths span with an escaped sign (`$\$3{,}600$`, fine in text, prompts, steps and numeric options) or words ("3,600 dollars"). Never a bare `$` or `\$` outside a maths span. In `explanation` answers, `requires`/`forbids` and `choice` options always use words. In a KaTeX `array` write `\$` inside the cells or put "(\$)" in the header.
- **`choice` options** are words: each needs a word of 3+ letters and no maths ("the 2025 forecast", "Option B", "a favourable variance of 400 dollars").
- **No markdown bold or italics** in text blocks: start a line with a label word and a full stop ("Advantage. …").
- **Tables:** a KaTeX `array` in its own text block (teaching), or inside the check prompt (when the check reads it). Brackets for negative values as the mark schemes do, e.g. (1,200), and say once that brackets mean negative.
- **`papers`** comes from the pack's paper counts at both levels.
- **Paper 1 is mostly qualitative,** with only minor calculations; Paper 2 is the quantitative paper; Paper 3 is HL only. Tips must not imply otherwise.
- **A term owned by another item** gets a glossary link and, if needed, a one-line reminder, never a `definition` block.
- **IB rubric stems** ("Using information from the case study, discuss…") trip the 8-word copy lint. Vary the stem; the command term is what matters.

## Exam-skills lessons (7.1–7.4)

The content-lesson shape doesn't apply. A skills lesson teaches how one paper (or one type of answer) is answered and marked, from the guide's assessment pages, the markbands and the pack's full mark schemes:
- what the paper is (time, marks, sections, choice of questions, SL/HL, the formulae sheet) and how marks split;
- what each markband level asks for, turned into what a student writes, keeping the markband's own words where they matter;
- a time plan and a reusable answer plan per question type;
- worked examples on invented cases: the plan, one fully written paragraph per part type, and which descriptor each part meets; a weak and a strong version of the same paragraph side by side, each tagged with its band;
- checks that test exam judgement: which answer reaches which band, what is missing, what a command term asks for;
- the current paper's shape from the **latest session** in the pack (May 2026 Paper 1 section A was 2, 2, 4, 6, 6: five questions, two explain questions marked 3 + 3), noting earlier shapes as variants; count distinct questions (one per paper and number, not per time zone copy) before quoting a tally;
- no recall checks ("how many marks is section B?"): checks test judgement on an answer or a plan;
- the commonest ways marks are lost, tallied from the bank's full 2024+ mark schemes (`R/extract/ms-by-question.json`; "N.B." and "Do not" lines), worded as "mark schemes usually…", with the exceptions.

3–4 sections, ≤ 30 minutes, no "Evaluate and apply" section. Link content lessons with `{{lesson:x.y}}` instead of re-teaching theory. 7.1 owns the command terms and the 10-mark markbands that Papers 1 and 2 share; 7.2 covers using the pre-released statement (researching its topics for about five hours, predicting likely questions, never pre-writing answers); 7.4 (HL) covers Paper 3's human need, challenges and the 17-mark plan of action against criteria A–D.
