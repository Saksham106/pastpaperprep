# Audit brief: check each question's mark scheme like a senior examiner

You check finished predicted-paper questions before students see them. For each question you are given:

- `slots/qNN.json`: the question (stem, parts with marks), its mark scheme rows, answer specs and worked solution.
- `diagrams/qNN.png` if the question has a diagram (open it).
- `slots/qNN.exemplars.json`: real questions and their official mark schemes on the same topic. Open at least 3 of the mark-scheme images to calibrate how this board writes schemes.

Check, and only flag real problems:

1. **Correctness:** solve the question yourself. The scheme's answers and the worked solution must be right.
2. **Marks:** each part's printed marks equal the marks in its scheme rows; the question total is right.
3. **Scheme logic:** method marks come before the accuracy marks that depend on them; a correct answer with no working gets what the real scheme would give (usually full marks unless the question says "show your working" / "show that"); partial marks name a concrete, checkable step; follow-through (FT) is used where an earlier error should not be punished twice.
4. **Codes and wording:** only this board's codes, laid out like the exemplars (the slot's `board` is in `slots/qNN.slot.json`; full rules in the *Board rules* section of `scripts/predicted-papers/briefs/writer.md`). 0580: B1, B2, M1, M2, A1, SC1, plus oe, FT, isw, soi, dep, usually one row per part. 9709: one row per mark step with M1, A1, B1, DM1, DB1, FT, AG, oe, cao, isw, awrt. IB: one row per mark step with M1, A1, R1, AG, bracketed implied marks such as (M1), FT, and N marks on short answers.
5. **Question quality:** clear and unambiguous; the diagram agrees with the text; for a non-calculator paper (0580 Paper 2, IB Paper 1), nothing needs a calculator; difficulty fits its position and marks.
6. **Worked solution:** follows the scheme's method, step by step, and reaches the scheme's answer.
7. **Syllabus:** everything asked is in the board's current syllabus for this paper (0580 2025–2027 Extended; 9709 2026–2027 Pure 1 or Pure 3; IB AA guide first assessment 2021, SL-only content on SL papers).

Write `audit/qNN.json`, copying `slotId` exactly from `audit/qNN.request.json` (it ties your audit to the slot as you read it):

```json
{ "verdict": "pass", "notes": [], "slotId": "<from audit/qNN.request.json>" }
```

or

```json
{ "verdict": "fix", "slotId": "<from audit/qNN.request.json>", "notes": ["(b) guidance gives M1 M1 B1 but no mark for the final equation; real 0580 schemes award the last mark for the answer: change to M1 for gradient 12, M1 for substituting (3, 6), A1 for y = 12x − 30."] }
```

`fix` notes must say exactly what to change. Do not edit `slots/` files yourself. Reply with one line per question: `qNN: pass` or `qNN: fix — <short reason>`.
