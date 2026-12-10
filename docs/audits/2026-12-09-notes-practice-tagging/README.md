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
| `igcse-physics-0625.json` | 1,242 | current section codes for 2020–2022 rows (905 from the old-label map, 300 per question), and the practical label for 37 practical rows |
| `bank-labels.json` | 69 | current bank subtopic labels (and their current-guide topics): Physics 12, Economics 26, Computer Science 31 |

## Coverage (lesson links, own links plus "also practise" links)

| Bank | Questions | Unreached before | Unreached after | Free unreached before | Free unreached after |
|---|---:|---:|---:|---:|---:|
| ib-sl | 596 | 200 | 26 | 60 | 8 |
| ib-hl | 893 | 355 | 114 | 107 | 33 |
| igcse-physics-0625 | 5,789 | 1,348 | 108 | 1,010 | 73 |
| ib-physics-sl | 1,413 | 153 | 148 | 91 | 90 |
| ib-physics-hl | 2,028 | 139 | 132 | 77 | 72 |
| ib-economics-sl | 104 | 12 | 0 | 12 | 0 |
| ib-economics-hl | 128 | 14 | 0 | 14 | 0 |
| ib-computer-science-sl | 391 | 144 | 130 | 23 | 20 |
| ib-computer-science-hl | 506 | 140 | 123 | 24 | 21 |
| **Total** | | **2,505** | **781** | **1,418** | **317** |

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
- **0625:** the micrometer screw gauge, thermometer design and fixed points, and logic gates/digital electronics (all
  dropped in 2023). Also four Core-paper a.c. generator questions, tagged but reached by no link because that lesson is
  Extended-only.

## Method

1. **Scope.** Unreached rows were measured with the course-notes link logic, counting "also practise" links.
2. **0625 old-label map.** 26 old labels map 1:1 to a current leaf section (`label-map-0625.json`). These cover 1,190
   rows. The other 156 rows were classified per question. After the owner's review, the map's 261 structured rows and
   its micrometer rows were re-read per question by marks (see "Review response" below); the map now stands for 905
   rows, mostly one-mark multiple-choice questions.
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

## Review response, 2026-12-10

The owner's review of PR #653 asked for three changes.

- **0625 old-label map.** It put 19 micrometer questions in 1.1, but the micrometer is not in the current syllabus. It
  also judged multipart questions by their stem: `0625-2019-s-41-q3` was filed under Density, yet all ten marks are for
  pressure, work and energy loss. Every structured (Paper 3/4) label-map row and every micrometer row, 278 in all, was
  re-read part by part from the question and mark-scheme crops (`marks-review-brief.md`). The primary is the section
  earning the most marks, and every section earning at least 2 marks is kept. Results (`marks-review-0625.json`):
  - 192 rows changed codes and 18 became off: 17 micrometer-only questions and one mostly logic-gates question. One
    Paper 2 micrometre question was also made off by hand. The mixed question `0625-2022-w-42-q2` (5 marks for rule,
    cylinder and timing, 1 for the micrometer) stays in 1.1.
  - `0625-2019-s-41-q3` is now 1.8 Pressure, with particle model and work as secondaries. `0625-2020-w-23-q1` (zero
    error) is off.
  - 8 rows now sit under a different main topic, because most of their marks are for that topic's section.
  - Controls and review: 17/18 control totals read correctly. The one miss was rejected and its batch re-run, which
    then read correctly. Blind pass B on 70 rows matched pass A on verdict 70/70 and on primary 61/70 (68/70 counting
    exact ties). Opus adjudicated 10 rows (`marks-review-adjudication-brief.md`), and 3 were decided by hand.
  - 0625 unreached rose from 89 to 108 (free 60 → 73); every new unreached row is one of these off rows.
- **Label topics.** A label's added topic was the bank's majority topic for that label, and that can be an
  earlier-syllabus topic. Five IB CS rows on A2.2 had gained "Option C: Web science (earlier syllabus)", and some
  Economics rows had gained the wrong unit (PED under Global economy). The topics now come from the current guide: the
  CS 2027 taxonomy, the Physics taxonomy, and the Economics guide unit.
- **Integration with #659.** That PR's cheat-sheet panels and these counts both change the AA HTML snapshot, so the
  combined hashes are refreshed when the two meet, not on either branch alone.

## Files

- `decisions.json`: every per-question decision, with verdict, codes, what was written, who decided it, and why.
- `label-map-0625.json`: the old-label → current-section map.
- `blind-review.json`: blind agreement per set and the label-map sample.
- `controls.json`: planted control results.
- `by-design.json`: rows that stay unreachable on purpose.
- `coverage.json`: before/after counts per bank.
- `classifier-brief.md`, `adjudication-brief.md`: the instructions the agents worked from.
- `marks-review-0625.json`, `marks-review-brief.md`, `marks-review-adjudication-brief.md`: the 2026-12-10 0625 marks review.
