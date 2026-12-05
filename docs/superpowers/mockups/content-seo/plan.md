# content-seo plan (2026-12-04)

Branch: built on PR #597 (`seo/december-health-pass`), because both change the article registry and its count tests. This work merges after #597, or with it in the same release.

## 1. Four "vs" pages

Demand comes from Google autocomplete (checked 2026-12-04). Already live or in #597: SME, Revision Village, Exam-Mate, PMT, Pastopic, RevisionDojo vs SME/RV, RevisionDojo and SME price pages, and PapaCambridge/ZNotes alternatives.

| Page | Why | Facts from |
|---|---|---|
| **PastPaperPrep vs RevisionDojo** | "revision dojo cost / pro / vs …" all autocomplete; we have no direct page | ib-specialists.md §2 + #597's price page |
| **PastPaperPrep vs Clastify** | "clastify ib / ia grader"; IB, same audience | ib-specialists.md §3 |
| **RevisionDojo vs Clastify** | "revisiondojo vs clastify" and "clastify vs revisiondojo" both autocomplete | both sections |
| **Medly vs Save My Exams** | "medly vs save my exams" autocompletes; Medly is rising, and its CIE coverage is thin | ai-native-and-cbse.md §1, big-platforms.md §1 |

Skipped:
- IB Math Revision: no "vs" demand, and its free-until-May offer would get a plug.
- TutorChase and Seneca: no demand, low overlap.
- Papafy: the PapaCambridge alternatives page already covers it.

Every price and feature is cited and re-read live where the site allows it. RevisionDojo is read with plain curl only, and nothing is submitted.

## 2. IB coursework guides (IA / EE / TOK): four deep guides plus a hub

There is no AI grading in this work. The guides paraphrase the IB criteria and never copy the IB's wording.

1. **IB Math IA (exploration): topic ideas, structure and criteria A–E.** Covers "math ia topics / examples / rubric / word count".
2. **Extended Essay 2027: the new criteria, word count, and how to pick a research question.** Covers "ee rubric 2027", "ee word count" and "ee topics".
3. **TOK essay and exhibition, May/Nov 2027.** Covers how to answer a prescribed title, the 35 exhibition prompts as a reference, and the "tok essay titles 2027" queries. We don't print the titles (they are IB-copyright, released to schools), and the guide says to ask your coordinator.
4. **Science IA: Biology, Chemistry and Physics (new 2025 syllabus, shared criteria).** Covers "biology/chemistry/physics ia ideas / rubric".

Hub: an "IB coursework" section on `/ib` and in the Articles index, linking the four guides and the calculator. All four guides use the existing Article model (JSON-LD, FAQ, sitemap, llms.txt, title of 60 characters or fewer).

## 3. Free grade calculator at `/grade-calculator`

Mockup: `grade-calculator.html` in this folder.

- **IB Diploma points tab:** six subjects, each graded 1–7 with HL/SL, plus EE and TOK grades A–E and CAS. It shows total /45, bonus points from the EE × TOK matrix, and a pass/fail checklist. The checklist uses the IB's failing conditions, which I'll verify against the IB's current published rules before the build.
- **IGCSE grade from raw marks tab:** pick a subject (our 7 IGCSE threshold subjects), a series (8 per subject) and an option. Enter a mark per paper. It weights the papers with the syllabus weightings already in `assessment-guides.ts`, then gives the grade, the marks to the next grade, and the source PDF.
- **Embeddable:** `/embed/ib-points` and `/embed/igcse-grade` are noindex pages that can be framed. The main page has a "Add this calculator to your site" box. The snippet carries a plain dofollow text link, because that link, not the iframe, earns the backlink.
- Rules-only: no AI, no server calls. It runs on the client, so it costs nothing per use. A PostHog event `grade_calculator_used` is sent once per session.
- IB per-subject boundaries are not included. They are IB-copyright and not public, so the calculator takes grades, not marks.

## Gate

lint, typecheck, targeted then full vitest (slot-claimed), build. Then a PR, not merged.
