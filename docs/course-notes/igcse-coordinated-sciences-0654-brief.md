# IGCSE Co-ordinated Sciences 0654 notes: writer and verifier brief

This brief covers one lesson per leaf section of Cambridge IGCSE Co-ordinated Sciences (Double Award) 0654, syllabus for 2025–2027 version 1 (the 2028–2029 syllabus has the same content): biology B1.1–B19.2, chemistry C1.1–C12.5, physics P1.1–P6.2.3, with B10.1 and B18.2 split in two, plus five practical-skills lessons PS1.1–PS1.5. 149 lessons.

**Audience:** students aged 14–16 taking the double award, including students who are stuck and learning the section from this lesson alone. Teachers of the three sciences will review the lessons.

**How this course is built: adapted, not copied.** Every 0654 section has a reviewed lesson in our single-science courses (IGCSE Biology 0610, Chemistry 0620, Physics 0625), named in your pack. 0654 is broadly a subset of those syllabuses, with its own codes, its own wording and often a different Core/Supplement split. You adapt the source lesson to 0654: keep what makes it good (teaching order, accuracy, misconceptions, figure ideas), teach exactly 0654's statements at 0654's tiers, and write every sentence, example and check new. The single-science pages stay live, so a near-copy would be a duplicate page; the gate enforces this.

**Read first (once per run, not once per item):**
- `docs/course-notes/aa-style-guide.md` §2–4, §9, §13, §16 and §19 (voice, lesson shape, blocks, glossary, mistakes, figures, the "don't" list), and §6–7 for the example and check block format only: their counts (examples per section, calculator and Paper 2 examples) are IB rules; this brief's counts win. Skip §1, §5, §8, §10–12, §14–15, §17–18.
- **Your science's conventions:** `R/conventions/biology.md`, `chemistry.md` or `physics.md` (notation, data and accuracy, answers, and the classic-error list, extracted from the reviewed single-science brief); PS lessons read `R/conventions/practical.md`. Don't read the full single-science briefs.
- **`docs/course-notes/review-errata.md` rules 1, 25–72 and 77–94** (2–24 are IB, maths or gate-internal rules). Build to them from the start; the verifier checks every rule that applies. The ones that bite IGCSE courses most: 1 and 32 (standalone lines keep their conditions), 25 and 27 (tier on standalone lines and recalled values), 44, 45–67 (practice quality).

## Inputs

Research lives outside the repo: `R=/Users/sakshamgoel/Documents/ProjectsInternships/research/course-notes-0654`.

| What | Where |
|---|---|
| Your item, e.g. `B3.2` (dashed `B3-2`) | the task message |
| Pack overview | `python3 $R/scripts/pack_digest.py <item>`: statements, **source lessons to adapt and the statement map** (each 0654 statement, its closest source statement and that statement's tier there; "TIER DIFFERS" and "weak match" lines need care), glossary duties, prerequisites, real mistakes, past questions (8 per level; `--all` for every one, `--contexts` for every set-up and option grid, `--full` for whole stems) |
| The full pack | `$R/packs/<dashed>.json`: what the originality gate checks. It holds the 0654 statements, every prose line of the source lessons (`guide.guidance`) and every source example and check (`questions["Source lessons"]`) |
| The source lessons | the files the digest lists (`src/content/notes/igcse-…/lessons/…json`) and their figures. Read them in full. Never edit them; if one has an error, say so under JUDGEMENT CALLS |
| Every 0654 statement | `$R/extract/statements.txt` (to see what neighbouring sections own) |
| Items and levels | `src/content/notes/igcse-coordinated-sciences-0654/items.json` |
| Format and rules | `src/lib/course-notes/types.ts`, `validate.ts`, `inline.ts`; `scripts/notes/verify_kinds.py` (the `KINDS` table and the docstrings of `k_explanation`, `k_choice`, `k_ratio`, `k_chem_equation`) |

## Outputs (only these files; several writers share the worktree)

1. `src/content/notes/igcse-coordinated-sciences-0654/lessons/<dashed>.json`, with `"edition": "igcse-coordinated-sciences-0654-2025"`, `"item"` and `"topic"` as in `items.json`, `"papers"` from P1–P6 as the content is examined (Core content: P1, P3; Extended: P2, P4; practical contexts: P5, P6).
2. `src/content/notes/igcse-coordinated-sciences-0654/glossary/<dashed>.json`. It holds `TODO:` stubs for the terms the glossary plan says you own. Write a real definition for each, in your own words (`lint_source_overlap.py` flags an 8-word run shared with any single-science glossary): plain words, `$…$` allowed, no maths in the label. Don't add terms the plan doesn't list; don't touch other items' files.
3. `src/content/notes/igcse-coordinated-sciences-0654/figures/<dashed>-<what>.svg`, if any (see Figures).
4. `$R/writer-notes/<dashed>.md`, only for a deliberate deviation: one line each, with the reason.

Never run git, vitest, `build-content-index.mjs` or `write-receipts.mjs`. A sidecar in `scripts/notes/sidecars/igcse-coordinated-sciences-0654/<dashed>.py` is allowed only when no verify kind fits.

**The gate:**

```
AA_RESEARCH_DIR=/Users/sakshamgoel/Documents/ProjectsInternships/research \
AA_NOTES_PYTHON=/Users/sakshamgoel/Documents/ProjectsInternships/research/aa-course-notes/.venv/bin/python \
node scripts/notes/validate-lesson.mjs --course igcse-coordinated-sciences-0654 --fix <item>
```

Then `python3 $R/scripts/lint_practice.py . <item>` (practice tells) and `python3 $R/scripts/lint_source_overlap.py . <item>` (distance from the source lessons).

## Adapting a source lesson

0. **Plan from 0654 first.** Before opening the source lesson, write your section plan from the 0654 statements and the statement map. Then read the source for its facts, order, misconceptions and figures, and write your prose from your plan with the source closed. Pilot writers who drafted with the source open got 20–50 originality failures each and spent most of their tokens rewording.
1. **Statements first.** Teach every 0654 statement, at its 0654 tier, and nothing the 0654 syllabus doesn't examine. Read the statement map: 0654 moved about 70 source-Core statements into its Supplement (anaerobic respiration, homeostasis, trophic levels, the digestive enzymes, chlorophyll's role, graphite/diamond uses, electrode products, e.m.f. and p.d. definitions, velocity, Brownian motion, the transformer, thermal expansion explanations, …). In a Core 0654 lesson that content goes in Extended sections or blocks, even though the source taught it as Core. Where 0654 asks less ("limited to", fewer ions, no symbol equations, "details not required"), cut; where it asks something the source lacks (a weak match), write it fresh.
2. **Own words, all the way through.** The gate fails any run of 8 words shared with the source lessons' prose or with the syllabus. `lint_source_overlap.py` reports the share of the lesson's 6-word phrases found in the source lessons: keep it at or under 10%. Restructure as 0654 needs (different tiers often mean different section boundaries); don't paraphrase sentence by sentence.
3. **Every example and check is new.** New context, organism, compound, circuit, numbers and distractor set; the gate fails a source set-up's number set or wording just as it fails a pack question's. Swapping only the substance (egg for pear, 41° for 42°) is still a copy (rules 61, 64), and so is turning a case the source names in its prose (a periscope prism, a named everyday example) into your worked example. `pack_digest.py <item> --contexts` lists every pack and source set-up, and the neighbouring items' source set-ups (also off-limits). A source's distinctive **device** is a set-up too, whatever the organism or numbers: a harmless-tracer route, the same specimen's magnification sum, a "controls stated to rule out the other factors" stem with the source's option grid, a solute added to soil to wilt plants. Compare the reasoning each source check turns on, not just its nouns. Before-checks are set-ups too: a generic prerequisite grid ("how many outer electrons…" with total/8/other shell; solute/solvent/solution) copied from any source lesson is still a copy, and in a Core lesson a before-check tests only Core prerequisites. For a one-context statement ("diamond in cutting tools") change the device (rebut a claim, a data table, compare the two cases) rather than restaging the source's case. **Before you finalise, write one line per example and check in your head: "closest source/pack/neighbour set-up → what differs in the reasoning".** If only the substance, object or numbers differ, replace it. In the chemistry run 24 of 43 lessons had a critical, nearly all of this kind. Keep the source's question *types* where the papers ask them (a calculation, a data or graph question, an explain question, the reverse question), but not its cases.
4. **Keep the source's hard-won accuracy.** The source lessons passed blind verification, topic passes and owner review: their facts, conditions on general lines, and misconception lists are a good guide. Check each fact you reuse against the 0654 statement anyway (0654 sometimes words a definition differently: use 0654's meaning). **When you reword a general claim, keep its scope words** ("other", "most", "only", "Group I metals such as…") and recount the claim: two pilot criticals were source-true lines made false by a dropped qualifier ("like the other gaseous elements" → "like most gaseous elements"; "lithium, sodium and potassium float" → "the Group I metals float").
5. **0654's own links.** Where 0654 teaches the idea in another science and that 0654 lesson is already written (chemistry and biology are complete before physics), read it first: agree with it, link it, and use none of its cases.
    Lesson links and prerequisites use 0654 codes: `{{lesson:B3.1}}`, `{{lesson:C1.2}}`. 0654 teaches some ideas in two sciences (diffusion in B3.1 and C1.2; particles in C1.1 and P2.1; isotopes in C2.3 and P5.1; energy in B18.1, C5.1 and P1.6; electrons and current in C4 and P4; radioactivity and the atom in C2 and P5): where your lesson meets the other science's version, link that lesson in one short sentence. That is the double award's distinctive value and makes the lesson 0654's own.
6. **Papers are 0654's:** Papers 1/2 are 40 multiple-choice questions mixing all three sciences in 45 minutes; Papers 3/4 are 2-hour structured papers (120 marks) across the three sciences; Paper 5 (2 h) or Paper 6 (1 h 30 min), 60 marks. Name the paper style where it helps.

## Core and Extended

The syllabus has two columns: **Core** statements, which every student learns, and **Supplement** statements, which only Extended students learn. In `items.json` a Supplement statement in a Core lesson has `"level": "Extended"`.

- **The lesson's `level`** comes from `items.json`. Extended-only lessons: B8.4, B10.1.2, B13.3, B16.2, B18.2.2, C2.7, P2.1.3, P4.5.1–P4.5.6. All others are Core with Supplement content marked Extended.
- **Core lesson:** Core statements in normal content, under goals with no level. Supplement statements in content marked `"level": "Extended"`: a whole section for anything substantial; single blocks (text, example, check, fact, figure, mistake, tip) for small additions; each Extended goal gets `"level": "Extended"`. A Core student sees only Core content, so the Core path must make complete sense on its own: never rely on a hidden Extended block to explain a Core idea, and never put Supplement content in an unmarked block, mistake, tip, glossary definition or takeaway (errata 25, 27). **The 0654 tier decides, not the source's.**
- **Supplement content from another item** is allowed when Paper 4 asks it in this context: mark it `"level": "Extended"`; it needs no goal.
- **Definition blocks, mistakes and exam tips have no `level` field.** Put a Supplement one inside an Extended section; in the top-level `mistakes` and `examTips` lists start a Supplement one with `Extended: `.
- **Extended-only lesson:** no level marks inside; aim for 10–20 minutes.
- **`hlNote`:** only for a short pointer to Extended material taught in another lesson.
- **"Investigate" and "describe an experiment" statements:** teach the method a student would use or describe on Papers 5/6 (what is changed, measured and kept the same, the control, how the result is read, the expected result and why) with a practical-style example or check.
- **Split items:** B10.1.1 teaches pathogens, transmission, defences, disease control, that vaccines exist (Core) and virus features (Extended); B10.1.2 immunity and vaccination (Extended only). B18.2.1 teaches chains, webs, the feeding terms, human impact and (Extended) trophic levels; B18.2.2 energy transfer between trophic levels (Extended only). Each half links the other where it needs it; they share a bank label.
- **Practical lessons PS1.1–PS1.5** draw on all three sciences (the syllabus's experimental contexts, pp. 80–82: food tests, rates, salt preparation, titrations, ion and gas tests, springs, optics pins, circuits, heating and cooling curves). Mix biology, chemistry and physics examples across the five lessons, as Paper 6 does. Their sources are the practical lessons of all three courses; PS lessons are effectively written fresh. The language-of-measurement definitions (p. 83) are for using correctly, not recalling. **The 10% rule:** 0654 mark schemes accept 10% of either value, and papers word it both "within 10%" and "less than 10%": never put a check's key exactly on the 10% boundary. Before writing, read the PS lessons already written (`lessons/PS1-*.json`) and use none of their contexts (rule 62).

## Gate notes for this course

- The course gate runs in **physics mode**: truths may use `g` and the degree helpers `sind`, `cosd`, `asind`… (refraction, angles). Chemistry truths never use `Ar()`, `Mr()`, `BE()` or `Vm` (they hold IB data-booklet values): write the IGCSE numbers out (`"2.4/24"`, `"0.0500*(40+12+3*16)"`; Cl = 35.5). `chem-equation`, `formula`, `empirical_formula`, `ionic_formula` work as in 0620. Biology truths are plain arithmetic, as in 0610.
- **Calculated answers:** state the precision in the prompt ("to 3 significant figures", "to 1 decimal place") and publish the rounded value with `tolerance: 0` (errata 67; `content.test.ts` fails any other tolerance). Only graph and scale readings (`verify.reading`, `maxTolerance`) get a range, and their prompt says "read from the graph" or "estimate".
- `explanation` matching ignores case (it can't tell `Tt` from `tt`); `choice` options can't contain `$` or `\ce{}` (write plain text with Unicode, or use a maths kind); `rounded`/`exact` read the value after the last `=` (errata 52).
- **Gate quirks the pilot hit:**
  - `explanation` `requires` phrases are matched against the normalised answer, where a number and its unit are joined: `$6.0\ \text{g/dm}^3$` becomes `6.0g/dm3`, so write the requirement as `6.0g/dm3`. Every rewording of an answer means re-syncing its `requires`.
  - `choice` rejects options that look like numbers or configurations ("23.5 cm³", "2,8,8,1"): use element or word options, or the `list` kind with unitless maths and the unit in the prompt. `exact` multiple choice rejects `\approx` distractors. A precision-of-recording check ("23.5 vs 23.50") has no kind: test it as an explanation or skip it.
  - An identity answer (emergent angle = incident angle) is a computed truth like any other: write the plain value (`"35"`), not a contrived expression.
  - The originality gate reads TeX words (`\text`, `\xrightarrow`) and flags 8-word runs shared with the syllabus and mark schemes too. Keep the marking words (e.g. "within the limits of experimental accuracy") inside a sentence of your own, or quote the 0654 statement's own short phrase once.
  - `--fix` adds a term's first glossary link wherever it first appears. A first link in a goal is fine (the gate puts it back); move one that lands in a check prompt, explain or Extended block into Core teaching text.
- JSON: a double quote inside a string is `\"`. Edit with the Edit tool or Python's `json.load`/`json.dump`; never build JSON text in a Python raw string.

## Practice that is exam-ready (errata 45–67)

- **A check applies the idea** to a new case (new organism, results table, graph, circuit, compound, cross); never "which statement describes X?" with the lesson's own sentence as the key.
- **A check is never the worked example above it again** (rules 48, 60): change the deciding condition, and the answer must not be printed anywhere above it in the section. Neighbouring lessons don't repeat an example.
- **Hints name the method, never the deciding fact** (rules 45, 46).
- **Four options, each a real slip** (rule 47; three when no fourth real slip exists). The explain traces the most tempting wrong option to its slip, and that slip's number is recomputed. A wrong option has a different value from the key (rule 53).
- **The key never stands out** (rules 47, 54): not over about 1.4× the longest distractor; not the only option with "because", "so", "only", "net" or a qualifier the lesson just stressed; not the only negated or affirmative option; not the union of the distractors or the extreme value; distractors don't all share a phrase the key lacks. `lint_practice.py` flags most of these.
- **Include the exam's reverse question** where the topic has one (rule 56). A statement naming several factors or variables ("temperature and wind speed") gets practice on each. Where the pack's Paper 5/6 questions for your item use a method the statements don't name (a DCPIP test, a photograph shown at actual size), teach that method briefly in the practical example or check that uses it. Where a statement lists lettered calculation targets ("calculate (a) … (d)"), practise every letter in an example or check.
- **An ordering check** (rank A, B, C) traces every wrong order to a slip; arbitrary permutations are filler. A "student says X; why is the student wrong?" check whose key restates the definition just above is rule 60.
- **Every goal's stated skill gets at least one check**, and every lettered part of a statement ((a)–(d) properties, uses, factors) at least one example or check.
- **A check on a definition applies it** (a deduction, a reverse step, a new case); it never asks what happens at the defining value the definition just stated.
- **Practical set-ups are physically possible** (a gas is weighed in a rigid evacuated bulb, not an expanding syringe; a rate method names what is measured and how).
- **Avoid number collisions** (rule 55). **Multi-part examples:** the ANSWER covers every part and the verify checks every part (rule 49).
- **Tag Extended practice:** a check on Supplement content carries `"level": "Extended"`; every section a Core student sees keeps at least one Core check.

## Figures

Draw (or adapt) an SVG where a student must identify, label, draw or interpret something: cells, organs, apparatus, particle diagrams, dot-and-cross diagrams, reaction pathway diagrams, ray diagrams, circuits, field patterns, graphs. You may **copy a source figure** to `figures/<dashed>-<what>.svg` when it fits the 0654 statement and tier unchanged (rename it; the course must be self-contained; **write its alt text and SVG `<title>` from scratch**: the gate compares them with the source's), and must edit it when 0654's scope differs (remove labels 0654 doesn't ask for, move Supplement-only labels into an Extended figure). Follow the source brief's figure rules for your science (a drawn cell shows every structure its type has; red = oxygenated, blue = deoxygenated; ruled leader lines without arrowheads; arrows only for flow). Preview every SVG with `zsh $R/scripts/preview_svg.sh /tmp/0654-<dashed item> <svg files>` and Read each PNG. Alt text says what the figure shows, every label included.

## Glossary, links, length

- **Glossary links.** The first prose use of every planned term you own or use must be a `[[id|label]]` link; `--fix` adds missing ones. Link to terms other items own; never define them. A definition in a Core lesson that needs Supplement content says "(Extended: …)" for that part; a term whose plan tier is Extended starts its definition with "(Extended) ", as 0610 does. Forward links to a term a later lesson owns are fine. A definition you own covers every case the course uses it for (rule 57), including the other sciences' uses the plan's note names. After `--fix`, check each first link sits in teaching text a Core student sees.
- **Prerequisites:** start from the pack's `prerequisites`; cite them with `{{lesson:x}}` only when that lesson teaches the point (errata 35).
- **Size.** 0654 sections are smaller than the single-science ones:
  - sections: 1–3 statements → 2–3 sections; 4–8 → 3–4; 9+ → 4–5;
  - worked examples: about one per two statements (at least 2 per lesson, 4–6 for 9+ statements), spent where the papers ask most; at least one `explanation` example in a lesson with any Describe/Explain statement. Every section has at least one check;
  - run `--fix` (it sets `readingMinutes`; every option, hint, explain and alt text counts): bands are 8–15 minutes for 1–2 statements, 12–22 for 3–5, 18–27 for 6–9, 22–32 for 10+; never over 35. **Writers finish 1–2 minutes under the top of the band**, so the verifier's upgrade fits without cuts. Roughly 110 words a minute. Keep each check to about 60–80 words including its explain. Cut repetition before cutting an example; never drop the only example of a question type.
- **Mistakes and exam tips:** ground mistakes in the pack's mistakes, rewritten. Tips use the 0654 command words (Analyse, Calculate, Comment, Compare, Consider, Contrast, Deduce, Define, Demonstrate, Describe, Determine, Discuss, Evaluate, Examine, Explain, Give, Identify, Justify, Outline, Predict, Show (that), Sketch, State, Suggest) and say what earns the marks; "Complete", "Draw", "Use" are instructions, not command words.
- **Cheat-sheet flags:** flag each definition, fact, equation, condition or relationship **once**, where it is taught or in the takeaways. A flagged line must be true read alone, carry its conditions (errata 1, 32, 40) and its tier.
- **Interactives:** none.

## Writer: done when

For each item in your task: the gate prints PASS for every check, `lint_practice.py` prints 0 flags (or each remaining flag is a deliberate choice you list under JUDGEMENT CALLS), and `lint_source_overlap.py` prints no FLAG. Then reply with one block per item:

```
SECTION: <item> <title>
STATUS: done | blocked
ADAPTED FROM: <source course item(s)>, or "fresh"
COVERAGE: <statement id> -> <section ids>, one line per statement
JUDGEMENT CALLS: <scope and tier choices, source-lesson errors found, anything uncertain, or none>
```

## Verifier

Read the lesson blind, against the pack, `review-errata.md` (1, 25–72, 77–94), this brief and `R/conventions/<science>.md` (its Verifier section's accuracy checks and **classic-error list** apply in full). Work out every answer yourself.

1. **Accuracy.** Every statement, step, answer, option, equation, unit, figure label and explanation is correct science at IGCSE level. Each `verify.truth` is computed from the question's data and matches the question text exactly.
2. **General statements.** For every definition, rule, process description, test result, cheat-sheet fact, takeaway and exam tip, look for a counterexample or an unstated condition (errata 1). Use the source brief's classic-error list for your science.
3. **Coverage and 0654 tiers.** Every 0654 statement is taught and covered by a goal at its 0654 level. Check each "TIER DIFFERS" line of the statement map: content 0654 puts in the Supplement is marked Extended everywhere it appears (blocks, mistakes, tips, glossary, takeaways, cheat-sheet rows), even if the source course teaches it as Core. Nothing beyond the 0654 syllabus is presented as required; "limited to" and "not required" limits are respected.
4. **Adaptation.** No sentence, example, check or set-up reused from the source lessons (the gate and `lint_source_overlap.py` catch wording and numbers; you catch a reused case in new words, rule 61): compare every example, check and before-check with the "Source-lesson set-ups" list of `pack_digest.py --contexts`, and skim the source prose for named cases (everyday examples) turned into worked examples. Every general line reworded from the source keeps its scope words ("other", "most", "only"). Lesson links point to 0654 items. A cross-science link appears where 0654 teaches the idea in another science.
5. **Exam fit.** Command words as the syllabus defines them; units and precision as the source brief says; explanation examples read like full-mark answers.
6. **Practice.** Every check passes "Practice that is exam-ready". A recall-only check, a giveaway hint, a filler or joke option, or a check that repeats the example above it is a finding.
7. **Teaching.** A stuck 14-year-old could follow it. Figures match the text and alt text.

Run the gate, then probe one example or multiple-choice id with a wrong answer: `/Users/sakshamgoel/Documents/ProjectsInternships/research/aa-course-notes/.venv/bin/python scripts/notes/check-math.py --course igcse-coordinated-sciences-0654 --verify <item> <id> '<wrong answer>'` must FAIL (set the same `AA_RESEARCH_DIR` first).

**You fix minors yourself.** Edit only this item's lesson, glossary and figure files, re-run the gate until it passes, and list each fix. **Don't fix criticals.** Report them with the correct science; a fixer will act on them.

- **Critical:** wrong science, a wrong answer, unit or figure label; a general statement false as written; a 0654 statement not taught; Supplement content (by 0654's split) unmarked in a Core lesson; a `truth` not computed from the question; a copied pack or source set-up; a check that fails errata rules 46–49, 53, 54 or 60; anything that would leave a student unable to follow the lesson.
- **Minor:** everything else worth fixing.
