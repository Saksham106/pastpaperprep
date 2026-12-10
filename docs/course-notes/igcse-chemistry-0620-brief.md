# IGCSE Chemistry 0620 notes: writer and verifier brief

This brief covers one lesson per section of Cambridge IGCSE Chemistry 0620 (syllabus for 2026, 2027 and 2028, version 2), with 3.3 split into 3.3.1 and 3.3.2, plus four practical-skills lessons (13.1–13.4).

**Audience:** students aged 14–16, including students who are stuck and learning the section from this lesson alone. An IGCSE Chemistry teacher will review the lessons.

**Read first:**
- `docs/course-notes/aa-style-guide.md` §1–4, §6, §7, §9, §10, §13, §16 and §19 only: voice, lesson shape, blocks, worked examples, checks, glossary, links, mistakes, figures and the "don't" list. Skip §5 (maths notation; this brief has the chemistry notation), §8 (no interactives), §11–12, §14–15, §17–18. Everything you read applies unless this brief says otherwise.
- `docs/course-notes/process-v3.md` and **`docs/course-notes/review-errata.md` (rules 1–62)**: the errors owner reviews caught in earlier courses. Build to them from the start; the verifier checks every rule that applies. The ones that bit IGCSE courses most: 1 and 32 (standalone lines keep their conditions and define their symbols), 25 and 27 (tier on standalone lines and recalled values), 44 (a tier fix keeps the condition), 45–62 (practice quality, from the course reviews and this course's pilot).

**Examples of the standard (this course's reviewed pilot lessons; copy their shape, not their content):**
- `src/content/notes/igcse-chemistry-0620/lessons/6-3.json`: a Core lesson with Extended sections, `choice` and `chem-equation` checks, takeaways and Extended top-level mistakes, at 30 minutes.
- `src/content/notes/igcse-chemistry-0620/lessons/3-3-1.json`: calculation examples with `rounded`, `exact`, `standard-form` and units, `Min(...)` for a limiting reactant. Grep it for the verify you need rather than reading it all.

## Inputs

Research lives outside the repo: `R=/Users/sakshamgoel/Documents/ProjectsInternships/research/course-notes-0620`.

| What | Where |
|---|---|
| Your item, e.g. `6.3` (dashed `6-3`) | the task message |
| Source pack | read it with `python3 $R/scripts/pack_digest.py <item>` (8 questions per level; `--all` for every one). The full pack, `$R/packs/<dashed>.json`, is what the originality lint checks. *Never copy question text, set-ups or the syllabus wording from it.* |
| What the pack holds | the numbered syllabus statements with their level, the syllabus page, past questions (Core and Extended, 2023+ syllabus first) with our worked steps and answers, real mistakes from those explanations, the glossary terms you own and use, prerequisites, assessment; practical items also get the practical papers' list of experimental contexts |
| Relative atomic masses | `$R/extract/periodic-table.txt` (the Periodic Table printed in every paper) |
| Qualitative analysis notes (printed in Papers 5 and 6) | `$R/extract/p47.txt`, `$R/extract/p48.txt` |
| Practical skills wording, apparatus list, safety | `$R/extract/practical.txt` |
| Maths and data-presentation requirements | `$R/extract/maths-and-data.txt` |
| Items and levels | `src/content/notes/igcse-chemistry-0620/items.json` |
| Format and rules | `src/lib/course-notes/types.ts`, `validate.ts`, `inline.ts`; `scripts/notes/verify_kinds.py` (the `KINDS` table and the docstrings of `k_chem_equation`, `k_formula`, `k_explanation`) |

## Outputs (only these files; several writers share the worktree)

1. `src/content/notes/igcse-chemistry-0620/lessons/<dashed>.json`, with `"edition": "igcse-chemistry-0620-2026"`, `"item"` and `"topic"` as in `items.json`.
2. `src/content/notes/igcse-chemistry-0620/glossary/<dashed>.json`. It holds `TODO:` stubs for the terms the glossary plan says you own. Write a real definition for every one: plain words, `$…$` allowed, no maths in the label. Don't add terms the plan doesn't list, and don't touch other items' glossary files.
3. `src/content/notes/igcse-chemistry-0620/figures/<dashed>-<what>.svg`, if any. Follow style guide §16.
4. `$R/writer-notes/<dashed>.md`, only for a deliberate deviation: one line each, with the reason.

Never run git, vitest, `build-content-index.mjs` or `write-receipts.mjs`. A sidecar in `scripts/notes/sidecars/igcse-chemistry-0620/<dashed>.py` is allowed only when no verify kind fits; it imports `mathparse` via `parents[2]`.

**The gate** (this worktree sits under `.claude/worktrees`, so the research path is passed in):

```
AA_RESEARCH_DIR=/Users/sakshamgoel/Documents/ProjectsInternships/research \
AA_NOTES_PYTHON=/Users/sakshamgoel/Documents/ProjectsInternships/research/aa-course-notes/.venv/bin/python \
node scripts/notes/validate-lesson.mjs --course igcse-chemistry-0620 --fix <item>
```

## Core and Extended

The syllabus has two columns: **Core** statements, which every student learns, and **Supplement** statements, which only Extended students learn. In `items.json` a Supplement statement in a Core lesson has `"level": "Extended"`.

- **The lesson's `level`** comes from `items.json`. All lessons are Core except 2.7 Metallic bonding and 3.3.1 Moles, masses and gas volumes, which are Extended only.
- **Core lesson:** teach Core statements in normal content, under goals with no level. Teach Supplement statements in content marked `"level": "Extended"`:
  - a whole section for anything substantial (e.g. "Equilibrium and the Haber process");
  - single blocks (text, example, check, formula, fact, figure, mistake, tip) for small additions;
  - each Extended goal gets `"level": "Extended"`.

  A Core student sees only Core content, so the Core path must make complete sense on its own. Never rely on a hidden Extended block to explain a Core idea, and never put Supplement content (ionic half-equations, oxidation numbers, the mole, ΔH signs, Ea, collision theory, proton donors, condensation polymers…) in an unmarked block, mistake, tip, glossary definition or takeaway (errata 25, 27).
- **Supplement content from another item** (for example the ionic equations for hydroxide precipitates in 12.5, from 3.1) is allowed when Paper 4 asks it in this context: mark it `"level": "Extended"`. It needs no goal; goals list only this item's statements.
- **Mistakes and exam tips have no `level` field.** An inline `mistake` or `examTip` block on Supplement content goes inside an Extended section. In the top-level `mistakes` and `examTips` lists, start a Supplement one with `Extended: ` (as in 6-3.json).
- **Extended-only lesson:** no level marks inside. It has no Core path; aim for 20–30 minutes.
- **`hlNote`:** only for a short pointer to Extended material taught in another lesson.
- **Cover exactly the 2026–2028 syllabus.** Teach every statement and respect its limits: "limited to", "Symbol equations are not required" (9.6 Core), "Details of the eutrophication process are not required" (10.1), "specific types of intermolecular forces are not required" (2.5), "Knowledge of specific locating agents is not required" (12.3), "Details of the purification of bauxite are not required" (9.6). Older questions in the pack ("syllabus: 2020_2022") may examine content that has gone: use them for style only. A short "beyond the syllabus" aside is allowed when it prevents a misconception.
- **3.3.1 and 3.3.2** share one bank label. 3.3.1 teaches the mole, $n = \frac{m}{M}$, the Avogadro constant, 24 dm³ at r.t.p., reacting masses, limiting reactants and gas volumes. 3.3.2 teaches concentration (g/dm³ and mol/dm³; the only Core statement), solution volumes, titration calculations, empirical and molecular formulae, and percentage yield, composition and purity. 3.3.2 links back to 3.3.1 for the mole.

## Papers

| Paper | Who | What |
|---|---|---|
| 1 / 2 | Core / Extended | 40 four-option multiple-choice questions, 45 min |
| 3 / 4 | Core / Extended | short-answer and structured questions, 1 h 15 min, 80 marks |
| 5 / 6 | everyone | practical test (1 h 15 min) / alternative to practical (1 h), 40 marks |

Name the paper style where it helps ("a Paper 1/2 multiple-choice question", "Paper 3/4 often asks…"). Practical contexts (rates, salt preparation, titrations, electrolysis, tests for ions and gases, heating and cooling curves, displacement, temperature changes, rusting) appear across the topics, so content lessons that teach one include a practical-style example or tip.

## Chemistry notation (Cambridge IGCSE style)

- **Every formula, ion and equation goes in mhchem inside `$…$`:** `$\ce{H2SO4}$`, `$\ce{SO4^2-}$`, `$\ce{Cu^2+}$`, `$\ce{CH3CH2OH}$`, `$\ce{2H2(g) + O2(g) -> 2H2O(l)}$`, `$\ce{N2(g) + 3H2(g) <=> 2NH3(g)}$`, half-equations with `e-`: `$\ce{Cu^2+(aq) + 2e- -> Cu(s)}$`. Never type subscripts as plain text ("H2O") in prose. Hydrates: `$\ce{CuSO4.5H2O}$`.
- **Units the Cambridge way, inside `\text{}`, with a solidus:** $0.200\ \text{mol/dm}^3$, $12.5\ \text{g/dm}^3$, $25.0\ \text{cm}^3$, $24\ \text{dm}^3$, $44\ \text{g/mol}$, $-92\ \text{kJ/mol}$, $25\ °\text{C}$. No negative indices (not mol dm⁻³). In multiple-choice `choice` options (plain text) write mol/dm³ with the Unicode superscript.
- **State symbols** (s), (l), (g), (aq) whenever the syllabus or question asks for them ("including state symbols", "with state symbols"), in ionic equations, and in every symbol equation in an Extended context.
- **Names:** the syllabus's: "lead(II) bromide", "iron(III) oxide", "aqueous", "potassium manganate(VII)", "thymolphthalein", "poly(ethene)", "ethanoic acid", "propan-1-ol", "but-2-ene"; UK spelling ("sulfur", "aluminium", "neutralisation", "crystallisation", "fertiliser"). Roman numerals for oxidation numbers in names (6.4).
- **Structures:** dot-and-cross diagrams (outer shells only unless the question needs all shells; brackets and charge on ions), displayed formulae (every bond and atom), structural formulae ($\ce{CH3CH2OH}$), apparatus diagrams (labelled, open and closed correctly: a heated tube with a delivery tube must not be sealed; a condenser's water enters at the bottom), reaction pathway diagrams (energy on the y-axis, labelled ΔH and Ea arrows pointing the right way), rate graphs, heating/cooling curves, chromatograms (baseline in pencil above the solvent), electrolysis cells, the blast furnace and fractionating column as labelled sketches. Draw them as SVG figures (style guide §16). Check every bond count, electron, charge, arrow and label against the text and alt text.

## Data, calculators and accuracy

- **Relative atomic masses come from the 0620 Periodic Table** (`periodic-table.txt`): whole numbers except Cl = 35.5 (Cu 64, Zn 65, Fe 56). Questions may also give $A_\text{r}$ values; use what the question gives.
- **Values students should know:** one mole of any gas occupies 24 dm³ at r.t.p. (printed under the Periodic Table; the syllabus gives r.t.p. no temperature, so never state one); the Avogadro constant $6.02 \times 10^{23}$ per mole (recall; Extended); 1 dm³ = 1000 cm³. Haber and Contact conditions (Extended recall): 450 °C, 20 000 kPa / 200 atm, iron catalyst; 450 °C, 200 kPa / 2 atm, vanadium(V) oxide. Ethanol manufacture: fermentation at 25–35 °C; hydration at 300 °C and 6000 kPa / 60 atm with an acid catalyst.
- **In `verify.truth`, write the numbers out from the table:** `"0.0500*(40+12+3*16)"`, `"2.4/24"`, `"(4*413+2*498)-(2*805+4*464)"` for a bond-energy ΔH using the question's bond energies. **Never use the `Ar()`, `Mr()`, `BE()`, `Vm` helpers:** they hold IB data-booklet values (Cl 35.45, 22.7 dm³) and give the wrong IGCSE answer. `empirical_formula({...})`, `molecular_formula(...)`, `ionic_formula(...)` and `formula("…")` are fine.
- **Calculators** are allowed in every paper. No keystroke blocks.
- **Accuracy:**
  - answers to the precision the data justify: usually 3 significant figures, never more than the least precise datum (errata 37);
  - always give units; ΔH with its sign (`signed: true`);
  - show the working the mark scheme rewards: moles from mass, the mole ratio from the equation, then the answer with its unit;
  - burette readings and titres to 2 decimal places, ending in 0 or 5 (read to the nearest 0.05 cm³); the mean titre uses concordant results (within 0.20 cm³) only;
  - "show that": one more significant figure than the stated value.

## Answers: every example and check carries `verify`

Each example and check carries `"verify": { "kind": …, "truth": …, …options }`. The gate checks the published answer, and every multiple-choice distractor must fail.

- **Calculations:** `rounded` (with `sf`), `numeric`, `exact`, `standard-form`, with `unit` (`"mol/dm^3"`, `"g/dm^3"`, `"cm^3"`, `"dm^3"`, `"g/mol"`, `"kJ/mol"`, `"g"`, `"mol"`, `"%"`) and `signed`. The published answer spells the unit the same way inside `\text{}`.
- **Equations:** `chem-equation` for balanced symbol equations, ionic equations and half-equations. The truth is the skeleton and the gate balances it; `states: true` when the question asks for state symbols; `reversible: true` for ⇌.
- **Formulae:** `formula` with a computed truth (`empirical_formula({"C": 82.8, "H": 17.2})`, `ionic_formula("Al^3+", "SO4^2-")`), or `formula("…")` with `given: true` only when the formula is in the question.
- **Word answers in multiple choice:** `choice`, with options as plain words ("a white precipitate, soluble in excess", "it increases", "oxidising agent"). Distractors come from real misconceptions: the pack's mistakes and the verifier list below. Numerical options use a number kind, formula options `formula`.
- **Prose answers in worked examples** ("Explain why…", "Describe…", "Suggest…"): `explanation`. `requires` lists the marking points as phrases (an entry can be a list of alternatives); `forbids` lists misconception phrases ("molecules of sodium chloride", "covalent bonds break" for melting a simple molecular substance). Write the answer as a full-mark response, one marking point per sentence.
- **Checks** are multiple choice or numeric only. A check whose options are equations uses `chem-equation` (a `choice` option can't hold `$`).
- **Rounded multiple-choice options** (`rounded`, `standard-form` with `sf`) start with `\approx`: `$\approx 1.20 \times 10^{23}$`.
- **Limiting reactant:** compute it in the truth with `Min(...)`, e.g. `"Min(5.6/56, 3*7.1/71/2)*..."`.
- **Identify the ion or gas** in a worked example: `explanation` with `requires` naming the species ("aluminium ion" or ["Al^3+", "aluminium"]) and `forbids` for the look-alike ("zinc"). In a check, use `choice`.
- **Multi-part predict-and-explain:** `requires` phrases aren't tied to parts, so each phrase carries its direction ("raising the temperature moves the equilibrium to the left") and `forbids` lists the swapped directions. Better still, ask each part as its own check.
- **$A_\text{r}$ and $M_\text{r}$ have no unit** (molar mass does: g/mol). The gate doesn't catch a stray unit after an `exact` answer, so don't write one.
- **JSON quoting:** a double quote inside a string is `\"` (one backslash), e.g. `"\"Calculate\" means…"`.
- **`truth` is the computation from the question's own data**, never your answer typed back in.

## Practice that is exam-ready (errata 45–53)

The 2026-12-06 review's commonest faults in earlier courses were recall-only checks, giveaway hints, partial answer lines and options nobody would pick. Here, from the start:

- **A check applies the idea** to a new case: a new compound, a new set of observations, a new graph or data table, an equation to complete, a test result to interpret. Never ask a student to recognise a sentence they just read ("Which statement describes diffusion?" with the lesson's own sentence as the key is out).
- **A check is never the worked example above it again** (rule 48): change the deciding condition, not just the numbers. Neighbouring lessons don't repeat an example.
- **Hints name the method, never the deciding fact** (rules 45, 46): "Work out the moles of each reactant first", not "the acid is in excess".
- **Four options, each a real slip** (rule 47; three when no fourth real slip exists, never an invented one): a wrong mole ratio, forgetting to convert cm³ to dm³, using $M_\text{r}$ of the wrong species, the wrong flame colour, mixing up oxidation and reduction, a true statement that doesn't answer the question. No joke options, no options from another category, no key that is the only qualified or longest option. The explain traces the most tempting wrong option to its slip, and that slip's number is recomputed. A wrong option has a different value from the key (rule 53).
- **The key never stands out** (rule 47): not more than about 1.4 times the length of the longest distractor; not the only option with "or", "so", "because" or a qualifier; and the distractors don't all share a phrase the key lacks (the odd one out).
- **Include the exam's reverse question** where the topic has one: from an observed shift back to the sign of ΔH; from a mass and gas volume back to $M_\text{r}$ and the gas; from test results back to the ion. Analysis and practical lessons include at least one Paper 6-style observations table where a "no change" result rules something out.
- **Avoid number collisions:** don't use data where two different quantities have the same value (Mg's $A_\text{r}$ of 24 beside 24 dm³), or a confused method lands on the key.
- **Multi-part worked examples:** the ANSWER line covers every part, and the verify (or a sidecar) checks every part (rule 49).
- **Graph and scale readings** accept half a small square either way (`verify.reading`, `maxTolerance`), and the hint never contains the reading (rule 45).
- **Tag Extended practice.** A check that uses Supplement content carries `"level": "Extended"`, so the Core view hides it. Every section a Core student sees still has at least one Core check.

## Originality, glossary, length

- **Originality.** Invent every example and check from scratch, with different substances, contexts and numbers from every pack question. A lint fails any block that shares 3 or more numbers, at least 2 of them not round, with one part of a pack question, and any 8-word run copied from the pack (syllabus statements included).
- **Glossary links.** The first prose use of every planned term you own or use must be a `[[id|label]]` link; `--fix` adds missing ones. Link to terms other items own; never define them. A glossary definition in a Core lesson that needs Supplement content says "(Extended: …)" for that part. A definition you own covers every case the course uses it for (a precipitate also forms when a gas is bubbled through a solution). After `--fix`, check where each first link landed: it should sit in teaching text a Core student sees, not in a hint, an explain, an Extended goal or inside a compound name ("sulfuric acid"); move it by hand if not.
- **Prerequisites:** start from the pack's `prerequisites`; cite them with `{{lesson:x.y}}` only when that lesson teaches the point (errata 35).
- **Sections, examples and reading time.** Keep lessons focused for 14–16-year-olds:
  - group related statements into few teaching sections: 1–3 statements → 2–3 sections; 4–8 → 3–4; 9+ → 4–6;
  - worked examples: two in a section that teaches a calculation, an equation or a question type the papers ask often; one in a short descriptive section. Every section has at least one check;
  - run `--fix` (it sets `readingMinutes`). Aim for 15–25 minutes up to 8 statements and 20–30 for 9+ (or for an analysis item with many separate tests), with the Core path under 25 minutes. Never more than 35 minutes. Keep each check to about 60–80 words including its explain; that is where drafts run long. If you're over, merge sections and cut repetition and wordy prose first; then drop the weaker of two similar examples, never the only example of a question type.
- **Interactives:** none for this course.
- **Mistakes and exam tips.** Ground mistakes in the pack's mistakes and the misconceptions below, rewritten. Exam tips use the syllabus command words (`command-terms.json`) and say what earns the marks.
- **Cheat-sheet flags.** Flag each fact, test result, condition or relationship for the cheat sheet **once**, where it is taught or in the takeaways, not both. A flagged line must be true read alone: it carries its conditions (errata 1, 32, 40) and its tier.

## Writer: done when

The gate prints PASS for every check, and `python3 $R/scripts/lint_practice.py . <item>` prints 0 flags (or each remaining flag is a deliberate choice you list under JUDGEMENT CALLS). Then reply with only:

```
SECTION: <item> <title>
STATUS: done | blocked
COVERAGE: <statement id> -> <section ids>, one line per statement
JUDGEMENT CALLS: <scope choices, anything uncertain, or none>
```

## Verifier

Read the lesson blind, against the pack, `review-errata.md` and this brief. Work out every answer yourself.

1. **Accuracy.** Every statement, step, answer, option, formula, equation, state symbol, unit, figure and explanation is correct chemistry at IGCSE level. Each `verify.truth` is computed from the question's data with 0620 Periodic Table values and matches the question text exactly.
2. **General statements.** For every definition, rule, trend, test result, cheat-sheet fact, takeaway and exam tip, look for a counterexample or an unstated condition. Rules that only hold under conditions must state them in the standalone line itself (errata 1). Check these classic errors explicitly:
   - **Particles and bonding:** particles in solids vibrate (they do move); "particles expand when heated"; diffusion is net movement from high to low concentration, faster for lower $M_\text{r}$ at the same temperature; ionic compounds conduct only when molten or aqueous, because ions (not electrons) move; "molecules of NaCl"; boiling a simple molecular substance overcomes weak intermolecular forces, not covalent bonds; graphite conducts because of delocalised electrons, diamond doesn't; metals conduct by delocalised electrons; an ion's charge comes from electrons lost or gained, not protons; isotopes: same protons and electrons, different neutrons, same chemical properties.
   - **Stoichiometry:** mole ratio from the balanced equation; cm³ → dm³ (÷ 1000); the limiting reactant decides the product; 24 dm³ only at r.t.p. and only for gases; $M_\text{r}$ of a hydrate includes the water; empirical formula by moles, not by mass ratio; percentage yield is actual ÷ theoretical; a mean titre uses concordant results only.
   - **Electrochemistry:** anode positive, cathode negative in electrolysis; cations go to the cathode; in aqueous solutions hydrogen forms at the cathode unless the metal is less reactive than hydrogen; concentrated chloride gives chlorine at the anode, dilute gives oxygen; a copper anode dissolves when copper electrodes are used; oxidation at the anode; electrons flow in the wires, ions in the electrolyte; a fuel cell's only chemical product is water.
   - **Energetics and rates:** bond breaking absorbs energy, bond making releases it; ΔH negative = exothermic; a catalyst lowers Ea and is unchanged at the end, but doesn't change ΔH or the amount of product; rate rises because of more frequent successful collisions, not "more collisions" alone; a larger surface area means smaller pieces; the final volume of gas depends only on the limiting reactant.
   - **Equilibrium:** equilibrium means equal rates, not equal concentrations; it needs a closed system; a catalyst doesn't move the position; higher pressure favours the side with fewer moles of gas; the yield of an exothermic forward reaction falls as temperature rises; the compromise conditions in the Haber and Contact processes.
   - **Redox:** oxidation is gain of oxygen (Core) or loss of electrons / increase in oxidation number (Extended); the oxidising agent is reduced; acidified KMnO₄ purple → colourless with a reducing agent; KI colourless → brown (iodine) with an oxidising agent.
   - **Acids, bases, salts:** alkalis are soluble bases; strong ≠ concentrated; thymolphthalein colourless in acid, blue in alkali; methyl orange red in acid, yellow in alkali; excess insoluble reactant then filter for soluble salts (titration for an alkali); insoluble salts by precipitation, then filter, wash and dry; the solubility rules' exceptions; amphoteric oxides ($\ce{Al2O3}$, $\ce{ZnO}$) react with acids and bases.
   - **Periodic Table and metals:** reactivity increases down Group I and decreases down Group VII; a more reactive halogen displaces a less reactive halide; noble gases are unreactive because of a full outer shell; the reactivity series order (with carbon and hydrogen); aluminium's apparent unreactivity from its oxide layer; rusting needs oxygen and water; sacrificial protection works because zinc is more reactive and loses electrons first; alloys are harder because different-sized atoms stop layers sliding; metals below carbon are extracted by reduction with carbon, aluminium by electrolysis.
   - **Environment:** CO₂ and methane cause global warming by absorbing thermal energy and re-emitting it (not "the ozone hole"); NOx forms when nitrogen and oxygen from the air react at the high temperature in engines, not from the fuel; SO₂ and NOx cause acid rain; carbon monoxide comes from incomplete combustion; water treatment: chlorination kills microbes, carbon removes tastes and odours.
   - **Organic:** saturated means only C–C single bonds; aqueous bromine decolourises with alkenes (orange → colourless), not alkanes; cracking needs high temperature and a catalyst; addition gives one product; substitution with chlorine needs UV light; general formulae; the -ane/-ene/-ol/-oic acid endings and numbering; ester naming (alcohol part first: ethyl ethanoate); fractions higher up the column have shorter chains, lower boiling points, higher volatility and lower viscosity; condensation polymerisation also forms a small molecule such as water; repeat units drawn with continuation bonds.
   - **Analysis and practical:** Rf = substance distance ÷ solvent distance, both from the baseline; a pure substance gives one spot and a sharp melting point; impurities lower the melting point and raise the boiling point; test results exactly as the qualitative-analysis notes give them (ppt. colours, "soluble in excess"); the gas tests; the flame colours; independent, dependent and controlled variables; reading to half the smallest division; anomalies and repeats.
   - **Caught in the full run (2026-12-09):** particle diagrams: an element needs every particle identical and of one type of atom (two kinds of diatomic molecule make a mixture); Group IV metals do form ions (Pb²⁺, Sn²⁺), so a group-to-charge table says "metals in I–III, non-metals in V–VII"; a filtration residue can be soluble (filtered crystals, undissolved excess); digital stopwatch times are recorded to the nearest second; fermentation gives ethanol and carbon dioxide; a repeat unit is the part that repeats to build the whole chain (poly(ethene)'s is $\ce{-CH2-CH2-}$, not $\ce{-CH2-}$); rusting increases the mass of the iron; burette readings are best written to 2 d.p., but the mark schemes accept 1 d.p. used consistently.
   - **Caught in owner review (2026-12-10):** in chromatography, how far a substance travels depends on how well it dissolves in the solvent and how strongly the paper holds it; "travelled further, so more soluble" holds only when the paper holds the substances about equally, so state that condition in the teaching, the check's prompt and every takeaway (Cambridge questions compare on solubility alone).
   - **Key length (rule 47):** compare each check's key with its distractors; a key that is the longest by far, or the only qualified one, is critical.
   - **State symbols:** every symbol equation in an Extended context, including mistakes, tips and takeaways, has them.
   - **Learn formulas and cheat-sheet rows** keep their conditions in the line itself ("volume of gas at r.t.p. = moles × 24").
3. **Coverage and levels.** Every statement is taught and covered by a goal at its level. Supplement content in a Core lesson is marked Extended, including in mistakes, tips, glossary definitions, takeaways and cheat-sheet rows. The Core path stands alone. Nothing beyond the syllabus is presented as required, and "not required" limits are respected.
4. **Exam fit.** Command words used as `command-terms.json` defines them; units, significant figures, signs and state symbols follow the conventions above; explanation examples read like full-mark answers.
5. **Practice.** Every check applies the idea and passes the rules in "Practice that is exam-ready". A recall-only check, a giveaway hint, a filler or joke option, or a check that repeats the example above it is a finding.
6. **Teaching.** A stuck 14-year-old could follow it. Figures match the text and alt text.
7. **Originality:** no pack set-up, substance-and-number combination or syllabus wording reused.

Run the gate, then probe one example or multiple-choice id with a wrong answer: `/Users/sakshamgoel/Documents/ProjectsInternships/research/aa-course-notes/.venv/bin/python scripts/notes/check-math.py --course igcse-chemistry-0620 --verify <item> <id> '<wrong tex>'` must FAIL (the system `python3` has no SymPy; set the same `AA_RESEARCH_DIR` first).

**You fix minors yourself.** Edit only this item's lesson, glossary and figure files, re-run the gate until it passes, and list each fix. **Don't fix criticals.** Report them with the correct chemistry; a fixer will act on them.

- **Critical:** wrong chemistry, a wrong answer, formula, equation, unit, sign or figure; a general statement false as written; a statement not taught; Supplement content unmarked in a Core lesson; a `truth` not computed from the question; copied pack set-ups; a check that fails errata rules 46–49 or 53; anything that would leave a student unable to follow the lesson.
- **Minor:** everything else worth fixing.

Reply with only:

```
SECTION: <item>
VERDICT: pass | minor-fixed | critical
CRITICAL: <numbered: json path — what is wrong, with the correct chemistry — the fix>, or none
FIXED: <numbered minors you fixed>, or none
CHECKS: gate <PASS/FAIL>; wrong-answer probe <FAILED as expected / passed wrongly>
```
