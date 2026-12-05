import type { Article } from "@/lib/articles";

/**
 * CBSE "most repeated questions 2027" guides and a pre-board guide (2026-12-04), from the December SEO health check:
 * "most repeated questions" and "important questions 2027" were the biggest CBSE query groups we had no page for.
 *
 * Every count comes from our production CBSE banks on 2026-12-04 (analysis notes: docs/audits/2026-12-04-seo-health/):
 * - Distinct questions: a question printed in several regional sets counts once. Counts cover every 2023–2026 paper
 *   in the bank (main exams in each region, compartment, and the 2026 Class 10 second exam), so they are far larger
 *   than one paper.
 * - A "repeat" is a question type found by a keyword rule in the question text, read and checked by hand. Every type
 *   listed below appeared in each of 2023, 2024, 2025 and 2026. Numbers and wording change, so the copy says "type"
 *   or "came up every year", never "the same question".
 * - Chapter shares are shares of all marks in the bank for that subject.
 *
 * Worked explanations: the CBSE banks have none, so nothing here mentions them.
 */

const CBSE_PAPERS = { href: "https://www.cbse.gov.in/cbsenew/question-paper.html", label: "CBSE: previous years' question papers" };
const A = "https://cbseacademic.nic.in";
const SQP_X = { href: `${A}/SQP_CLASSX_2026-27.html`, label: "CBSE Academic: Class X sample papers and marking schemes 2026-27" };
const SQP_XII = { href: `${A}/SQP_CLASSXII_2026-27.html`, label: "CBSE Academic: Class XII sample papers and marking schemes 2026-27" };
const CBSE_DATE_SHEET = { href: "https://www.cbse.gov.in/cbsenew/documents/Datesheet_ClassX%20_XII_2027_Main_06112026.pdf", label: "CBSE: Date Sheet for Class X and Class XII Board Examinations, 2027 (6 November 2026)" };

const bank = (slug: string, topic?: string) => topic ? `/banks/${slug}?topic=${encodeURIComponent(topic)}` : `/banks/${slug}`;

const CLASS_12_REPEATS: Article = {
  draft: false,
  slug: "cbse-class-12-most-repeated-questions-2027",
  title: "CBSE Class 12 Most Repeated Questions for 2027: Subject-Wise",
  seoTitle: "CBSE Class 12 Most Repeated Questions 2027",
  description: "The question types that came up in every CBSE Class 12 board year from 2023 to 2026, for Physics, Chemistry, Maths, Biology, Economics and Accountancy.",
  eyebrow: "CBSE Class 12",
  answer: "We sorted every Class 12 board question from 2023 to 2026 in our bank. Some question types came up every single year: the photoelectric effect and Bohr's model in Physics, IUPAC names and first-order half-life in Chemistry, linear programming in Maths, contraception and pedigree charts in Biology, the multiplier in Economics, and interest on drawings in Accountancy. Learn these first, then the chapters that carry the most marks.",
  answerLink: { href: "/cbse", label: "Practise Class 12 PYQs by chapter" },
  publishedAt: "2026-12-04",
  updatedAt: "2026-12-04",
  readingMinutes: 9,
  sections: [
    {
      heading: "How we counted",
      paragraphs: [
        "Our Class 12 banks hold every board paper from 2023 to 2026: each region's main paper plus the compartment papers, with each distinct question counted once. For each subject we searched the question text for the classic question types and kept only those that came up in all four years. The counts below are how many questions of that type are in the bank, across all those papers.",
        "Repeated means the same type of question, not a copy. The numbers, the context and the wording change, so learn the method, not the answer.",
      ],
      links: [CBSE_PAPERS],
    },
    {
      heading: "Physics: most repeated questions",
      paragraphs: [
        "Ray Optics and Optical Instruments carries the most marks (14% of all Physics marks in the bank), then Moving Charges and Magnetism and Current Electricity (about 11% each). Types that came up every year:",
      ],
      bullets: [
        "Photoelectric effect and Einstein's equation: 81 questions.",
        "Bohr model and the hydrogen spectrum: 58.",
        "Young's double-slit experiment and fringe width: 56.",
        "Compound microscope and astronomical telescope: 41.",
        "Ampere's law with a solenoid or toroid: 38.",
        "Converting a galvanometer into an ammeter or voltmeter: 35.",
        "de Broglie wavelength (31), binding energy and mass defect (29), refraction through a prism (24), Gauss's law (24) and LCR resonance (22).",
      ],
      links: [
        { href: bank("cbse-12-physics", "Dual Nature of Radiation and Matter"), label: "Dual Nature of Radiation and Matter" },
        { href: bank("cbse-12-physics", "Ray Optics and Optical Instruments"), label: "Ray Optics and Optical Instruments" },
      ],
    },
    {
      heading: "Chemistry: most repeated questions",
      paragraphs: [
        "Electrochemistry carries the most marks (12.5%), then Biomolecules (11%), and Aldehydes, Ketones and Carboxylic Acids, Coordination Compounds and Chemical Kinetics (about 10% each). Types that came up every year:",
      ],
      bullets: [
        "IUPAC names of coordination compounds: 66 questions.",
        "First-order reactions, half-life and rate constant: 63.",
        "Isomerism in coordination compounds: 61.",
        "SN1 and SN2 mechanisms: 59.",
        "Faraday's laws (46), the Nernst equation (37) and corrosion, fuel cells and batteries (43).",
        "Henry's law, Raoult's law and azeotropes: 44.",
        "Lanthanoid contraction: 39.",
        "Name tests and reactions: Fehling's, Tollens' and iodoform (33); Gabriel, carbylamine and Hinsberg (30).",
      ],
      links: [
        { href: bank("cbse-12-chemistry", "Coordination Compounds"), label: "Coordination Compounds" },
        { href: bank("cbse-12-chemistry", "Chemical Kinetics"), label: "Chemical Kinetics" },
      ],
    },
    {
      heading: "Maths: most repeated questions",
      paragraphs: [
        "Integrals carries the most marks (11.6%), then Applications of Derivatives (10.5%) and Three-dimensional Geometry (9.9%). Types that came up every year:",
      ],
      bullets: [
        "Linear programming, solved graphically: 98 questions. It's close to guaranteed marks.",
        "Area under or between curves: 52.",
        "Continuity and differentiability at a point: 42.",
        "Linear differential equations with an integrating factor: 41.",
        "Inverse of a matrix and solving a system by the matrix method: 30.",
        "Direction cosines (27), conditional probability (24), rate of change (23) and the foot of a perpendicular or image of a point (20).",
        "Bayes' theorem came up every year too, though less often (5 questions).",
      ],
      links: [
        { href: bank("cbse-12-maths", "Linear Programming"), label: "Linear Programming" },
        { href: bank("cbse-12-maths", "Integrals"), label: "Integrals" },
      ],
    },
    {
      heading: "Biology: most repeated questions",
      paragraphs: [
        "Molecular Basis of Inheritance carries the most marks (12%), then Principles of Inheritance and Variation (11%), Biotechnology: Principles and Processes and Human Health and Diseases (10% each). Types that came up every year:",
      ],
      bullets: [
        "Contraceptives and assisted reproduction (IVF, ZIFT, IUI): 54 questions.",
        "Pedigree analysis and sex-linked traits: 45.",
        "Ecological pyramids and energy flow: 45.",
        "Bt cotton and transgenic organisms: 44.",
        "Double fertilisation and the embryo sac (42), and the menstrual cycle (42).",
        "Biodiversity conservation (37), biogas and sewage treatment (34) and gametogenesis (31).",
        "PCR (28), monohybrid and test crosses (21) and the lac operon (15).",
      ],
      links: [
        { href: bank("cbse-12-biology", "Reproductive Health"), label: "Reproductive Health" },
        { href: bank("cbse-12-biology", "Principles of Inheritance and Variation"), label: "Principles of Inheritance and Variation" },
      ],
    },
    {
      heading: "Economics: most repeated questions",
      paragraphs: [
        "National Income and Related Aggregates carries the most marks (15.7%), then Determination of Income and Employment (13.4%). Types that came up every year:",
      ],
      bullets: [
        "Central bank functions and the repo rate: 60 questions.",
        "Balance of trade against balance of payments: 45.",
        "Human capital: 45.",
        "Rural credit, agricultural marketing and self-help groups: 45.",
        "India compared with China and Pakistan: 42.",
        "Estimating national income from given data: 42.",
        "The investment multiplier (33), the 1991 reforms (30), ex-ante demand and supply (22), GDP and welfare (20) and the Green Revolution (18).",
      ],
      links: [
        { href: bank("cbse-12-economics", "National Income and Related Aggregates"), label: "National Income and Related Aggregates" },
        { href: bank("cbse-12-economics", "Determination of Income and Employment"), label: "Determination of Income and Employment" },
      ],
    },
    {
      heading: "Accountancy: most repeated questions",
      paragraphs: [
        "Accounting for Share Capital carries the most marks (13.5%), then Issue and Redemption of Debentures (11.5%) and the two partnership reconstitution chapters (about 11% each). Types that came up every year:",
      ],
      bullets: [
        "Computerised accounting and accounting software: 68 questions.",
        "Classifying items under Balance Sheet heads: 62.",
        "Interest on drawings: 58.",
        "Spreadsheet functions and cell references: 47.",
        "Share application, allotment and calls in arrears: 36.",
        "Guarantee of profit to a partner (34), goodwill valuation (34) and the revaluation account (32).",
        "Common-size and comparative statements came up 62 times, but only from 2024.",
      ],
      links: [
        { href: bank("cbse-12-accountancy", "Accounting for Share Capital"), label: "Accounting for Share Capital" },
        { href: bank("cbse-12-accountancy", "Reconstitution of a Partnership Firm – Admission of a Partner"), label: "Admission of a Partner" },
      ],
    },
    {
      heading: "How to use this list before the boards",
      paragraphs: [
        "Physics is your first paper on 16 February 2027, so start there. For each subject, do the repeated types first: open the chapter on PastPaperPrep (our site), filter to the years you haven't done, and answer them on paper. Mark yourself against CBSE's marking scheme on each question, and note which steps carry the marks. Questions from 2023 are free in every bank.",
        "Then move to the high-mark chapters, and finish with CBSE's 2026-27 sample paper, which shows this year's pattern.",
      ],
      links: [
        { href: "/articles/cbse-date-sheet-2027-class-10-12", label: "CBSE date sheet 2027 and a revision plan" },
        { href: "/articles/cbse-class-12-sample-paper-marking-scheme-2026-27", label: "Class 12 sample papers 2026-27" },
      ],
    },
  ],
  faqs: [
    { question: "Do CBSE questions repeat exactly?", answer: "Rarely word for word. The same types of question come back every year with new numbers or a new context, so learn the method." },
    { question: "Which Class 12 Physics questions are most repeated?", answer: "The photoelectric effect, Bohr's model and the hydrogen spectrum, Young's double slit, microscopes and telescopes, and galvanometer conversion came up in every year from 2023 to 2026." },
    { question: "Is linear programming always in the Class 12 Maths paper?", answer: "A graphical LPP question appeared in every year from 2023 to 2026, with 98 in our bank across all regional papers." },
    { question: "Are these questions free to practise?", answer: "Questions from the 2023 papers are free in every CBSE bank; the other years need a plan." },
  ],
  relatedBanks: [
    { href: "/banks/cbse-12-physics", label: "CBSE Class 12 Physics by chapter" },
    { href: "/banks/cbse-12-chemistry", label: "CBSE Class 12 Chemistry by chapter" },
    { href: "/banks/cbse-12-maths", label: "CBSE Class 12 Maths by chapter" },
    { href: "/banks/cbse-12-biology", label: "CBSE Class 12 Biology by chapter" },
  ],
  sources: [CBSE_PAPERS, SQP_XII, CBSE_DATE_SHEET],
};

const CLASS_10_REPEATS: Article = {
  draft: false,
  slug: "cbse-class-10-most-repeated-questions-2027",
  title: "CBSE Class 10 Most Repeated Questions for 2027: Maths and Science",
  seoTitle: "CBSE Class 10 Most Repeated Questions 2027",
  description: "The CBSE Class 10 Maths and Science question types that came up in every board year from 2023 to 2026, with the chapters that carry the most marks.",
  eyebrow: "CBSE Class 10",
  answer: "We sorted every Class 10 board question from 2023 to 2026 in our bank. In Maths, combined solids and frustums, quadratic roots, tangents from an external point, heights and distances and irrational-number proofs came up every year. In Science, the human eye and its defects, Ohm's law, Mendel's experiments, the heart and the rainbow did too. Every Maths chapter appeared in all four years.",
  answerLink: { href: "/cbse", label: "Practise Class 10 PYQs by chapter" },
  publishedAt: "2026-12-04",
  updatedAt: "2026-12-04",
  readingMinutes: 7,
  sections: [
    {
      heading: "How we counted",
      paragraphs: [
        "Our Class 10 banks hold every board paper from 2023 to 2026: each region's main paper, the compartment papers and the 2026 second exam, with each distinct question counted once. Maths includes both Standard and Basic. We searched the question text for the classic question types and kept those that came up in all four years. The counts are questions of that type in the bank, across all those papers.",
        "Repeated means the same type of question with new numbers or a new setting, not a copy.",
      ],
      links: [CBSE_PAPERS],
    },
    {
      heading: "Maths: most repeated questions",
      paragraphs: [
        "Triangles carries the most marks (9.3% of all Maths marks in the bank), then Statistics (8.9%), Coordinate Geometry (7.8%) and Heights and Distances (7.5%). Introduction to Trigonometry carries the least (4%). Types that came up every year:",
      ],
      bullets: [
        "Combined solids, cones and frustums: 142 questions.",
        "Roots of a quadratic, the discriminant and quadratic word problems: 124.",
        "Melting and recasting, and other volume conversions: 119.",
        "Pairs of linear equations: graphs, consistency and word problems: 115.",
        "Tangents from an external point are equal (the proof and its uses): 105.",
        "Heights and distances with angles of elevation and depression: 93.",
        "Proving a number is irrational (88), HCF and LCM word problems (81) and the section formula (64).",
        "The Basic Proportionality Theorem, often 'state and prove': 43.",
      ],
      links: [
        { href: bank("cbse-10-maths", "Surface Areas and Volumes"), label: "Surface Areas and Volumes" },
        { href: bank("cbse-10-maths", "Quadratic Equations"), label: "Quadratic Equations" },
        { href: bank("cbse-10-maths", "Circles"), label: "Circles" },
      ],
    },
    {
      heading: "Science: most repeated questions",
      paragraphs: [
        "Electricity carries the most marks (9.8%), then Light – Reflection and Refraction (9.6%) and Life Processes (9.5%). Types that came up every year:",
      ],
      bullets: [
        "Mendel's experiments and traits: 38 questions.",
        "Dispersion, the rainbow, scattering and twinkling stars: 37.",
        "Myopia, hypermetropia and other eye defects: 36.",
        "Ohm's law, V–I graphs and resistance: 34.",
        "Domestic circuits: fuses, earthing, short circuits and overloading: 33.",
        "The nephron, kidney and dialysis (30), and the human heart and double circulation (29).",
        "Tropisms and plant hormones (22), the reflex arc (16), contraception (13) and electromagnetic induction (10).",
      ],
      links: [
        { href: bank("cbse-10-science", "The Human Eye and the Colourful World"), label: "The Human Eye and the Colourful World" },
        { href: bank("cbse-10-science", "Electricity"), label: "Electricity" },
        { href: bank("cbse-10-science", "Heredity"), label: "Heredity" },
      ],
    },
    {
      heading: "Standard or Basic?",
      paragraphs: [
        "The repeated types are the same in both Maths papers. Basic asks the easier versions and fewer long proofs, so if you sit Basic, practise from Basic papers only: our Class 10 Maths bank has a Standard and Basic switch.",
      ],
      links: [{ href: "/articles/cbse-maths-standard-vs-basic", label: "CBSE Maths Standard vs Basic" }],
    },
    {
      heading: "How to use this list before the boards",
      paragraphs: [
        "Maths is on 17 February 2027 and Science on 22 February. For each subject, do the repeated types first: open the chapter on PastPaperPrep (our site), answer the questions on paper, and mark yourself against CBSE's marking scheme on each one. Questions from 2023 are free. Then cover the high-mark chapters, and finish with CBSE's 2026-27 sample paper under timed conditions.",
      ],
      links: [
        { href: "/articles/cbse-class-10-sample-paper-marking-scheme-2026-27", label: "Class 10 sample papers 2026-27" },
        { href: "/articles/cbse-class-10-maths-previous-year-questions-chapter-wise", label: "Class 10 Maths PYQs chapter-wise" },
      ],
    },
  ],
  faqs: [
    { question: "Which Class 10 Maths questions repeat most?", answer: "Combined solids and frustums, quadratic roots, volume conversions, linear-equation word problems and the tangent-length proof came up most, in every year from 2023 to 2026." },
    { question: "Which chapter has the most marks in Class 10 Maths?", answer: "Triangles, with 9.3% of all Maths marks in our 2023–2026 bank, then Statistics and Coordinate Geometry." },
    { question: "Do CBSE Class 10 Science questions repeat?", answer: "The same types do: eye defects, the rainbow and scattering, Ohm's law, Mendel's experiments and the human heart appeared every year, with new wording." },
  ],
  relatedBanks: [
    { href: "/banks/cbse-10-maths", label: "CBSE Class 10 Maths by chapter" },
    { href: "/banks/cbse-10-science", label: "CBSE Class 10 Science by chapter" },
  ],
  sources: [CBSE_PAPERS, SQP_X, CBSE_DATE_SHEET],
};

const PRE_BOARD: Article = {
  draft: false,
  slug: "cbse-pre-board-exam-2026-27-preparation",
  title: "CBSE Pre-Board Exams 2026-27: How to Prepare and Use Your Result",
  seoTitle: "CBSE Pre-Board Exam 2026-27: Prepare and Use Your Result",
  description: "How CBSE pre-board exams work, how to prepare in the weeks before, and how to turn your pre-board marks into a chapter-by-chapter plan for the 2027 boards.",
  eyebrow: "CBSE Class 10 and Class 12",
  answer: "Pre-boards are mock board exams your school sets, usually in December or January, on the full syllabus and the board pattern. Prepare with timed previous-year papers and CBSE's sample paper. Afterwards, the result matters less than where the marks went: sort every lost mark by chapter, fix the biggest chapters first, and retest them before the boards start on 16 February 2027.",
  answerLink: { href: "/cbse", label: "Practise CBSE PYQs by chapter" },
  publishedAt: "2026-12-04",
  updatedAt: "2026-12-04",
  readingMinutes: 6,
  sections: [
    {
      heading: "What a pre-board is",
      paragraphs: [
        "A pre-board is your school's rehearsal of the board exam. CBSE doesn't set it: your school writes or buys the paper, picks the dates and marks it. Most follow the board pattern (sections, marks and timing), often using CBSE's sample paper as a model. Dates and the number of rounds vary from school to school, so check your school's notice.",
        "Pre-board marks don't go on your CBSE marksheet, but some schools use them for internal decisions, so take them seriously.",
      ],
      links: [SQP_X, SQP_XII],
    },
    {
      heading: "The two weeks before",
      paragraphs: ["Use the last two weeks to rehearse, not to start new chapters:"],
      bullets: [
        "Do one full previous-year paper per subject under a three-hour timer, on paper, before the pre-board.",
        "Do CBSE's 2026-27 sample paper too: it shows this year's sections and internal choices.",
        "Spend the rest of the time on the question types that come up every year, not on new chapters.",
        "Write in the board format: steps, units, labelled diagrams. Pre-boards are often marked strictly.",
      ],
      links: [
        { href: "/articles/cbse-class-12-most-repeated-questions-2027", label: "Class 12 most repeated questions" },
        { href: "/articles/cbse-class-10-most-repeated-questions-2027", label: "Class 10 most repeated questions" },
      ],
    },
    {
      heading: "After the result: sort the lost marks by chapter",
      paragraphs: [
        "When you get the paper back, list every question where you lost marks with three things: the chapter, the marks lost, and why (didn't know it, method error, silly slip, ran out of time). Add up the marks lost per chapter.",
        "Most students find two or three chapters account for half their lost marks. Those are your next three weeks, not the chapters you already like.",
      ],
    },
    {
      heading: "Fix and retest",
      paragraphs: [
        "For each weak chapter, do 15 to 20 board questions from it, mark yourself against CBSE's marking scheme, and redo the ones you got wrong a few days later. On PastPaperPrep (our site), every CBSE bank filters by chapter and marks and prints a worksheet, and questions from 2023 are free.",
        "If time was the problem, not knowledge, practise sections against the clock instead: Section A in 20 minutes, case studies in 10 minutes each.",
      ],
      links: [
        { href: "/banks/cbse-10-maths", label: "Class 10 Maths by chapter" },
        { href: "/banks/cbse-12-physics", label: "Class 12 Physics by chapter" },
      ],
    },
    {
      heading: "From pre-boards to the board exam",
      paragraphs: [
        "The 2027 board exams start on 16 February for both classes. Leave the last week before each paper for full timed papers, and use the gaps in the date sheet for the chapter fixes above.",
      ],
      links: [{ href: "/articles/cbse-date-sheet-2027-class-10-12", label: "CBSE date sheet 2027 and the gaps between papers" }],
    },
  ],
  faqs: [
    { question: "Does CBSE conduct pre-board exams?", answer: "No. Schools hold their own pre-boards; CBSE sets only the board exams and publishes sample papers." },
    { question: "Do pre-board marks count in the CBSE result?", answer: "No, they don't appear on the CBSE marksheet, though your school may use them internally." },
    { question: "Is the pre-board harder than the board exam?", answer: "It often is, because schools set and mark them strictly. Use the marks to find weak chapters rather than to predict your board score." },
  ],
  relatedBanks: [
    { href: "/cbse", label: "CBSE previous year questions by chapter" },
    { href: "/banks/cbse-10-science", label: "CBSE Class 10 Science by chapter" },
    { href: "/banks/cbse-12-chemistry", label: "CBSE Class 12 Chemistry by chapter" },
  ],
  sources: [SQP_X, SQP_XII, CBSE_DATE_SHEET],
};

export const CBSE_REPEAT_GUIDES: readonly Article[] = [CLASS_12_REPEATS, CLASS_10_REPEATS, PRE_BOARD];
