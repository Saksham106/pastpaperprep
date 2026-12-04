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
- **Syllabus:** Cambridge IGCSE Mathematics 0580, 2025–2027 syllabus, Extended tier. If an older exemplar tests something outside that syllabus, ignore it.
- **Non-calculator papers (calculator: false):** every answer must be reachable by hand with reasonable working. Use numbers that work out (exact fractions, surds, π left in, simple decimals). If a part asks for a rounded answer, it must also make sense without a calculator (e.g. estimation) and you must give the exact form.
- **Parts:** label parts like the paper does: `a`, `b`, `b(i)`, `b(ii)`. A question with no parts has a single part with label `""`. Part marks add up to the slot's marks.
- **Diagrams:** only if the question needs one, and only as a `diagramSpec` of one of these types (see `src/lib/predicted-papers/diagram-spec.ts` in the repo for the exact shape): `polygon` (shapes, triangles, circles with chords, labelled sides and angles, right-angle marks, "NOT TO SCALE"), `axes` (coordinate grid, straight lines and curves as point lists, labelled points), `venn` (2–3 sets with region labels), `bars` (bar chart or histogram). If your idea needs any other kind of diagram, choose a different idea. The diagram must agree exactly with the text. Use "NOT TO SCALE" wherever the real paper would.
- **Mark scheme:** rows per part, written the way the exemplars write them. For 0580: the `answer` cell holds the final answer (with "oe" where equivalent forms are fine); `marks` is that row's marks; `guidance` holds the partial marks ("M1 for …", "B1 for …", "SC1 for …", "FT their …"). Use only the board's codes (B1, B2, M1, M2, A1, SC1). The rows for a part add up to that part's marks (usually one row per part, as in the exemplars).
- **Answer spec** per part, for automatic checking: `{ "kind": "number", "value": 3.5 }` (add `"sf"`/`"dp"` when the question asks for that accuracy, `"unit"` if any, and `"exact"` for the exact form on non-calculator papers), `{ "kind": "exact", "value": "4.07 \\times 10^{-4}" }`, `{ "kind": "expression", "value": "27*x**12*y**6" }` (SymPy syntax), `{ "kind": "set", "values": ["3", "-5"] }`, `{ "kind": "show" }` for "show that", `{ "kind": "drawing" }` for constructions/sketches.
- **Worked solution:** clear numbered steps a 15–16-year-old can follow, ending at the mark-scheme answer. Short and correct beats long.
- Check your own answer twice by a different method before you write the file.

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
