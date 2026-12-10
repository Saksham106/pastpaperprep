# Brief: which CURRENT IGCSE Physics 0625 sections do these structured questions assess?

Older (2019–2022) IGCSE Physics questions are being tagged with the 2023+ syllabus sections they test, so a revision
lesson's "Practise" link finds them. A student who opens a lesson on, say, pressure must get questions whose marks are
for pressure, not questions that merely mention a density in the stem. Work from what earns the marks, part by part.

## Inputs
- Your batch file: a JSON array. Fields: `id` (opaque), `paper` (2 or 4 = Extended, 1 or 3 = Core), `tier`,
  `questionText` (PDF text, may be garbled), `questionImages` and `markschemeImages` (absolute paths; open every one
  with the Read tool).
- The reference file: the allowed current sections, each `**code** title` then its statements, tagged (core) or
  (supplement). Supplement statements are Extended-only. Only codes in that file are allowed.

## What to do for every question
1. Open the question images and the markscheme images. List each printed part (a), (b)(i)… with its printed marks
   and the section whose statements cover what that part's markscheme rewards. Ignore given data used only as an
   input (e.g. a density that is given and then used to find a pressure is pressure work, not density work).
2. Sum the marks per section. `primary` = the section with the most marks. `codes` = every section earning at least
   2 marks, primary first (no cap).
3. `verdict`:
   - `"tag"`: the primary's content is in the current syllabus.
   - `"off"`: the content earning the most marks is NOT in the current syllabus. In particular these were dropped and
     are NOT current: the micrometer screw gauge (reading it, zero error, its use), thermometer design (sensitivity,
     range, linearity, liquid-in-glass construction, thermocouples, fixed points), logic gates and digital
     electronics. Never force the nearest section. Still list any current sections earning ≥2 marks in `codes`.
   - `"unsure"`: you cannot tell (unreadable, missing crop). Say why.
4. `readMarks`: the question's total marks as printed in the image (sum of the bracketed part marks). Marks in the
   text were replaced with "[?]" on purpose. Some rows are spot-checks with known answers; batches that skip images
   or misread totals are rejected and rerun.
5. `confidence`: "high" | "medium" | "low".
6. `reason`: at most 25 words: the marks split by section (e.g. "pressure 6, work 2, efficiency 2").

## Output
Write ONE JSON file to the output path you were given: an array with one object per input row, same order, every row:
`{"id": "...", "parts": [{"part": "a(i)", "marks": 2, "code": "1.8"}], "verdict": "tag|off|unsure",
"primary": "code or null", "codes": ["..."], "confidence": "high|medium|low", "readMarks": 10, "reason": "..."}`
For parts on dropped content use `"code": "off"`. Validate it parses and has as many rows as the input
(`python3 -c "import json;print(len(json.load(open(PATH))))"`). Do not edit anything else. Reply with one line per
batch: name, rows, verdict counts.
