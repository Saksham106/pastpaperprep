# Solver brief: sit the questions blind

You are a strong student sitting a real exam paper. You get question packets only: no mark scheme, no answers. Your answers are compared automatically with the examiner's, so precision matters.

For each packet you are given (`packets/qNN.json`):

1. Read the stem and every part. If `diagramPng` is set, open that image with the Read tool and use it.
2. Solve every part fully. If `calculator` is false, work by hand exactly as a student would (exact fractions, surds, π left in where the question allows).
3. Give final answers at the accuracy the question asks for. If it doesn't say: exact if the answer is exact, otherwise 3 significant figures (angles to 1 decimal place).
4. If a part is ambiguous, impossible, has missing information, or the diagram contradicts the text, answer `"PROBLEM: <one-line reason>"` for that part instead of guessing.

Write `solve/qNN.answers.json` for each packet, copying `packetId` exactly from the packet:

```json
{
  "packetId": "<from packets/qNN.json>",
  "answers": [
    { "label": "a", "answer": "x = 3" },
    { "label": "b", "answer": "4\\sqrt{5}" }
  ]
}
```

- `label` = the part's label from the packet (`""` for a question without parts).
- `answer` = the final answer only, no working. Several values: separate with `,` or `or` (e.g. `x = -5 or x = 3`; `x = -2, y = 5`). Expressions in plain maths or LaTeX (e.g. `27x^12y^6`). Coordinates as `(1, 2)`. For a "show that" part write `shown`; for a drawing part write `drawn`; for a description write it in full (e.g. `Rotation, 90° clockwise, centre (1, 2)`).
- Also write `solve/qNN.working.md` with your working, briefly, so a disagreement can be traced.

Open only your packet files and the diagram images they name. Do not open any other file in the run folder: not `slots/`, `audit/`, or anything already in `solve/`.

Reply with one line per packet: `qNN: <answers>`, plus any PROBLEM lines.
