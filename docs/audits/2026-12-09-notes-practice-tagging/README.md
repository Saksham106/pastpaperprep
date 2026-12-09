# Notes practice tagging, 2026-12-09

Course-notes lessons link to bank questions by current-syllabus tags. Older-syllabus and free-year questions that no
lesson link reached are now tagged with the current-syllabus point they test, so the existing links find them. No link
code changed. Questions that test content the current syllabus dropped stay untagged and are listed here.

Banks: IB Maths AA (`ib-sl`, `ib-hl`), IGCSE Physics 0625, IB Physics, IB Economics, IB Computer Science.
IB Chemistry, IB Biology, IB Maths AI and IGCSE 0580 were left alone.

## Where the tags live

`src/data/current-syllabus-tags/` holds one reviewed file per data shape. Bank JSON and seals are untouched.
`src/lib/current-syllabus-tags.mjs` reads the files for the loader (`questions.ts`), the bank-index generator and the
0625 projection. `src/lib/current-syllabus-tags.test.ts` checks them.

| File | Rows | What it adds |
|---|---|---|
| `ib-math-aa.json` | 415 (SL 174, HL 241) | `officialItems` for pre-2021 Mathematics SL/HL rows; SL rows get SL items only |
| `igcse-physics-0625.json` | 1,261 | current section codes for 2020–2022 rows (1,184 from the old-label map, 40 per question), and the practical label for 37 practical rows |
| `bank-labels.json` | 69 | current bank subtopic labels (and their bank topics): Physics 12, Economics 26, Computer Science 31 |

## Coverage (lesson links, own links plus "also practise" links)

| Bank | Questions | Unreached before | Unreached after | Free unreached before | Free unreached after |
|---|---:|---:|---:|---:|---:|
| ib-sl | 596 | 200 | 26 | 60 | 8 |
| ib-hl | 893 | 355 | 114 | 107 | 33 |
| igcse-physics-0625 | 5,789 | 1,348 | 89 | 1,010 | 60 |
| ib-physics-sl | 1,413 | 153 | 148 | 91 | 90 |
| ib-physics-hl | 2,028 | 139 | 132 | 77 | 72 |
| ib-economics-sl | 104 | 12 | 0 | 12 | 0 |
| ib-economics-hl | 128 | 14 | 0 | 14 | 0 |
| ib-computer-science-sl | 391 | 144 | 130 | 23 | 20 |
| ib-computer-science-hl | 506 | 140 | 123 | 24 | 21 |
| **Total** | | **2,505** | **762** | **1,418** | **304** |

Every tagged row is reached by a lesson link after regeneration, and every row still unreached is either judged
off-syllabus (`decisions.json`) or unreachable by design (`by-design.json`). The match is exact.

What stays unreached:
- **AA:** 111 HL-option questions on content AA dropped (sets/relations/groups, graph theory, number theory, hypothesis
  tests and confidence intervals, convergence tests), 1 SL off-syllabus pattern question, 25 SL-paper questions whose
  content is AHL-only (vectors, volumes of revolution), and 3 blocked current rows.
- **Physics:** standard-model particles and Feynman diagrams, cosmology and Hubble's law, capacitors and RC circuits,
  relativity, and optical/medical imaging options. Also 100 SL-paper questions on AHL content, by design.
- **Computer Science:** systems in organisations, system design, modelling and simulation, most of web science and the
  old OSI material, plus old pseudocode "collection" questions, by the owner's clean-map-only rule. Six SL questions are
  AHL-only.
- **0625:** thermometer design and fixed points, and logic gates/digital electronics (both dropped in 2023). Also four
  Core-paper a.c. generator questions, tagged but reached by no link because that lesson is Extended-only.

## Method

1. **Scope.** Unreached rows were measured with the course-notes link logic, counting "also practise" links.
2. **0625 old-label map.** 26 old labels map 1:1 to a current leaf section (`label-map-0625.json`). These cover 1,190
   rows. The other 156 rows were classified per question.
3. **Pass A.** Sonnet agents classified every remaining row against the current syllabus statements
   (`classifier-brief.md`), working from the question and markscheme crops. Marks in the text were replaced with "?",
   so each agent had to read the printed total from the image. Each AA and CS batch also had a planted control row.
4. **Blind pass B.** A separate agent, which never saw pass A, re-classified a sample:
   - per-question rows: AA 138, CS 71, Economics 26 (all), Physics 48, 0625 39
   - 100 random rows from the 0625 label map
5. **Adjudication.** Opus adjudicated 54 rows (`adjudication-brief.md`): every A/B disagreement, every low-confidence
   or unsure row, and the 6 label-map rows where the blind pass differed.
6. **Hand check.**
   - 60 rows read by hand: 12 per bank set, both tagged and off.
   - A sweep for repeated questions (same text in another timezone or SL/HL paper) with different verdicts.
   - The sweep produced 8 hand decisions (`decidedBy: "hand"`). Fixed-point questions were made off, consistent with
     the brief. The repeated CS questions (GUI, network roles, investment algorithm) were made consistent.

## Review results

- **Controls** (`controls.json`): 50/50 printed totals read correctly from the image. 35/50 matched the control's
  accepted label; the rest picked a defensible neighbouring point on multi-topic questions.
- **Blind agreement** (`blind-review.json`):

  | Set | Same verdict (tag or not) | Same primary |
  |---|---|---|
  | AA | 138/138 | 129/138 |
  | CS | 67/71 | 67/71 |
  | Economics | 26/26 | 22/26 |
  | Physics | 46/48 | 46/48 |
  | 0625 per question | 39/39 | 37/39 |
  | 0625 label map | — | 94/100 (all 6 misses were a neighbouring section in the same family; adjudicated) |

## Files

- `decisions.json`: every per-question decision, with verdict, codes, what was written, who decided it, and why.
- `label-map-0625.json`: the old-label → current-section map.
- `blind-review.json`: blind agreement per set and the label-map sample.
- `controls.json`: planted control results.
- `by-design.json`: rows that stay unreachable on purpose.
- `coverage.json`: before/after counts per bank.
- `classifier-brief.md`, `adjudication-brief.md`: the instructions the agents worked from.
