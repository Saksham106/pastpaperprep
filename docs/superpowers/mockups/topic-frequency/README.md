# Topic frequency: design (2026-12-04)

Goal: show how often a topic comes up in real papers, without a line under every filter row.

## The measure
- Per **paper number** (Paper 4 differs from Paper 2): the latest 12 papers of that number with a complete question list (`completeInventory`). For 0580, that means November 2024 to June 2026.
- "Comes up in X of the last 12". For subtopics the bank's subtopic tags are used, joined by question id; top-level topics appear in nearly every paper (0580 Paper 4: Algebra 12/12), so subtopics carry most of the signal.
- "Usually A–B marks" is the middle half of that topic's marks per paper it appears in. A single value shows as "N marks".
- It's hidden when fewer than 4 complete papers exist for that paper number. Today that hides IB Economics/BM Papers 1–2, IB Biology Paper 2, 9708 Papers 2/4, 0455 Paper 2 and all of CBSE.

## Options (mockups in this folder)
- **A, recommended:** one line under the result count when exactly one topic or subtopic is picked, per paper on the student's route or the ticked paper. No change to the filter list.
- **B:** an "A–Z | Most tested" switch that reorders the filter checkboxes into bands. No numbers.
- **C:** a "What comes up" button that opens a ranked list per paper; each row filters the bank.
- **Public pages:** a "How often it comes up" block on topic pages (plus a Quick facts sentence), and a topic × paper table on syllabus pages replacing the raw tag-count bars.

## Data delivery
Precompute one small JSON per bank at build time (paper → topic/subtopic → [papers, lo, hi]) and serve it as a static route. The bank fetches it only when a single topic is picked, so the bank page payload doesn't grow. Public pages render the same data on the server.
