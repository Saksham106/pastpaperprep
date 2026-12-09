# Adjudication brief

Two independent classifiers (A and B) tagged old past-paper questions onto current-syllabus points, following
/tmp/ncov/BRIEF.md (read it first: same rules, same verdicts). For the rows in your file they disagree, or one was
unsure or low-confidence. Decide each row yourself from the source.

Your input file: a JSON array; each row has the question fields (text, image paths, bank) plus `reference` (the
reference file to use), `A` and `B` (their outputs; B may be null when only A exists). Open the question image(s) and,
when marks matter, the markscheme image(s). Judge by where the marks go. Don't side with a classifier by default;
both can be wrong. Off-syllabus content stays "off": never force the nearest point.

Write a JSON array to your output path, one object per row in the same order:
`{"id": "...", "verdict": "tag|off|hl|unsure", "primary": "code or null", "secondary": [], "confidence": "high|medium|low",
"agrees": "A|B|both|neither", "reason": "at most 25 words"}`
Validate that it parses and has every row. Change nothing else. Reply with one line: rows, verdict counts.
