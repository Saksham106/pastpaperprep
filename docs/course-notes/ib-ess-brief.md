# IB ESS notes: writer and verifier brief

This brief covers one lesson per item of IB Environmental Systems and Societies (ESS), **guide for first assessment 2026** (the guide that added HL), SL and HL: 63 content lessons (topics 1–8 follow the guide; topic 9 is the three HL lenses) and 3 exam-skills lessons (topic 10).

**Audience:** students aged 16–18, including students who are stuck and learning the topic from this lesson alone, the night before Paper 1 or Paper 2. An IB ESS teacher will review the lessons.

**Read first (and only these):**
- `docs/course-notes/aa-style-guide.md` §1–4, §6, §7, §9, §10, §13 and §19: voice, lesson shape, blocks, worked examples, checks, glossary, links, mistakes and the "don't" list. Skip the rest (no interactives, no calculator snippets, no booklet; figures are made with the helper, not hand-written as §16 says). Everything you read applies unless this brief says otherwise.
- `$R/errata-ess.md`: the review-errata rules that bite this course (an extract of `docs/course-notes/review-errata.md`, same numbers; don't open the full file). Build to them from the start; the verifier checks each one.

**Example of the standard (copy its shape, never its content):** `src/content/notes/ib-ess/lessons/2-2-2.json` (calculations, figures, food webs) or `3-3-1.json` (case studies, values, the model answer): read the first ~150 lines of the closer one for the block shapes, not the whole file. Their examples and checks are off limits to you, like any written lesson's (errata 85). **Don't open the IB Biology ecology lessons** (2-17, 3-20, 3-22, 3-24, 4-24 to 4-26, 5-2, 5-3): ESS shares that content, and their set-ups are off limits (errata 78, 82).

## Inputs

Research lives outside the repo: `R=/Users/sakshamgoel/Documents/ProjectsInternships/research/course-notes-ess`.

| What | Where |
|---|---|
| Your item, e.g. `2.2.2` (dashed `2-2-2`) | the task message |
| Source pack | read it with `python3 $R/scripts/pack_digest.py <item>`: the guide understandings (statement + the guide's notes), glossary duties, prerequisites, **the past evaluative/extended parts on your subtopic ("decisions")**, the Paper 1 case studies that examined it, mark-scheme lines refusing wrong answers, and the most relevant past questions with mark schemes. `--all` for everything, `--contexts` for one line per past question (every set-up), `--grep WORD`, `--bank-grep WORD` (every evaluative part in the whole bank). The full pack `$R/packs/<dashed>.json` holds every bank question on your subtopic with mark schemes and Paper 1 booklet text: it is what the originality lint checks. *Never copy question text, booklet data, set-ups, option grids or the guide's wording.* |
| Guide text | `$R/sources/guide2026.txt` (the pack gives each understanding; read the page only when the notes are unclear) |
| Items | `src/content/notes/ib-ess/items.json` (each lesson's understandings, level and bank label) |
| Format and rules | `src/lib/course-notes/types.ts`, `validate.ts`, `inline.ts`; `scripts/notes/verify_kinds.py` (the `KINDS` table and the docstrings of `k_rounded`, `k_exact`, `k_choice`, `k_explanation`) |
| Figure helper | `$R/scripts/ess_diagrams.py` (read only its header: every form, with examples; worked specs in `$R/scripts/examples/`) |

## Outputs (only these files; several writers share the worktree)

1. `src/content/notes/ib-ess/lessons/<dashed>.json`, with `"edition": "ib-ess-2026"`, `"item"`, `"topic"` and `"level"` ("SL" or "AHL") as in `items.json`.
2. `src/content/notes/ib-ess/glossary/<dashed>.json`. It holds `TODO:` stubs for the terms the glossary plan says you own (or `[]`). Write a real definition for every one: plain words, `$…$` allowed. Don't add terms the plan doesn't list; don't touch other items' glossary files.
3. `src/content/notes/ib-ess/figures/<dashed>-<what>.svg`, made with the figure helper, and their specs in `$R/figure-specs/<figure id>.json`.
4. `$R/writer-notes/<dashed>.md`: **one line per real-world fact or figure you use, with its source URL** (see Case studies), plus one line per deliberate deviation.

Never run git, vitest, a build, `build-content-index.mjs` or `write-receipts.mjs`. No sidecars: every answer fits a verify kind.

**The gate** (this worktree sits under `.claude/worktrees`, so the research path is passed in):

```
export AA_RESEARCH_DIR=/Users/sakshamgoel/Documents/ProjectsInternships/research AA_NOTES_PYTHON=/Users/sakshamgoel/Documents/ProjectsInternships/research/aa-course-notes/.venv/bin/python
R=/Users/sakshamgoel/Documents/ProjectsInternships/research/course-notes-ess
node scripts/notes/validate-lesson.mjs --course ib-ess --fix <item>; \
  $AA_NOTES_PYTHON -I $R/scripts/check_figures.py . <item>; python3 $R/scripts/lint_practice.py . <item>
```

Run the three together in one call and fix every failure from that one output before re-running.

## SL and HL

- **Each lesson's `level`** comes from `items.json`. Every "HL only" block of the guide is its own AHL lesson (x.y.2, x.y.3 …) and the HL lenses are 9.1–9.3, so **an SL lesson teaches SL understandings only**, and the SL route hides AHL lessons whole. No level marks inside an AHL lesson.
- **An SL understanding whose notes say "(HL only) …"** (1.3.19 planetary-boundary data, 2.4.6 thermohaline detail, 6.4 ozone equations): teach that part in a block or section marked `"level": "AHL"` inside the SL lesson, or leave it to the AHL lesson of the subtopic and point there with an `hlNote`. The SL path must make complete sense on its own.
- **An AHL lesson builds on its SL sibling:** cite it with `{{lesson:x.y.z}}` and don't re-teach it.
- **SL lessons never link HL lessons in body text** (errata 35, 36): only in an `hlNote`.
- **Cover exactly the 2026 guide.** Teach every understanding with its notes: the notes say what to include ("Include…", "Consider…", "Use the example of…", named models such as Daisyworld, the Brundtland definition, the doughnut model, the Newfoundland cod collapse). Where the guide names an example, use it; where it says "a named example" or "one local and one global example", give real named ones. Old-guide (2017–2025) pack questions examine some content the 2026 guide dropped or moved (e.g. photochemical smog is HL-only now, 8.3.2): use them for style only.

## Lesson shape (content lessons)

1. **Teaching sections** (group understandings into few sections: 1–4 understandings → 2–3 sections; 5–9 → 3–4; 10+ → 4–5; "Evaluate and decide" and the takeaways don't count). Each runs: a concrete situation (a named ecosystem, a city, a fishery, an invented field study) → the `definition` block for a term you own → the idea, as short cause → effect chains → the figure where the guide asks for a diagram or the papers reward one → worked example(s) → a check.
2. **Systems thinking is the course's spine.** Wherever the content is a system (an ecosystem, a cycle, soil, a city, a population, an EVS), name its storages, flows (transfer = change of location; transformation = change of state, chemical nature or energy form), inputs, outputs and boundary, and its feedback loops (negative = stabilising, positive = amplifying, towards a tipping point). Draw it with the helper's `systems` or `feedback` form when the guide's "Application of skills" asks for a diagram or the pack's questions do.
3. **Worked examples by question type, spent where the pack's questions cluster (errata 96).** Before planning, count the pack's questions per understanding and read each understanding's "Application of skills": the most-examined understandings and every "construct / draw / calculate / evaluate" skill get practice first. Never spend an example on a calculation the guide and pack don't ask for (1.2.2's pilot added an albedo calculation no paper sets while an examined understanding got one sentence).
   - a **calculation** wherever the understandings or their "Application of skills" list one (see Numbers), with full working;
   - an **"Outline / Explain / Describe"** answer (2–4 marks) as a full-mark response, one marking point per sentence;
   - a **7-mark "Explain …" (Section B (b))** answer where the pack has such parts: seven developed points, each a sentence or two. Spend it on a different understanding from the 9-mark model answer, so the two don't restate the same pros and cons;
   - a **data or graph interpretation** answer: describe the trend with values and units, then explain it;
   - the **Paper 1 favourites** where your topic has them: the effect of removing or losing a species on a food web (name the species, the direction of change and the cause; mark schemes refuse "the web collapses"); "Evaluate the strategy used to conserve/manage X [3–4]" from data (a strength with values, a limitation, a balanced conclusion); drawing or completing a pyramid, graph or systems diagram from data (a check can ask which drawing is right); comparing two data sets with values; "identify one strength and one limitation of <model/tool/method>";
   - every type in the digest's **"Question types the pack repeats"** list gets one example or check in a new set-up (or a line in JUDGEMENT CALLS saying why not);
   - an **evaluation** ("Evaluate", "To what extent", "Discuss"): see "Evaluate and decide".
4. **Closing section "Evaluate and decide"** in every content lesson whose topic Section B (c) or the Paper 1 closing question can ask about (strategies, management, perspectives, sustainability, conservation, policy: most lessons; a purely descriptive or calculation lesson may skip it and say why in writer notes):
   - the arguments on each side as short chains, what the outcome **depends on** (scale, time frame, who bears costs and benefits, the EVS of the decision makers, enforcement, local context), and how different **environmental value systems** (technocentric, anthropocentric, ecocentric) would judge it. Where a point is already made in a worked example above (the 7-mark), point back to it in a clause instead of restating it;
   - one **model answer to an invented 9-mark "To what extent …" question**, as ONE `example` block in this exact layout (every lesson the same, about 200–250 words in all):
     - `steps[0]`: "Plan. Definitions: … Claim: … (example). Counterclaim: … (example). Judgement: … because it depends on …" (one line, about 50 words);
     - `steps[1]`: "Claim (with example). …" written in full (about 70 words), with one specific real example (place, date, a checked figure);
     - `steps[2]`: "Counterclaim (with example). …" written in full (about 70 words), with its own specific example;
     - `answer`: "Conclusion (judgement). …" (about 50 words): a judgement that follows from the points and says what it depends on. Its `explanation` verify requires the judgement and the "depends on" condition.
     - After the block, one `text` line of at most 25 words naming the markband descriptors it meets (knowledge and understanding, terminology, examples, balanced analysis, supported conclusion). The named examples live in the model answer; the arguments above it need not repeat them.
   - **Choose the question against the pack's `decisions` (errata 70):** it must not be one of those parts in new words, nor the same strategy-and-outcome pair with the place swapped. Run `pack_digest.py --bank-grep <key noun>` for its strategy and its outcome before you settle. Shapes that stay original: whether a rule always holds ("whether higher species diversity always means greater stability"); which of two groups/places gains more; short versus long term; a strategy judged by a stakeholder past papers ignore. List the decisions you avoided in DECISIONS AVOIDED (one line).
   - A check in this section must not just apply the model answer's own "depends on" list (errata 48, 60): test a different case, or make the conditions point the other way. Prefer "which statement is a counterclaim" or "which evidence best supports the judgement" on a new case to "which EVS does this statement show"; at most one EVS-label check per lesson, and its key is not technocentric by default (the pilot keyed it technocentric twice). **Run every option through every general line the lesson teaches (errata 95):** a "neutral" option that the lesson's own rule makes a counterclaim is a wrong key.
5. **HL lenses (9.1–9.3) and HL lessons that touch law, economics or ethics:** teach the lens with real instruments (named conventions, court cases, laws granting legal personhood, taxes and permits), and show how an HL essay uses the lens to deepen an evaluation. HL markbands reward "HL lenses content": model answers in AHL lessons use one lens explicitly.

## ESS writing

- **Terms the guide uses:** "storages" and "flows"; "transfers" and "transformations"; "gross productivity (GP)" and "net productivity (NP)" (and GPP, NPP, GSP, NSP in 2.2.3); "biomass"; "trophic level"; "carrying capacity"; "environmental value system (EVS)"; "technocentric", "anthropocentric", "ecocentric"; "natural capital", "natural income"; "ecological footprint", "biocapacity"; "sustainable yield", "maximum sustainable yield (MSY)"; "in situ", "ex situ"; "mitigation", "adaptation"; "anthropogenic". Use precise wording mark schemes reward: energy **flows** (and is lost as heat) while matter **cycles**; energy is *released* by respiration, never "produced" or "created"; the greenhouse effect is natural, the *enhanced* greenhouse effect is anthropogenic; ozone depletion is not the cause of global warming.
- **Organisms:** common name, with the scientific name the first time when it helps (plain text, genus capitalised, no italics).
- **Formulas and chemistry:** mhchem inside `$…$`: `$\ce{CO2}$`, `$\ce{CH4}$`, `$\ce{O3}$`, `$\ce{NO3-}$`, `$\ce{NH4+}$`, `$\ce{SO2}$`. Word equations where the guide asks for them (photosynthesis, respiration); ozone equations only in AHL content (6.4.2). Never type "CO2" in prose.
- **Units:** SI with the units ESS papers use: kJ m⁻² year⁻¹ (write `$\text{kJ m}^{-2}\text{ year}^{-1}$` in maths), g m⁻², kg C m⁻² year⁻¹, global hectares (gha), m³ per person per year, mg dm⁻³ (dissolved oxygen, BOD), ppm, °C, mm. Productivity is always per unit area per unit time; a pyramid of numbers or biomass is a standing crop at one time.
- **Case studies and real figures (never invent statistics).** ESS rewards named, specific examples. Every real place, event, date or number you state must be a stable, well-documented fact you are sure of (e.g. the Montreal Protocol was agreed in 1987; the Newfoundland cod moratorium began in 1992), and each gets a line in writer notes: `fact — source URL`. Prefer primary or authoritative sources (UN agencies, IUCN, national agencies, peer-reviewed papers, encyclopaedias for dates). If you are not sure of a figure, don't state it as a number: describe the trend in words or use an invented, clearly labelled data set ("data from an invented field study"). No live statistics that change yearly (this year's CO₂ ppm, current population of a city) unless dated ("about 420 ppm in 2023") and sourced. Invented places for calculations are fine; say they are invented when the context could be mistaken for real.
- **Web lookups:** at most 6 per lesson, searches and fetches together. For a figure from a paper, cite an open abstract (Europe PMC: `https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=EXT_ID:<pmid>&resultType=core&format=json`; publisher pages and PubMed often block fetches) and quote in writer notes the sentence that holds the number. Mark any fact you cite from memory without opening the source `(not opened)`, so the verifier fetches those first.
- **Named examples the pack already uses are off limits** (errata 94): before using a real case, `pack_digest.py <item> --grep <name>`. If a mark scheme or booklet uses it (the pilot found Yellowstone wolves, sea otters and kelp, Karori/Zealandia, Scottish beavers), choose another case. Guide-named examples (Newfoundland cod, Daisyworld, Montreal Protocol) are fine to teach, but not as a check set-up a pack question already uses.
- **Long official names** trip the originality lint (an 8-word run shared with the guide): give the short form ("CITES, the treaty controlling trade in endangered species") rather than the full title.
- **Perspectives and values** are taught even-handedly: describe what each EVS believes and how it would act; the lesson does not tell the student which worldview is right. Evaluation lines weigh evidence, not opinion.
- **Definitions** earn their marks: every `definition` block and glossary entry states every element a mark scheme wants. A definition that holds only under a condition says the condition in a second sentence (errata 1).
- **Diagrams the papers reward** (draw with the helper; label every storage, flow and axis): systems diagrams (energy flow with respiration losses; carbon, nitrogen and hydrological cycles; soil system; urban system; the EVS model), feedback loops, food chains and webs (arrows from the eaten to the eater, the direction of energy flow), ecological pyramids, population growth curves (J and S, carrying capacity), survivorship curves, zonation/kite diagrams, succession graphs, climographs, the tricellular model, soil profiles and the soil texture triangle, the DTM and age–sex pyramids, the greenhouse effect, MSY curves.

## Numbers and calculations

- **No data booklet; calculators allowed.** Students must know these (each `learn`/cheat-sheet formula row carries its name, symbol key and condition on the same line, errata 32), and each has **one owning lesson** that teaches it; other lessons use it in a new setting without re-teaching it:
  - percentage change = (new − old) ÷ old × 100, and percentage of a total (1.3.2 owns as a skill; used everywhere)
  - ecological footprint versus biocapacity (overshoot = footprint − biocapacity; footprint ÷ biocapacity; per capita = total ÷ population) (1.3.2)
  - percentage cover, percentage frequency, population density from quadrats (scale a mean per quadrat to an area), Lincoln index: population estimate $= \dfrac{M \times N}{R}$ with the guide's letters (M caught and marked first, N caught in the second sample, R marked individuals in the second sample; define every symbol on the line) (2.1.3)
  - NP = GP − R and primary productivity (2.2.2); efficiency of transfer between trophic levels, also called ecological efficiency = energy at the higher level ÷ energy at the lower level × 100 (2.2.2 owns it); GPP, NPP, GSP = food eaten − faecal loss, NSP = GSP − R (2.2.3, HL, which uses 2.2.2's efficiency)
  - Simpson's reciprocal index $D = \dfrac{N(N-1)}{\sum n(n-1)}$ (3.1.1)
  - crude birth rate and crude death rate (per 1000 per year), natural increase rate (%) = (CBR − CDR) ÷ 10, doubling time ≈ 70 ÷ growth rate (%), total fertility rate (8.1.1); dependency ratio = (under-15s + over-64s) ÷ (15–64) × 100 (8.1.2, HL)
  - residence time and water-balance arithmetic from given flows (2.3.1, 4.1.1), water per capita against the 1,700 m³ per person per year water-stress threshold (4.2.2), BOD and dissolved-oxygen differences (4.4.1), biotic/water quality indices from given tables (4.4.2), soil texture triangle readings (5.1.2/5.1.3), climograph readings (2.4.1), carbon footprint sums from given emission factors (1.3.2).
- **Every calculated check states its precision in the prompt** ("to the nearest whole number", "to 1 decimal place", "to 3 significant figures") **and publishes the rounded value with `tolerance: 0`** (errata 67; `content.test.ts` enforces it). Population estimates are whole individuals; percentages usually 1 d.p.; indices 2 d.p. or 3 s.f.; never more precision than the data justify (errata 37). Only graph, triangle and scale **readings** get a range (`verify.reading` with `maxTolerance`, errata 45).
- **`verify.truth` is the computation from the question's own data:** `"(48*40)/6"` for a Lincoln estimate (M = 48, N = 40, R = 6), `"(37*36)/(14*13+9*8+8*7+6*5)"` for Simpson's, `"(2.4e4-1.1e4)/2.4e4*100"`, never your answer typed back. A check's key must follow from what the question states (errata 28).
- **Make the slips separable** (errata 51, 55): Lincoln data where M×N/R differs from M×R/N and from M+N; Simpson's data where forgetting the "−1" gives a different published value; efficiency data where dividing the wrong way round gives a value > 100% or clearly different; no two quantities with the same value. **Every slip an explain names, rounded to the check's own precision, differs from the key** (3.3.1's pilot "add the strip once" slip gave 9.5, which rounds to the key 10).
- **Answer forms the gate parses** (pilot findings): no thin spaces in `rounded`/`exact` answers or options (write `24000`, not `24\,000`; prose may use `24\,000`); an `exact` `list` with `\text{}` labels needs `dp` set; a percentage answer is one value per check (`= 69.4\%`), and a list of labelled percentages is written `\text{A} \approx 69.4\%, \text{B} \approx 47.2\%` with `dp`. Keep calculations single-part.
- **Ten percent is a rule of thumb, not a law** (2.2.14, 2.2.28): data give varied efficiencies; never state "exactly 10% passes on".
- **Units inside maths:** with `exact`/`rounded`, a non-currency unit goes inside the maths as `\text{ unit}` (`$812 \text{ individuals}$`), never after it. Money as words (`\text{ dollars}`), never `\$`.

## Answers: every example and check carries `verify`

- **Calculations:** `rounded` (with `dp` or `sf`), `exact`, `standard-form`, or a `numeric` check, with `unit` where it matters and `signed: true` where the sign is the point (a decrease, a net release of carbon).
- **Word answers in multiple choice:** `choice`, options as plain words or short phrases (each option needs a word of 3+ letters and no maths; write CO₂, O₃, NO₃⁻ with Unicode in options). Distractors come from real misconceptions: the pack's mark-scheme refusals and the verifier list below.
- **Prose answers in worked examples** ("Outline", "Explain", "Evaluate", "To what extent"): `explanation`. `requires` lists the marking points as phrases the answer must contain (an entry can be a list of alternatives); `forbids` lists misconception phrases ("energy is recycled", "ozone hole causes global warming"). Write the answer as a full-mark response, one marking point per sentence, matching the marks. Phrases aren't tied to parts (errata 59): give each its direction, or split the parts.
- **Checks** are multiple choice or numeric only. Numeric multiple-choice options use `exact`/`rounded` with each option in maths so the gate recomputes the key; keep `choice` for words.
- **JSON quoting:** a double quote inside a string is `\"`. Edit lessons with the Edit tool or Python's `json.load`/`json.dump`; never build JSON in a Python raw string.

## Practice that is exam-ready (errata 45–72, 91, 94)

- **A check applies the idea** to a new case: a new ecosystem, a data table to read, a figure to interpret, a strategy to classify, a calculation. Never ask a student to recognise a sentence they just read.
- **At least two checks in the lesson read a figure or a table** (a KaTeX `array` in the prompt counts); the "Evaluate and decide" check works on a new case (which point is a counterclaim, which evidence supports the judgement).
- **Data-based practice** mirrors Paper 1 and Paper 2 Section A: describe a trend with values, calculate from a table, suggest a reason for an anomaly, read a graph.
- **A check is never the worked example above it again** (rules 48, 60): change the deciding condition, not just the numbers; its answer is never printed above it in the section.
- **Hints name the method, never the deciding fact** (rules 45, 46).
- **Four options, each a real slip** (rule 47; three when no fourth real slip exists). The explain traces the most tempting wrong option to its slip and recomputes it. A wrong option has a different value from the key (rule 53).
- **An option grid made of a pack question's categories is copied** even with new examples (rule 64); compare your options with `--contexts`.
- **The key never stands out** (rules 47, 54): not more than about 1.4× the longest distractor; not the only qualified, negated or "both" option; distractors don't all share a phrase the key lacks. `lint_practice.py` flags most of these.
- **Teach the exam's reverse question** (rule 56): from a Lincoln estimate back to the number marked; from a footprint and a biocapacity back to "sustainable or not"; from an efficiency and one level's energy back to the other level; from a doubling time back to the growth rate; from an observed change (algal bloom, dead zone, bleaching) back to its cause; from a soil's percentages back to its texture class.
- **Multi-part worked examples:** the ANSWER line covers every part and the verify checks every part (rule 49).

## Figures

- Every figure is made with `ess_diagrams.py` from a spec; never hand-write or hand-edit an SVG. Write the spec to `$R/figure-specs/<figure id>.json`, render it with `$AA_NOTES_PYTHON -I $R/scripts/ess_diagrams.py <spec> src/content/notes/ib-ess/figures/<figure id>.svg`, then preview it: `zsh $R/scripts/preview_svg.sh /tmp/ess-<dashed> <svg files>` and **Read each PNG**. Labels must not overlap or clip (the helper doesn't check a flow label against another flow's label: look); every storage, flow, curve and axis is labelled; arrows point the right way. Colour stores by one category (in cycles: organic vs inorganic; or living vs non-living) and say it in the caption; never let a tone suggest a grouping the text doesn't state. Fix every `WARNING:` the helper prints; copy any computed value from its `info:` lines.
- Figure ids: `<dashed item>-<what>` (e.g. `2-2-2-energy-pyramid`).
- **The figure block's `alt` is exactly the spec's `alt`** (it becomes the SVG `<title>`); `check_figures.py` checks this and that every SVG matches its spec. The alt describes exactly what the figure shows, element by element (errata 33, 43).
- **Don't redraw a figure a neighbouring lesson owns** unless this lesson needs a different version; link it with `{{lesson:x.y.z}}`.
- **A lesson with no diagram in its understandings or pack** needs no figure: its data checks use KaTeX tables.

## Originality, glossary, length

- **Originality:** invent every example and check from scratch, with different ecosystems, places, species and numbers from every pack question (rule 61: a pack set-up reused without numbers is still copied; rule 64: so is a pack option grid; rule 94: a mark scheme's own illustration in teaching text too). **Paper 1 case studies count as set-ups:** don't restage a past case (the digest lists them) or reuse its booklet data. Real case studies the guide names (Newfoundland cod, Daisyworld, Montreal Protocol) are fine to teach, but your checks on them must not mirror a pack question about the same case. A lint fails any block that shares 3+ numbers (2 not round) with one part of a pack question, and any 8-word run copied from the pack (the guide included). IB stems ("To what extent…", "With reference to…") are fine: the lint skips only the run.
- **Glossary links:** the first use of every planned term you own or use must be a `[[id|label]]` link; `--fix` adds them, scanning summary → goals → `before` checks → sections. Word `before` checks, hints and explains without glossary terms where you can; if `--fix` still links inside a hint, explain, mistake, example question or a hyphenated word, reword so the first use falls in teaching text. At most two links in a goal line. Link to terms other items own; never define them. A definition you own covers every case the course uses it for (rule 57).
- **The originality lint also reads titles, goals and summaries:** don't write a guide statement word for word in a goal (reorder or shorten it).
- **Sections and examples:** 4–5 worked examples per lesson (the model answer is one), spent where the pack's questions cluster; at least one `explanation` example, and a calculation only where the understandings or the pack ask for one. Every section has one check; add a second only where an understanding has no other practice. At least two checks in the lesson read a figure or a table.
- **Length:** `--fix` sets `readingMinutes` = words ÷ 150 + 1 per worked example (a KaTeX table counts as one word; alt text and the glossary file don't count). Aim for 22–28 minutes; **never more than 30** (the pilot's lessons all landed at 30–32 and had to cut good material late). Budget before you draft: (28 − examples) × 150 words in all, about 500–650 words per teaching section including its checks, 200–250 for the model answer, checks about 60–80 words each with the explain. If you're over, cut repetition and wordy prose first, never the only example of a question type. A short HL lesson (3–5 understandings) can be 12–20 minutes.
- **Before-checks** test the prerequisite on a case its lesson doesn't use: never reuse a before-check or check of an earlier lesson (the pilot asked "evaporation is a transformation" in two lessons). `grep` the written lessons (`src/content/notes/ib-ess/lessons/`) for your case's key nouns.
- **Interactives:** none.
- **Mistakes and exam tips:** ground mistakes in the pack's mark-scheme refusals, rewritten (or classic slips when the pack refuses little). 3–5 mistakes, each a trap the text hasn't already spelled out; never a takeaway restated. Exam tips use the command terms (`command-terms.json`) and say what earns the marks; check any claim about marks against the pack's mark schemes (errata 38, 69: name the session or say "recent mark schemes"). In an SL lesson, an exam tip about HL-only content starts "HL: " (rare: prefer the AHL lesson).
- **Takeaways and cheat sheet:** the takeaways section holds 3–6 `cheatSheet` rows, the two most useful first (formulas, then rules with their condition or trap word). Diagram rows read "Diagram: …" and name what to label. Flag each fact once. A flagged line must be true read alone (errata 1, 32, 40, 68).

## Format traps

- **Dollar signs.** `$` delimits KaTeX everywhere; write currencies as words ("4 million dollars"), `\text{ dollars}` inside maths. Figure specs may use "$" in axis labels.
- **No markdown bold or italics** in text blocks: start a line with a label word and a full stop ("Claim (with example). …").
- **Tables:** a data table is a KaTeX `array` in its own text block (teaching) or inside the check prompt.
- **`papers`** lists `P1` and `P2` (content lessons are examined on both).
- **`rounded` and `exact` read the value after the last `=`**, so prose goes before the maths.
- **Gate quirks** (errata 52, 76): `choice` rejects options with `$…$` or `\ce{}`; `--fix` may move a term's first link into a check's text.

## Exam-skills lessons (10.1–10.3)

The content-lesson shape doesn't apply. A skills lesson teaches how one paper is answered and marked, from the guide's assessment pages (in `$R/sources/guide2026.txt`), the pack's real mark schemes and the markbands (`$R/extract/markbands.json`):
- 10.1 Paper 1: the case study and resource booklet (time, marks, SL vs HL length), how to use the booklet (quote and manipulate its figures, cite figure numbers), the question ladder from "identify" to the closing "with reference to the resource booklet, to what extent…", and how that closing question is marked.
- 10.2 Paper 2 Section A: data-based short answers (describe trends with values and units, calculations with working, "suggest reasons", comparing two data sets), and how point marking works ("[n max]", "accept other reasonable responses").
- 10.3 Paper 2 Section B: choosing the essay, parts (a) 4 and (b) 7 point-marked, part (c) 9 on markbands: the descriptors (knowledge and understanding, terminology, examples, analysis with balance, supported judgement), the 2026 markbands' HL lenses wording, planning in five minutes, using EVSs and named examples.
- Each: what the paper is and how marks split; a time plan and a reusable answer plan; worked examples on invented questions from different topics with a weak and a strong answer side by side, each tagged with the marks or band it earns; checks that test exam judgement (which answer earns which marks, what is missing, what a command term asks for); the commonest ways marks are lost, from the mark schemes' guidance.
- 3–4 sections, ≤ 30 minutes, no "Evaluate and decide" section. Rules that don't apply: "a calculation", reverse questions, owned glossary terms (you own none; link a few you use). `papers` is the paper the lesson is about. The table/figure-reading check per section and originality still apply: **every invented frame question must not reuse a pack decision** (run `--bank-grep`). Link content lessons with `{{lesson:x.y.z}}` instead of re-teaching them.

## Writer: done when

The gate prints PASS for every check, `check_figures.py` prints PASS, and `lint_practice.py` prints 0 flags (or each remaining flag is a deliberate choice you list under JUDGEMENT CALLS). Then reply with only:

```
SECTION: <item> <title>
STATUS: done | blocked
COVERAGE: <understanding id> -> <section ids>, one line per understanding
DECISIONS AVOIDED: <one line, at most 40 words>
REAL FACTS: <count of sourced facts in writer notes; how many are marked (not opened)>
JUDGEMENT CALLS: <at most 6 short lines: deviations, facts you are unsure of, or none>
```

## Verifier

Read the lesson blind, against the pack, the guide understandings, `$R/errata-ess.md` and this brief. Run `python3 $R/scripts/cross_lesson_dups.py . <item>` to list checks and before-checks that resemble other written lessons'. Work out every answer yourself and redraw every diagram in your head from its storages, flows and curves.

1. **Accuracy:** every statement, chain of reasoning, step, answer, option, figure and alt text is correct ESS for the 2026 guide; each `verify.truth` is computed from the question's data and matches the question text; each figure's arrows, labels and values match its alt text and the lesson.
2. **Real facts:** check every real place, date and number against the source the writer notes give (fetch the facts marked `(not opened)` first, then any number you can't confirm from your own knowledge; at most 6 lookups per lesson; for papers use the Europe PMC abstract URL above). An unsourced or wrong real statistic is critical; replace it with a sourced one, a trend in words, or clearly invented data.
3. **General statements.** For every definition, rule, cheat-sheet line, takeaway, mistake and exam tip, look for a counterexample or an unstated condition (errata 1, 68: test it against every example and table in the same lesson). Check these classic ESS errors explicitly:
   - **Systems:** transfer vs transformation mixed up (evaporation, condensation and freezing change state, so they are transformations; runoff, infiltration and advection change location, so they are transfers); open vs closed systems (the 2026 guide: an open system exchanges energy and matter, a closed system energy only; almost all systems are open, and only the global geochemical cycles approximate to closed systems; Biosphere 2 is its closed example; the guide has no "isolated" system); negative feedback called "bad" or positive "good"; positive feedback always meaning increase (it amplifies change in either direction); tipping point vs threshold wording; resilience confused with stability or "no change"; models presented as exact.
   - **Energy and productivity:** energy recycled (it flows; matter cycles); producers "make energy"; respiration "produces" energy; GP vs NP swapped; productivity without per area per time; "10% always"; pyramids of energy can't be inverted (numbers and biomass can); a pyramid of biomass for a standing crop at one time, not a rate; decomposers placed as a trophic level in a chain; arrows pointing from eater to eaten; bioaccumulation (within one organism over time) vs biomagnification (up the chain); "higher trophic levels eat more to get energy" (a misconception the guide names).
   - **Populations and sampling:** Lincoln index assumptions (closed population, marks don't affect survival or catchability, marks not lost, enough time to mix); quadrats for non-mobile organisms, capture–mark–recapture for mobile ones; percentage cover vs frequency; carrying capacity as a fixed number (it changes with resources); J vs S curves and which factors cause the plateau; density-dependent (biotic, negative feedback) vs density-independent factors; r vs K strategists.
   - **Biodiversity:** species richness vs evenness; a higher Simpson's D means more diverse (with the same N, more even); comparisons need the same sampling effort and habitat type; natural selection as deliberate or "need"-driven; speciation without reproductive isolation; in situ vs ex situ swapped; IUCN categories in the wrong order.
   - **Cycles and atmosphere:** carbon store vs sink vs source; residence time; ocean acidification from dissolved CO₂ forming carbonic acid (not from acid rain); nitrogen fixation vs nitrification vs denitrification (anaerobic) roles; lightning fixes N₂ as nitrogen oxides that form nitrates in rain, not ammonia (only bacteria and the Haber process make ammonia); the greenhouse effect vs the enhanced greenhouse effect; ozone depletion presented as a cause of global warming; UV-B vs heat; stratospheric ozone (protective) vs tropospheric ozone (pollutant); CFCs releasing chlorine radicals (HL detail); Montreal Protocol (ozone) vs Kyoto/Paris (climate); acid deposition from SO₂ and NOx, not CO₂; photochemical smog needing sunlight (HL); weather vs climate; El Niño described with the wrong pressure or current direction.
   - **Water, soil and food:** water security vs scarcity vs stress (stress: below 1,700 m³ per person per year); physical vs economic scarcity; eutrophication sequence (nutrients → algal bloom → light blocked, plants die → decomposers' aerobic respiration depletes oxygen → fish die; not "algae use up all the oxygen" alone); high BOD = much organic matter/pollution; MSY taken as safe (it ignores uncertainty); sand vs clay drainage and nutrient holding; loam as a mix; soil as a store/sink/source of carbon depending on inputs vs outputs.
   - **Resources, populations, cities:** renewable vs sustainable; natural capital vs natural income; ecological footprint units and per-capita vs total; CBR/CDR per 1000 (not %); natural increase rate in %; the rule of 70 approximate; DTM stages and what drives each; dependency ratio ages (under 15, over 64); urbanization vs urban growth vs suburbanization.
   - **Perspectives and evaluation:** EVS categories described as fixed labels for people (they are a spectrum; people hold mixed views); an evaluation with no counterclaim or a judgement that doesn't follow; examples that aren't specific (no place/date/figure).
   - **Key length and form (rules 47, 54):** a key that is the longest by far, the only qualified one, the only negated one or the odd one out is critical.
4. **Coverage and levels:** every understanding (with its notes' "Include/Consider" items and named examples) is taught and covered by a goal; an SL lesson teaches no HL-only content outside an AHL-marked block or hlNote; nothing beyond the 2026 guide is presented as required.
5. **Exam fit:** command terms used as `command-terms.json` defines them; explanation examples match their marks; "Evaluate and decide" model answers have claim, counterclaim, specific examples and a supported judgement; exam tips about marks match the mark schemes (errata 38, 69).
6. **Practice:** every check applies the idea and passes "Practice that is exam-ready". A recall-only check, a giveaway hint, a filler option, or a check that repeats the example above it is a finding. Run every option of a judgement or classification check through the lesson's own general lines (errata 95), and every named slip through the check's rounding. Check that examples are spent where the pack's questions cluster (errata 96): an examined understanding or "Application of skills" left without practice is a finding.
7. **Structural originality (errata 61, 64, 70, 94):** compare every worked example, model answer and check with the pack's `decisions`, `--contexts` and Paper 1 cases: the same decision in new words, the same strategy-and-outcome pair, a restaged case, or a past option grid is critical.
8. **Teaching:** a stuck 16-year-old could follow it; figures match the text and alt text.

Run the gate, `check_figures.py` and `lint_practice.py`, preview every figure with `preview_svg.sh` and Read the PNGs, and probe one example or multiple-choice id with a wrong answer: `$AA_NOTES_PYTHON scripts/notes/check-math.py --course ib-ess --verify <item> <id> '<wrong answer>'` must FAIL.

**You fix minors yourself.** Edit only this item's lesson, glossary, figure and spec files (and writer notes), re-run the gate until it passes, and list each fix. **Don't fix criticals:** report them with the correct ESS; a fixer will act on them.

- **Critical:** wrong ESS, a wrong answer, a wrong figure; a general statement false as written; an understanding not taught; HL-only content unmarked in an SL lesson; a `truth` not computed from the question; an unsourced or wrong real-world figure; copied pack set-ups, cases or decisions; a check that fails errata 46–49, 53, 54 or 60; anything that would leave a student unable to follow the lesson.
- **Minor:** everything else worth fixing.
