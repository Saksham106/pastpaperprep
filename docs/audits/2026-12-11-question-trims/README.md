# On-screen trim audit, 2026-12-11

Checks for `src/data/question-trims/` (`scripts/generate-question-trims.mts`, PR #673): does any trim hide part of a question?

## Method

- **Every trim, automatically (12,043):**
  - Re-read the exact measured image. Each one matched its pinned hash; none were missing.
  - Measured where any ink sits in the hidden part.
  - Read every hidden strip that holds ink (4,135) with macOS Vision text recognition.
  - Classified the text as page furniture or not: "© UCLES …", "© Cambridge University Press & Assessment …", "Turn over", paper and print-job codes.
- **A random 1% by eye (140 pairs, seed 20261211):** the original image next to the trimmed one, checked by eye.

## Results

| Check | Result |
|---|---|
| Hidden part is blank only | 7,908 |
| Hidden part holds ink | 4,135, all within the bottom 6 mm of the crop (one at 6–10 mm) |
| Hidden text read as page furniture | 711, plus 15 more where OCR mangled "Turn over" |
| Hidden ink with no readable text | 3,407, all at most 9 px tall: footers the crop had already cut in half (48 checked by eye) |
| Real content hidden | **2, both CBSE Class 12 Maths**: an Assertion–Reason "Reason (R)" line, and a row of vector hats |
| 1% visual sample | 140 of 140 keep every question line, option, table and diagram |

## Fix

CBSE pages have no Cambridge/IB footer, so a lone last line there is question text. The generator now trims only blank space for CBSE banks (`dropFooter: false`). All 3 CBSE trims were footer-style cuts, so CBSE now has none. That leaves 12,040 trims across 13 banks (0610, 0620, 0625, 0654, 0455, the six IB science banks' free years, 9702, 9700).

## Re-running

Re-run this audit after a new trim run that adds a board or a paper layout the rule hasn't seen.
