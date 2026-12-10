# Adjudication brief (IGCSE Physics 0625 structured questions)

Read /tmp/ncov/R-BRIEF.md first: same rules, same output fields. Two independent classifiers (A and B) scored these
questions part by part against the current 0625 syllabus (/tmp/ncov/ref/0625.md). For the rows in your file they
disagree, one is low-confidence, or the verdict is "off" for something other than a micrometer. Decide each row
yourself from the source: open every question image and every markscheme image, list each part with its marks and the
section whose statements cover what the markscheme rewards, then sum by section. Given data used only as an input does
not count. Don't side with a classifier by default; both can be wrong. On an exact tie, prefer the section a student
revising that lesson would most expect this question for, and list the tied section second.

Input: /tmp/ncov/radj/in.json (question fields plus `A` and `B`; B may be null). Output: /tmp/ncov/radj/out.json, a
JSON array in the same order:
`{"id": "...", "parts": [...], "verdict": "tag|off|unsure", "primary": "code or null", "codes": ["..."],
"confidence": "high|medium|low", "readMarks": 9, "agrees": "A|B|both|neither", "reason": "at most 25 words"}`
Validate it parses and has every row. Change nothing else; don't open browser windows. Reply with one line: rows,
verdict counts, and how often you agreed with A / B / neither.
