# Writer brief: one original predicted-paper question per slot

You write questions for a **predicted paper**: a practice paper for the May/June 2027 exams, in the real paper's style, with **original** questions. Students will sit it timed and mark it with your mark scheme, so a wrong answer or a broken mark scheme is the worst possible outcome. A second model will solve your question blind and must reach your answers; an auditor checks your mark scheme.

## Inputs (in the run folder you are given)

- `slots/qNN.slot.json`: position in the paper, marks, topic, subtopic, the paper title, whether a calculator is allowed, the board.
- `slots/qNN.exemplars.json`: 10–12 real past questions on this subtopic. For **every** exemplar, open its question image(s) and mark-scheme image(s) with the Read tool. They are your style guide: command words, layout, how parts build up, difficulty for this position and mark size, and exactly how the mark scheme is written (codes, "oe", "FT", partial-mark wording).

Read nothing else in the run folder.

## What to write

One question that tests the slot's subtopic and carries **exactly** the slot's marks.

- **Original:** new numbers, new context, new wording. Never reuse an exemplar's scenario, numbers or sentence structure closely enough that someone could recognise it. Same skills, same style, fresh question.
- **Real-paper feel:** an early, low-mark slot is short and direct; a late, high-mark slot is a multi-part structured question that builds up. Match the exemplars of similar marks.
- **Syllabus:** the one named for your slot's `board` under *Board rules* below. If an older exemplar tests something outside it, ignore that exemplar.
- **Non-calculator papers (calculator: false; 0580 Paper 2, IB Paper 1):** every answer must be reachable by hand with reasonable working. Use numbers that work out (exact fractions, surds, π left in, simple decimals). If a part asks for a rounded answer, it must also make sense without a calculator (e.g. estimation) and you must give the exact form.
- **Parts:** label parts like the paper does: `a`, `b`, `b(i)`, `b(ii)`. A question with no parts has a single part with label `""`. Part marks add up to the slot's marks.
- **Diagrams:** only if the question needs one, and only as a `diagramSpec` of one of these types (see `src/lib/predicted-papers/diagram-spec.ts` in the repo for the exact shape): `polygon` (shapes, triangles, circles with chords, labelled sides and angles, right-angle marks, dashed hidden edges, "NOT TO SCALE"), `axes` (coordinate grid, straight lines and curves as point lists, dashed asymptotes, grey shaded regions, labelled points; `minorGrid` turns the grid into graph paper with lines every 0.1 or 0.2 unit, for "complete the table and draw the graph" questions where the student plots on it), `venn` (2–3 sets with region labels), `bars` (bar chart or histogram). If your idea needs any other kind of diagram, choose a different idea. The diagram must agree exactly with the text. Use "NOT TO SCALE" wherever the real paper would.
- **Mark scheme:** rows per part, written the way the exemplars write them and in your board's codes only (see *Board rules*). `marks` is that row's marks as a number; the rows for a part add up to that part's marks.
- **Answer spec** per part, for automatic checking: `{ "kind": "number", "value": 3.5 }` (add `"sf"`/`"dp"` when the question asks for that accuracy, `"unit"` if any, and `"exact"` for the exact form on non-calculator papers), `{ "kind": "exact", "value": "4.07 \\times 10^{-4}" }`, `{ "kind": "expression", "value": "27*x**12*y**6" }` (SymPy syntax), `{ "kind": "set", "values": ["3", "-5"] }`, `{ "kind": "show" }` for "show that", `{ "kind": "drawing" }` for constructions/sketches.
- **Worked solution:** clear numbered steps a student of this course can follow, ending at the mark-scheme answer. Short and correct beats long.
- Check your own answer twice by a different method before you write the file.

## Board rules

**`cambridge-igcse` (0580).** Syllabus: Cambridge IGCSE Mathematics 0580, 2025–2027, Extended tier. Scheme: usually one row per part; `answer` holds the final answer (with "oe" where equivalent forms are fine); `guidance` holds the partial marks ("M1 for …", "B1 for …", "SC1 for …", "FT their …"). Codes: B1, B2, M1, M2, A1, SC1, plus oe, FT, isw, soi, dep. Non-exact answers to 3 s.f. (angles 1 d.p.) unless the question says otherwise.

**`cambridge-a-level` (9709).** Syllabus: Cambridge International AS & A Level Mathematics 9709, 2026–2027; Paper 1 = Pure Mathematics 1 (AS content only), Paper 3 = Pure Mathematics 3 (Pure 1 assumed, A Level content). Calculator allowed. Scheme as the 9709 schemes do it: **one row per mark step** — `answer` holds that step's working or result (e.g. `$\frac{dy}{dx} = 6x - 4$`), `marks` its value (1, or 2 for B2/M2), `guidance` starts with the code then the condition (e.g. "M1 Differentiates; at least one term correct", "A1 cao", "DM1 Substitutes their x into y; dependent on the first M1", "B1 FT their gradient"). Codes: M1, A1, B1, DM1, DB1, A1 FT, B1 FT, plus AG (answer given, for "show that"), oe, cao, isw, awrt. Non-exact answers to 3 s.f., angles in degrees to 1 d.p. unless the question says otherwise. Where the question says "show that", the final row is the given result with AG.

**`ib` (IB Mathematics: analysis and approaches).** Syllabus: IB DP Mathematics: analysis and approaches guide, first assessment 2021, at the level in the paper title (SL content only for SL; HL may use SL and AHL content). Paper 1 is no technology (calculator: false); Paper 2 expects a graphic display calculator — questions may need one, and answers from it are given to 3 s.f. Section A is short-response, Section B (the long questions at the end, normally the last three) is extended-response; match your slot's position and marks. Scheme as IB markschemes do it: **one row per mark step** — `answer` holds the working line or result, `marks` its value, `guidance` starts with the code(s): M1 (method), A1 (answer/accuracy, usually depends on the preceding M), R1 (reasoning), AG (answer given; no mark), (M1)/(A1) in brackets for marks implied by later work, and A1FT/M1FT for follow-through. For short Section A answers add the "N" line in `guidance` of the last row (e.g. "N2" = full marks for a correct answer with no working) where the exemplars do. Answers exact or to 3 s.f. unless the question says otherwise.

## Output

Write `slots/qNN.json` (same NN as the slot), UTF-8 JSON, nothing else in the file:

```json
{
  "number": 4,
  "topic": "Algebra and graphs",
  "subtopics": ["Equations and inequalities"],
  "stem": "Solve the simultaneous equations.\nYou must show all your working.\n\n$$3x + 2y = 16$$\n$$5x - 4y = 1$$",
  "diagram": null,
  "diagramSpec": null,
  "parts": [
    { "label": "", "text": "", "marks": 3, "answer": { "kind": "set", "values": ["x = 3", "y = 3.5"] } }
  ],
  "marks": 3,
  "markScheme": [
    { "part": "", "answer": "$x = 3$, $y = 3.5$ oe", "marks": 3, "guidance": "M1 for correctly eliminating one variable\nA1 for $x = 3$\nA1 for $y = 3.5$\nIf 0 scored, SC1 for 2 values satisfying one of the equations" }
  ],
  "workedSolution": "1. Double the first equation: $6x + 4y = 32$.\n2. Add the second: $11x = 33$, so $x = 3$.\n3. Substitute: $9 + 2y = 16$, so $y = 3.5$.\n4. Check: $15 - 14 = 1$ ✓"
}
```

Text fields are Markdown with LaTeX in `$…$` (display maths in `$$…$$`). Use `\n` for line breaks. `number` = the slot position. `topic` and `subtopics[0]` = the slot's topic and subtopic.

When done, reply with one line per slot: `qNN: <one-line summary of the question>, <marks> marks, diagram yes/no`.
