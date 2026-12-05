import type { Article } from "@/lib/articles";
import { BANK_CATALOG, getCatalogBanksForDisplay } from "@/lib/catalog";

/**
 * CBSE guides (2026-11-28), written for the CBSE board launch (six banks, 2023–2026 board papers).
 *
 * Topics come from research done the same day:
 * - Google autocomplete (gl=in): the biggest cluster is "cbse class 10/12 <subject> previous year questions chapter
 *   wise" (with "pdf", "with solutions", "2026"), then "maths standard vs basic", "case study / assertion reason
 *   questions", and "educart vs oswaal".
 * - "<site> alternative" queries had no completions, so there are no alternatives pages; one comparison guide covers
 *   where to find previous-year questions instead.
 *
 * Facts:
 * - CBSE's 2025-26 curriculum and sample papers (cbseacademic.nic.in).
 * - The 2026-27 curriculum, which ends the Maths Basic/Standard scheme after the 2026-27 Class 10 cohort.
 * - CBSE's 18 July 2026 press release on the first Class 10 second exam.
 * - Competitor pages fetched on 28 November 2026 without logging in.
 *
 * Question counts, chapter shares and question types come from our production CBSE bank data on 2026-11-28. The
 * counts are distinct questions: a question printed in several regional sets counts once.
 *
 * Worked explanations: the CBSE banks have none, so nothing here mentions them.
 */

const A = "https://cbseacademic.nic.in";
const CBSE_PAPERS = { href: "https://www.cbse.gov.in/cbsenew/question-paper.html", label: "CBSE: previous years' question papers" };
const SQP_X = { href: `${A}/SQP_CLASSX_2026-27.html`, label: "CBSE Academic: Class X sample papers and marking schemes 2026-27" };
const SQP_XII = { href: `${A}/SQP_CLASSXII_2026-27.html`, label: "CBSE Academic: Class XII sample papers and marking schemes 2026-27" };
const sqp27 = (cls: "X" | "XII", file: string, label: string) => ({ href: `${A}/web_material/SQP/Class${cls}_2026_27/${file}-SQP.pdf`, label: `CBSE: ${label} sample paper 2026-27 (PDF)` });
const SQP27_MATHS_STD = sqp27("X", "MathsStandard", "Class X Maths Standard");
const SQP27_MATHS_BASIC = sqp27("X", "MathsBasic", "Class X Maths Basic");
const SQP27_SCIENCE = sqp27("X", "Science", "Class X Science");
const SQP27_PHYSICS = sqp27("XII", "Physics", "Class XII Physics");
const SQP27_CHEMISTRY = sqp27("XII", "Chemistry", "Class XII Chemistry");
const SQP27_BIOLOGY = sqp27("XII", "Biology", "Class XII Biology");
const SQP27_MATHS_XII = sqp27("XII", "Maths", "Class XII Maths");
const SQP27_ECONOMICS = sqp27("XII", "Economics", "Class XII Economics");
const SQP27_ACCOUNTANCY = sqp27("XII", "Accountancy", "Class XII Accountancy");
const ECONOMICS_XII_SYLLABUS = { href: `${A}/web_material/CurriculumMain27/SecPart2/Economics_SecP2_2026-27.pdf`, label: "CBSE: Economics curriculum 2026-27, Classes XI–XII (PDF)" };
const ACCOUNTANCY_XII_SYLLABUS = { href: `${A}/web_material/CurriculumMain27/SecPart2/Accountancy_SecP2_2026-27.pdf`, label: "CBSE: Accountancy curriculum 2026-27, Classes XI–XII (PDF)" };

/**
 * Wave 2 (Class 12 Economics and Accountancy) is held until the owner switches it on. Guides about those banks stay drafts
 * until then (see articles.ts), and the shared guides only name them, and count their questions, once both are shown.
 */
const SHOWN_CBSE = new Set<string>(getCatalogBanksForDisplay().filter((bank) => bank.qualification === "CBSE").map((bank) => bank.slug));
const COMMERCE_LIVE = SHOWN_CBSE.has("cbse-12-economics") && SHOWN_CBSE.has("cbse-12-accountancy");
const WAVE_1 = ["cbse-10-maths", "cbse-10-science", "cbse-12-physics", "cbse-12-chemistry", "cbse-12-maths", "cbse-12-biology"];
const CBSE_QUESTIONS = BANK_CATALOG.filter((bank) => WAVE_1.includes(bank.slug) || (COMMERCE_LIVE && (bank.slug === "cbse-12-economics" || bank.slug === "cbse-12-accountancy")))
  .reduce((sum, bank) => sum + bank.questionCount, 0);
const CBSE_SUBJECTS = COMMERCE_LIVE
  ? "Class 10 Maths (Standard and Basic) and Science and for Class 12 Physics, Chemistry, Maths, Biology, Economics and Accountancy"
  : "Class 10 Maths (Standard and Basic) and Science and for Class 12 Physics, Chemistry, Maths and Biology";
const MATHS_X_SYLLABUS = { href: `${A}/web_material/CurriculumMain26/Sec/Maths_Sec_2025-26.pdf`, label: "CBSE: Class X Mathematics curriculum 2025-26 (PDF)" };
const MATHS_STD_SQP = { href: `${A}/web_material/SQP/ClassX_2025_26/MathsStandard-SQP.pdf`, label: "CBSE: Maths Standard sample paper 2025-26 (PDF)" };
const MATHS_BASIC_SQP = { href: `${A}/web_material/SQP/ClassX_2025_26/MathsBasic-SQP.pdf`, label: "CBSE: Maths Basic sample paper 2025-26 (PDF)" };
const SCIENCE_X_SYLLABUS = { href: `${A}/web_material/CurriculumMain26/Sec/Science_Sec_2025-26.pdf`, label: "CBSE: Class X Science curriculum 2025-26 (PDF)" };
const SCIENCE_X_SQP = { href: `${A}/web_material/SQP/ClassX_2025_26/Science-SQP.pdf`, label: "CBSE: Class X Science sample paper 2025-26 (PDF)" };
const PHYSICS_XII_SYLLABUS = { href: `${A}/web_material/CurriculumMain26/SrSec/Physics_SrSec_2025-26.pdf`, label: "CBSE: Class XII Physics curriculum 2025-26 (PDF)" };
const PHYSICS_XII_SQP = { href: `${A}/web_material/SQP/ClassXII_2025_26/Physics-SQP.pdf`, label: "CBSE: Class XII Physics sample paper 2025-26 (PDF)" };
const CHEMISTRY_XII_SYLLABUS = { href: `${A}/web_material/CurriculumMain26/SrSec/Chemistry_SrSec_2025-26.pdf`, label: "CBSE: Class XII Chemistry curriculum 2025-26 (PDF)" };
const BIOLOGY_XII_SYLLABUS = { href: `${A}/web_material/CurriculumMain26/SrSec/Biology_SrSec_2025-26.pdf`, label: "CBSE: Class XII Biology curriculum 2025-26 (PDF)" };
const MATHS_XII_SYLLABUS = { href: `${A}/web_material/CurriculumMain26/SrSec/Maths_SrSec_2025-26.pdf`, label: "CBSE: Class XII Mathematics curriculum 2025-26 (PDF)" };
const CURRICULUM_2027 = { href: `${A}/web_material/CurriculumMain27/SecPart1/Curriculum_SecP1_2026-27.pdf`, label: "CBSE: Secondary curriculum 2026-27, Part 1 (PDF)" };
const CURRICULUM_XII_2027 = { href: `${A}/web_material/CurriculumMain27/SecPart2/Curriculum_SecP2_2026-27.pdf`, label: "CBSE: Senior secondary curriculum 2026-27, Part 2 (PDF)" };
const SECOND_EXAM_RELEASE = { href: "https://www.cbse.gov.in/cbsenew/documents/Press_Release_18072026.pdf", label: "CBSE press release, 18 July 2026: Class X second exam results (PDF)" };

const EDUCART = { href: "https://www.educart.co/class-12", label: "Educart: Class 12 books" };
const OSWAAL_360 = { href: "https://www.oswaal360.com/pages/cbse-online-course-class-10-sample-paper-question-bank-for-latest-board-exams", label: "Oswaal 360: CBSE Class 10 online mock papers" };
const MYCBSEGUIDE = { href: "https://mycbseguide.com/", label: "myCBSEguide" };
const LEARNCBSE = { href: "https://www.learncbse.in/", label: "LearnCBSE" };
const CBSE_WALLAH = { href: "https://cbsewallah.com/class-10-maths-chapter-wise-pyqs/", label: "CBSE Wallah: Class 10 Maths chapter-wise PYQs" };
const EMBIBE_XII_MATHS = { href: "https://www.embibe.com/exams/cbse-class-12-maths-previous-year-papers/", label: "Embibe: CBSE Class 12 Maths previous year papers" };
const PPP_PRICING = { href: "https://pastpaperprep.com/pricing", label: "PastPaperPrep pricing" };

const bank = (slug: string, topic?: string) => topic ? `/banks/${slug}?topic=${encodeURIComponent(topic)}` : `/banks/${slug}`;

const CLASS_10_MATHS: Article = {
  draft: false,
  slug: "cbse-class-10-maths-previous-year-questions-chapter-wise",
  title: "CBSE Class 10 Maths Previous Year Questions Chapter-wise (2023–2026)",
  seoTitle: "CBSE Class 10 Maths PYQ Chapter-wise with Marking Scheme",
  description: "CBSE Class 10 Maths previous year question papers chapter-wise: the chapters with the most marks, Standard vs Basic, and PYQ practice with the marking scheme.",
  eyebrow: "CBSE Class 10 Mathematics",
  answer: "Across 3,826 distinct Class 10 Maths board questions from 2023 to 2026, Triangles carries the most marks (about 10.5%), followed by Statistics, Quadratic Equations, Heights and Distances and Coordinate Geometry. Practise chapter by chapter at your own level (Standard or Basic), then sit full 80-mark papers in three hours.",
  answerLink: { href: "/banks/cbse-10-maths", label: "Practise Class 10 Maths by chapter" },
  publishedAt: "2026-11-28",
  updatedAt: "2026-11-28",
  readingMinutes: 7,
  sections: [
    {
      heading: "What the paper looks like",
      paragraphs: [
        "Both Class 10 Maths papers, Standard (041) and Basic (241), are 80 marks in three hours, plus 20 marks of internal assessment at school. CBSE's sample papers use the same layout for both: 38 questions in five sections. Calculators aren't allowed. CBSE's 2026-27 sample paper states there is no change in the question paper design or assessment pattern, so 2023–2026 board papers are still the right practice.",
      ],
      bullets: [
        "Section A: 20 one-mark questions. 18 are MCQs and the last two are assertion-reason.",
        "Section B: 5 two-mark questions.",
        "Section C: 6 three-mark questions.",
        "Section D: 4 five-mark questions.",
        "Section E: 3 case studies worth 4 marks each, usually split 1 + 1 + 2.",
      ],
      links: [SQP27_MATHS_STD, SQP27_MATHS_BASIC],
    },
    {
      heading: "Which chapters come up most",
      paragraphs: [
        "We sorted every Class 10 Maths board question from 2023 to 2026 (main, compartment and the 2026 second exam) into CBSE's chapters. By share of total marks, these are the chapters that matter most:",
      ],
      bullets: [
        "Triangles: 10.5% of marks, and the most common five-mark chapter (117 long questions, split between similarity criteria and the Basic Proportionality Theorem).",
        "Statistics: 8.3%. Mean, median and mode of grouped data turn up as five-markers almost every year.",
        "Quadratic Equations: 8.1%. Word problems that set up a quadratic are a five-mark favourite.",
        "Heights and Distances and Coordinate Geometry: about 7.2% each. Heights and Distances is also the most common case-study chapter.",
        "At the bottom: Introduction to Trigonometry (4.2%) and Probability (5.0%). Probability has lots of one-mark questions but few long ones.",
      ],
    },
    {
      heading: "What changed between 2023 and 2026",
      paragraphs: [
        "The chapter mix has been fairly stable. Comparing 2025–26 papers with 2023–24, Triangles and Introduction to Trigonometry took a slightly bigger share of questions, while Heights and Distances, Real Numbers and Circles took a little less. The shifts are a point or two, not a reason to skip any chapter.",
        "The bigger change is the format of the year. In 2026, Class 10 had two board exams for the first time: the main exam in February–March and an optional second exam in May. CBSE says the better of the two performances counts. The second-exam papers are real board papers too, so they're worth practising; our bank includes 335 Maths questions from the 2026 second exam.",
      ],
      links: [SECOND_EXAM_RELEASE],
    },
    {
      heading: "Standard and Basic: practise your own paper",
      paragraphs: [
        "Standard and Basic share the syllabus and the same unit marks, but the questions differ. CBSE's sample papers put about 54% of Standard marks on remembering and understanding, against about 75% for Basic. Standard spends the rest on application and analysis.",
        "So a Basic student who practises only Standard papers will feel the questions are harder than the exam. A Standard student who practises only Basic will be under-prepared. In our bank, 2,026 questions come from Standard papers and 1,800 from Basic, so you can filter to your own level. If you're still deciding which to take, read our Standard vs Basic guide.",
      ],
      links: [
        { href: "/articles/cbse-maths-standard-vs-basic", label: "CBSE Maths Standard vs Basic" },
      ],
    },
    {
      heading: "A chapter-wise routine that works",
      paragraphs: [
        "Start with the chapter you lose most marks on, not chapter 1. For most students that's Triangles or Heights and Distances.",
        "For each chapter, do 10 one-mark questions quickly to check the basics. Then do every three- and five-mark question from the last four years, checking each against CBSE's marking scheme as you go. Note where the marks sit: in a five-mark Statistics question, the table is usually worth as much as the final answer.",
        "Finish a chapter with its case studies. They mix a short reading with a two-mark calculation, and they're where students who know the content still drop marks by not reading carefully.",
        "In the last six weeks, switch to full 80-mark papers from cbse.gov.in in three hours, alternating main-exam and compartment sets so you don't keep seeing questions you remember.",
      ],
      links: [
        { href: bank("cbse-10-maths", "Triangles"), label: "Triangles questions" },
        { href: bank("cbse-10-maths", "Heights and Distances"), label: "Heights and Distances questions" },
        { href: bank("cbse-10-maths", "Statistics"), label: "Statistics questions" },
      ],
    },
    {
      heading: "Where to practise",
      paragraphs: [
        "PastPaperPrep is our site. The Class 10 Maths bank holds 3,826 distinct board questions from 2023 to 2026, sorted by chapter, level, year, section and marks, each with CBSE's marking scheme. You can mark yourself and print any selection as a worksheet. All 969 questions from 2023 are free; other years are on a paid plan.",
        "CBSE itself publishes the year-wise question papers on cbse.gov.in, and the current sample papers with marking schemes on cbseacademic.nic.in. Both are free, but they're whole papers, not chapter-wise.",
      ],
      links: [CBSE_PAPERS, SQP_X],
    },
  ],
  faqs: [
    { question: "Which chapter has the most marks in CBSE Class 10 Maths?", answer: "In 2023–2026 board papers, Triangles carried the most marks (about 10.5%), then Statistics and Quadratic Equations. By CBSE's unit table, Algebra (20 of 80 marks) is the heaviest unit." },
    { question: "Are Standard and Basic previous year papers the same?", answer: "No. They follow the same syllabus and layout, but the questions differ, and Basic papers have more straightforward recall questions. Practise papers at your own level." },
    { question: "Are the 2026 second-exam papers worth practising?", answer: "Yes. They're full board papers set by CBSE in May 2026 on the same syllabus." },
    { question: "Can I use a calculator in CBSE Class 10 Maths?", answer: "No. CBSE's Class 10 Maths sample papers state that calculators are not allowed." },
  ],
  relatedBanks: [
    { href: "/banks/cbse-10-maths", label: "CBSE Class 10 Maths by chapter" },
    { href: "/articles/cbse-maths-standard-vs-basic", label: "CBSE Maths Standard vs Basic" },
    { href: "/articles/cbse-case-study-and-assertion-reason-questions", label: "CBSE case-study and assertion-reason questions" },
  ],
  sources: [MATHS_X_SYLLABUS, MATHS_STD_SQP, MATHS_BASIC_SQP, CBSE_PAPERS, SECOND_EXAM_RELEASE],
};

const CLASS_10_SCIENCE: Article = {
  draft: false,
  slug: "cbse-class-10-science-previous-year-questions-chapter-wise",
  title: "CBSE Class 10 Science Previous Year Questions Chapter-wise (2023–2026)",
  seoTitle: "CBSE Class 10 Science PYQ Chapter-wise with Marking Scheme",
  description: "CBSE Class 10 Science previous year question papers chapter-wise: the top chapters, the new subject-wise sections, and how to practise PYQs by chapter.",
  eyebrow: "CBSE Class 10 Science",
  answer: "Across 2,375 distinct Class 10 Science board questions from 2023 to 2026, Electricity, How do Organisms Reproduce?, Carbon and its Compounds, Light and Life Processes each carry about 9–10% of the marks. Since 2026 the paper is split into Biology, Chemistry and Physics sections, so practise each science by chapter, then sit full papers.",
  answerLink: { href: "/banks/cbse-10-science", label: "Practise Class 10 Science by chapter" },
  publishedAt: "2026-11-28",
  updatedAt: "2026-11-28",
  readingMinutes: 7,
  sections: [
    {
      heading: "The paper changed shape in 2026",
      paragraphs: [
        "Class 10 Science (086) is 80 marks in three hours, plus 20 marks of internal assessment. From 2023 to 2025, the board paper was arranged by question type: one-markers in Section A, two-markers in B, and so on up to 4-mark source-based questions in E.",
        "The 2025-26 sample paper and the 2026 board papers switched to sections by subject: 39 questions, with Section A Biology, Section B Chemistry and Section C Physics, each mixing short and long questions. The 2026-27 sample paper keeps this design. If you practise older papers, don't be thrown by the layout. The chapters and question types are the same; only the order changed.",
      ],
      links: [SQP27_SCIENCE],
    },
    {
      heading: "How the marks split",
      paragraphs: [
        "CBSE's curriculum gives 25 marks to Chemical Substances (the chemistry chapters), 25 to World of Living (biology), 12 to Natural Phenomena (light and the eye), 13 to Effects of Current (electricity and magnetism) and 5 to Natural Resources (Our Environment). So it's roughly a third each.",
        "Our 2023–2026 question data agrees, chapter by chapter:",
      ],
      bullets: [
        "Electricity: 10.0% of marks. Resistor networks and power calculations are the classic five-markers.",
        "How do Organisms Reproduce?: 9.8%, and one of the most common five-mark chapters.",
        "Carbon and its Compounds: 9.6%, with more five-mark questions (72) than any other chapter.",
        "Light – Reflection and Refraction: 9.2%. Mirror and lens formula questions with ray diagrams.",
        "Life Processes: 9.1%, and the chapter with the most questions overall (253).",
        "Lowest: Heredity (4.6%) and Our Environment (4.9%). They're short chapters, but both are assertion-reason favourites.",
      ],
      links: [SCIENCE_X_SYLLABUS],
    },
    {
      heading: "Practise by chapter, but in three tracks",
      paragraphs: [
        "Because each science now sits in its own section, it helps to keep three practice tracks going in parallel rather than working through chapters 1 to 13 in order.",
        "Chemistry: learn to balance and classify reactions first. Types of Chemical Reactions is the single most common subtopic in our data (164 questions). Then Acids, Bases and Salts, then Carbon. Carbon's long questions reward knowing the reactions of ethanol and ethanoic acid cold.",
        "Biology: Life Processes (nutrition, respiration, transport, excretion) and Reproduction carry most marks. Expect labelled diagrams: the human heart, the nephron, a flower in longitudinal section.",
        "Physics: Electricity and Light are numerical. Do every two- and three-mark calculation from the last four years, and draw every ray diagram properly; marks go to arrows and labels.",
      ],
      links: [
        { href: bank("cbse-10-science", "Electricity"), label: "Electricity questions" },
        { href: bank("cbse-10-science", "Carbon and its Compounds"), label: "Carbon and its Compounds questions" },
        { href: bank("cbse-10-science", "Life Processes"), label: "Life Processes questions" },
      ],
    },
    {
      heading: "Assertion-reason and source-based questions",
      paragraphs: [
        "Science has more assertion-reason questions than Class 10 Maths: 183 in our bank, most often from Our Environment, Life Processes and Magnetic Effects of Electric Current. They're one mark each, but easy to lose by misreading the options. Our case-study and assertion-reason guide has a method for them.",
        "Source-based (case) questions are worth 4 marks and appear most in Metals and Non-metals, Light and Electricity.",
      ],
      links: [
        { href: "/articles/cbse-case-study-and-assertion-reason-questions", label: "How to answer case-study and assertion-reason questions" },
      ],
    },
    {
      heading: "Where to practise",
      paragraphs: [
        "PastPaperPrep is our site. Its Class 10 Science bank has 2,375 distinct board questions from 2023 to 2026, including the 2026 second exam, sorted by chapter with Biology, Chemistry and Physics tabs and CBSE's marking scheme. The 510 questions from 2023 are free, and you can print any set as a worksheet.",
        "For whole papers, CBSE posts every year's question papers on cbse.gov.in, and the current sample paper with its marking scheme on cbseacademic.nic.in.",
      ],
      links: [CBSE_PAPERS, SQP_X],
    },
  ],
  faqs: [
    { question: "Which chapter is most important for CBSE Class 10 Science?", answer: "By marks in 2023–2026 board papers: Electricity, How do Organisms Reproduce?, Carbon and its Compounds, Light and Life Processes, each about 9–10%." },
    { question: "How is the CBSE Class 10 Science paper divided now?", answer: "Since the 2025-26 sample paper and the 2026 exams: Section A Biology, Section B Chemistry, Section C Physics, 39 questions, 80 marks, three hours." },
    { question: "Are older Science papers still useful if the layout changed?", answer: "Yes. The chapters, question types and marks per question are the same; only the section order is different." },
  ],
  relatedBanks: [
    { href: "/banks/cbse-10-science", label: "CBSE Class 10 Science by chapter" },
    { href: "/articles/cbse-class-10-maths-previous-year-questions-chapter-wise", label: "CBSE Class 10 Maths chapter-wise" },
  ],
  sources: [SCIENCE_X_SYLLABUS, SCIENCE_X_SQP, CBSE_PAPERS],
};

const CLASS_12_PHYSICS: Article = {
  draft: false,
  slug: "cbse-class-12-physics-previous-year-questions-chapter-wise",
  title: "CBSE Class 12 Physics Previous Year Questions Chapter-wise (2023–2026)",
  seoTitle: "CBSE Class 12 Physics PYQ Chapter-wise with Marking Scheme",
  description: "CBSE Class 12 Physics previous year question papers chapter-wise: the top chapters, where five-markers come from, and a PYQ plan with the marking scheme.",
  eyebrow: "CBSE Class 12 Physics",
  answer: "In 2023–2026 CBSE Class 12 Physics papers, Ray Optics is the biggest chapter by far (about 15% of marks and most of the five-mark questions), followed by Moving Charges and Magnetism and Current Electricity (about 11% each). Learn the derivations and ray diagrams in those first, then work through the rest by unit.",
  answerLink: { href: "/banks/cbse-12-physics", label: "Practise Class 12 Physics by chapter" },
  publishedAt: "2026-11-28",
  updatedAt: "2026-11-28",
  readingMinutes: 7,
  sections: [
    {
      heading: "The paper",
      paragraphs: [
        "Class 12 Physics (042) is a 70-mark theory paper in three hours, plus 30 marks of practicals. CBSE's 2026-27 sample paper states there is no change in the question paper design or assessment pattern, so 2023–2026 board papers are still the right practice. The sample paper has 33 questions:",
      ],
      bullets: [
        "Section A: 16 one-mark questions (12 MCQs and 4 assertion-reason).",
        "Section B: 5 two-mark questions.",
        "Section C: 7 three-mark questions.",
        "Section D: 2 case studies of 4 marks.",
        "Section E: 3 five-mark questions, each with an internal choice.",
      ],
      links: [SQP27_PHYSICS],
    },
    {
      heading: "Where the marks are",
      paragraphs: [
        "CBSE's unit table gives Electromagnetic Waves and Optics 18 marks, Magnetic Effects and EMI/AC 17, Electrostatics and Current Electricity 16, Dual Nature and Atoms/Nuclei 12, and Electronic Devices 7. Inside those units, the 1,624 distinct questions in our 2023–2026 bank show which chapters do the work:",
      ],
      bullets: [
        "Ray Optics and Optical Instruments: 15.1% of marks, and 58 of the five-mark questions, more than twice any other chapter. Lens maker's formula, refraction through a prism, and telescopes and microscopes with ray diagrams.",
        "Moving Charges and Magnetism and Current Electricity: 11.1% each. Force on a moving charge, the moving-coil galvanometer, Kirchhoff's laws and the Wheatstone bridge.",
        "Semiconductor Electronics: 8.1%. Mostly short questions on p-n junctions and energy bands, plus a good share of assertion-reason.",
        "Wave Optics, Alternating Current and Electrostatic Potential: about 7–8% each.",
        "Magnetism and Matter is the smallest at 1.3%.",
      ],
      links: [PHYSICS_XII_SYLLABUS],
    },
    {
      heading: "Subtopics that keep coming back",
      paragraphs: [
        "A few ideas account for a surprising number of questions. In our bank, the photoelectric effect alone has 107 questions, then refraction at spherical surfaces and lenses (84), the Bohr model and hydrogen spectrum (77), p-n junction characteristics (75) and Young's double slit experiment (71). If you're short on time, make sure you can do every question type on these five.",
      ],
      links: [
        { href: bank("cbse-12-physics", "Dual Nature of Radiation and Matter"), label: "Dual Nature questions (photoelectric effect)" },
        { href: bank("cbse-12-physics", "Ray Optics and Optical Instruments"), label: "Ray Optics questions" },
      ],
    },
    {
      heading: "How to practise Physics PYQs",
      paragraphs: [
        "Split your practice by what the marks reward. Derivations (the electric field of a dipole, the lens maker's formula, the AC circuit with LCR) are learned once and reproduced, so write each out from memory and check it against the marking scheme line by line.",
        "Numericals need repetition. Do every two- and three-mark numerical from the last four years in Current Electricity, Electrostatic Potential and Ray Optics, always writing the formula, the substitution with units and the answer; the scheme gives marks for each step.",
        "Diagrams carry marks of their own. In Ray Optics and Semiconductors, draw them properly, with arrows, labels and the principal axis.",
        "A few official Physics MCQ keys don't match the physics. Where that happens, our bank shows CBSE's official answer with a note explaining the correct one, and leaves the question out of self-marking.",
      ],
      links: [
        { href: bank("cbse-12-physics", "Current Electricity"), label: "Current Electricity questions" },
        { href: bank("cbse-12-physics", "Moving Charges and Magnetism"), label: "Moving Charges and Magnetism questions" },
      ],
    },
    {
      heading: "Where to practise",
      paragraphs: [
        "PastPaperPrep is our site. The Class 12 Physics bank sorts 1,624 distinct board questions from the 2023–2026 main and compartment papers by chapter, section and marks, each with CBSE's marking scheme, and prints any selection as a worksheet. All 504 questions from 2023 are free.",
        "CBSE publishes the papers year by year on cbse.gov.in and the current sample paper and marking scheme on cbseacademic.nic.in, free.",
      ],
      links: [CBSE_PAPERS, SQP_XII],
    },
  ],
  faqs: [
    { question: "Which chapter is most important in CBSE Class 12 Physics?", answer: "Ray Optics and Optical Instruments: about 15% of marks in 2023–2026 board papers and most of the five-mark questions." },
    { question: "How many marks is the Class 12 Physics theory paper?", answer: "70 marks in three hours. Practicals are another 30." },
    { question: "Which Physics topics repeat most in previous year questions?", answer: "In our 2023–2026 data: the photoelectric effect, lenses and spherical surfaces, the Bohr model, p-n junctions and Young's double slit experiment." },
  ],
  relatedBanks: [
    { href: "/banks/cbse-12-physics", label: "CBSE Class 12 Physics by chapter" },
    { href: "/articles/cbse-class-12-chemistry-previous-year-questions-chapter-wise", label: "CBSE Class 12 Chemistry chapter-wise" },
    { href: "/articles/cbse-class-12-maths-previous-year-questions-chapter-wise", label: "CBSE Class 12 Maths chapter-wise" },
  ],
  sources: [PHYSICS_XII_SYLLABUS, PHYSICS_XII_SQP, CBSE_PAPERS],
};

const CLASS_12_CHEMISTRY: Article = {
  draft: false,
  slug: "cbse-class-12-chemistry-previous-year-questions-chapter-wise",
  title: "CBSE Class 12 Chemistry Previous Year Questions Chapter-wise (2023–2026)",
  seoTitle: "CBSE Class 12 Chemistry PYQ Chapter-wise with Marking Scheme",
  description: "CBSE Class 12 Chemistry previous year question papers chapter-wise: the top chapters, where five-markers come from, and how to practise PYQs.",
  eyebrow: "CBSE Class 12 Chemistry",
  answer: "In 2023–2026 CBSE Class 12 Chemistry papers, Electrochemistry (about 13% of marks), Aldehydes, Ketones and Carboxylic Acids (12%) and the d- and f-Block Elements (11%) carry the most, and between them supply most of the five-mark questions. Practise those three first, then the organic conversions chapter by chapter.",
  answerLink: { href: "/banks/cbse-12-chemistry", label: "Practise Class 12 Chemistry by chapter" },
  publishedAt: "2026-11-28",
  updatedAt: "2026-11-28",
  readingMinutes: 7,
  sections: [
    {
      heading: "The paper",
      paragraphs: [
        "Class 12 Chemistry (043) is 70 marks of theory in three hours plus 30 of practicals. The 2026-27 sample paper keeps the same 33-question layout as Physics: 16 one-markers (with assertion-reason), 5 two-markers, 7 three-markers, 2 case studies of 4 marks and 3 five-markers, with about a third of questions offering an internal choice.",
        "CBSE's unit marks are spread fairly evenly: Electrochemistry 9, Aldehydes, Ketones and Carboxylic Acids 8, and 6–7 marks for each of the other eight chapters.",
      ],
      links: [CHEMISTRY_XII_SYLLABUS, SQP27_CHEMISTRY],
    },
    {
      heading: "What the papers actually test",
      paragraphs: [
        "The unit table says the chapters are close in weight, but the long questions aren't spread evenly. Across 1,844 distinct questions in our 2023–2026 bank:",
      ],
      bullets: [
        "Electrochemistry: 13.3% of marks. Nernst equation, cell potential and conductance calculations.",
        "Aldehydes, Ketones and Carboxylic Acids: 12.3%, and the top five-mark chapter (50 long questions). Named reactions and conversions.",
        "d- and f-Block Elements: 11.4%, with 45 five-markers. Trends across the transition series and the chemistry of KMnO₄ and K₂Cr₂O₇.",
        "Biomolecules and Coordination Compounds: 10% each. Biomolecules also leads the 4-mark case studies.",
        "Haloalkanes and Haloarenes is the smallest at 7.8%, but it feeds the organic conversion questions in other chapters.",
      ],
    },
    {
      heading: "Assertion-reason is a Chemistry speciality",
      paragraphs: [
        "Chemistry has more assertion-reason questions than any other CBSE subject in our bank: 243, most from Amines (40), the d- and f-Block (39) and Alcohols, Phenols and Ethers (31). They're one mark each, but there are four in every paper, so it's worth a method.",
        "The trick is to judge the two statements separately first, then ask whether the reason explains the assertion. In organic chemistry the reason is often true but not the cause, for example a statement about basicity that's correct but explains a different property.",
      ],
      links: [
        { href: "/articles/cbse-case-study-and-assertion-reason-questions", label: "Case-study and assertion-reason questions" },
      ],
    },
    {
      heading: "A chapter-wise plan",
      paragraphs: [
        "Physical chemistry (Solutions, Electrochemistry, Chemical Kinetics) is the most predictable. The questions are calculations on a handful of equations: colligative properties, Nernst and conductance, and integrated rate laws. Do every numerical from the last four years and you'll have seen nearly every pattern.",
        "Organic chemistry rewards a conversion sheet. Build one page per chapter of reagents and products, then practise the 'how will you convert…' and 'identify A, B and C' questions until the chains are automatic. Chemical reactions of alcohols and phenols (130 questions) and of aldehydes and ketones (140) are the two most common subtopics in our data.",
        "Inorganic (d- and f-Block, Coordination Compounds) is mostly explanation: why a trend happens, crystal field splitting, IUPAC names and isomers. Write answers in full sentences and check the scheme's keywords.",
      ],
      links: [
        { href: bank("cbse-12-chemistry", "Electrochemistry"), label: "Electrochemistry questions" },
        { href: bank("cbse-12-chemistry", "Aldehydes, Ketones and Carboxylic Acids"), label: "Aldehydes, Ketones and Carboxylic Acids questions" },
        { href: bank("cbse-12-chemistry", "d- and f-Block Elements"), label: "d- and f-Block questions" },
      ],
    },
    {
      heading: "Where to practise",
      paragraphs: [
        "PastPaperPrep is our site. The Class 12 Chemistry bank sorts 1,844 distinct questions from the 2023–2026 main and compartment papers by chapter and marks, each with CBSE's marking scheme. You can filter to just the five-markers in one chapter, or print a worksheet. The 448 questions from 2023 are free.",
        "If you prefer books, Educart sells chapter-wise solved-paper books; its Class 12 Physics, Chemistry and Maths solved-papers set was ₹974 (MRP ₹1,147) when we checked on 28 November 2026.",
      ],
      links: [CBSE_PAPERS],
    },
  ],
  faqs: [
    { question: "Which chapter carries the most marks in CBSE Class 12 Chemistry?", answer: "Electrochemistry, at 9 of 70 marks in CBSE's unit table and about 13% of marks in 2023–2026 board papers." },
    { question: "Where do the five-mark Chemistry questions come from?", answer: "Mostly Aldehydes, Ketones and Carboxylic Acids, the d- and f-Block Elements and Electrochemistry in 2023–2026 papers." },
    { question: "How many assertion-reason questions are in Class 12 Chemistry?", answer: "The sample paper has four one-mark assertion-reason questions in Section A. Across 2023–2026 our bank has 243." },
  ],
  relatedBanks: [
    { href: "/banks/cbse-12-chemistry", label: "CBSE Class 12 Chemistry by chapter" },
    { href: "/articles/cbse-class-12-physics-previous-year-questions-chapter-wise", label: "CBSE Class 12 Physics chapter-wise" },
    { href: "/articles/cbse-class-12-biology-previous-year-questions-chapter-wise", label: "CBSE Class 12 Biology chapter-wise" },
  ],
  sources: [CHEMISTRY_XII_SYLLABUS, SQP_XII, CBSE_PAPERS, EDUCART],
};

const CLASS_12_MATHS: Article = {
  draft: false,
  slug: "cbse-class-12-maths-previous-year-questions-chapter-wise",
  title: "CBSE Class 12 Maths Previous Year Questions Chapter-wise (2023–2026)",
  seoTitle: "CBSE Class 12 Maths PYQ Chapter-wise with Marking Scheme",
  description: "CBSE Class 12 Maths previous year question papers chapter-wise: Calculus is 35 of 80 marks. The top chapters, the case studies and a PYQ plan.",
  eyebrow: "CBSE Class 12 Mathematics",
  answer: "Calculus is 35 of the 80 marks in CBSE Class 12 Maths, and the 2023–2026 board papers bear that out: Integrals (12.5% of marks), Continuity and Differentiability (10.5%) and Applications of Derivatives (9.7%) lead, with Three-dimensional Geometry (10.8%) supplying the most five-mark questions. Probability and Applications of Derivatives dominate the case studies.",
  answerLink: { href: "/banks/cbse-12-maths", label: "Practise Class 12 Maths by chapter" },
  publishedAt: "2026-11-28",
  updatedAt: "2026-11-28",
  readingMinutes: 7,
  sections: [
    {
      heading: "The paper",
      paragraphs: [
        "Class 12 Mathematics (041) is 80 marks in three hours, plus 20 marks of internal assessment. The 2026-27 sample paper, unchanged in design, has 38 questions: 18 MCQs and 2 assertion-reason in Section A (1 mark each), 5 two-markers in B, 6 three-markers in C, 4 five-markers in D and 3 case studies of 4 marks in E. There's no overall choice, but internal choices in some questions.",
        "CBSE's unit marks: Calculus 35, Vectors and 3D Geometry 14, Algebra (matrices and determinants) 10, Relations and Functions 8, Probability 8, Linear Programming 5.",
      ],
      links: [MATHS_XII_SYLLABUS, SQP27_MATHS_XII],
    },
    {
      heading: "Chapter by chapter",
      paragraphs: [
        "Across 2,088 distinct questions in our 2023–2026 bank, by share of marks:",
      ],
      bullets: [
        "Integrals: 12.5%. Definite integrals and their properties is the most common subtopic in the whole bank (113 questions).",
        "Three-dimensional Geometry: 10.8%, and the top five-mark chapter (61 long questions), mostly equations of lines and the shortest distance between skew lines.",
        "Continuity and Differentiability: 10.5%. Chain rule, implicit and inverse-trig differentiation.",
        "Applications of Derivatives: 9.7%, and a case-study regular (maxima and minima in a real setting).",
        "Probability: 9.0%, and the chapter with the most case studies (41), most of them on total probability and Bayes' theorem.",
        "Smallest: Matrices (4.6%) and Inverse Trigonometric Functions (4.3%), though both have grown a little in 2025–2026 papers.",
      ],
    },
    {
      heading: "Practising Class 12 Maths PYQs",
      paragraphs: [
        "Calculus is a third of everything, so start there and do it in the order the chapters build: differentiation, then applications of derivatives, then integrals, then area under curves and differential equations.",
        "For each chapter, do the one-markers fast, then every three- and five-mark question from four years of papers. Mark against CBSE's scheme, which gives step marks: in a five-mark 3D question, setting up the line equations correctly is often worth more than the final number.",
        "Linear Programming is the easiest five marks to bank. The questions barely vary (graph the constraints, find the corner points, evaluate the objective), and graphical method and feasible regions is the second most common subtopic in our data (110 questions).",
        "Save the case studies for the end of each chapter, and practise reading them slowly. They're four marks split into small parts, and the last part usually needs the earlier answers.",
      ],
      links: [
        { href: bank("cbse-12-maths", "Integrals"), label: "Integrals questions" },
        { href: bank("cbse-12-maths", "Three-dimensional Geometry"), label: "3D Geometry questions" },
        { href: bank("cbse-12-maths", "Linear Programming"), label: "Linear Programming questions" },
      ],
    },
    {
      heading: "Where to practise",
      paragraphs: [
        "PastPaperPrep is our site. The Class 12 Maths bank sorts 2,088 distinct questions from the 2023–2026 main and compartment papers by chapter, section and marks, each with CBSE's marking scheme. Self-mark as you go, or build a printable worksheet of, say, every five-mark Integrals question. The 477 questions from 2023 are free.",
        "Embibe has a CBSE Class 12 Maths previous year papers page, and CBSE posts the year-wise papers itself on cbse.gov.in.",
      ],
      links: [CBSE_PAPERS, EMBIBE_XII_MATHS],
    },
  ],
  faqs: [
    { question: "Which unit has the most marks in CBSE Class 12 Maths?", answer: "Calculus: 35 of 80 marks." },
    { question: "Which chapter gives the most five-mark questions?", answer: "Three-dimensional Geometry in 2023–2026 board papers, followed by Application of Integrals and Determinants." },
    { question: "Is this the same as Applied Mathematics?", answer: "No. This is Mathematics (041). Applied Mathematics (241) is a different paper and isn't covered here." },
  ],
  relatedBanks: [
    { href: "/banks/cbse-12-maths", label: "CBSE Class 12 Maths by chapter" },
    { href: "/articles/cbse-class-12-physics-previous-year-questions-chapter-wise", label: "CBSE Class 12 Physics chapter-wise" },
  ],
  sources: [MATHS_XII_SYLLABUS, SQP_XII, CBSE_PAPERS, EMBIBE_XII_MATHS],
};

const CLASS_12_BIOLOGY: Article = {
  draft: false,
  slug: "cbse-class-12-biology-previous-year-questions-chapter-wise",
  title: "CBSE Class 12 Biology Previous Year Questions Chapter-wise (2023–2026)",
  seoTitle: "CBSE Class 12 Biology PYQ Chapter-wise with Marking Scheme",
  description: "CBSE Class 12 Biology previous year question papers chapter-wise: Genetics is 20 of 70 marks. The top chapters, the repeat diagrams and a PYQ plan.",
  eyebrow: "CBSE Class 12 Biology",
  answer: "Genetics and Evolution is the biggest Class 12 Biology unit (20 of 70 marks), and 2023–2026 board papers lean on it: Molecular Basis of Inheritance (12.4% of marks) and Principles of Inheritance and Variation (11.0%) lead, then Biotechnology – Principles and Processes, Human Health and Diseases, Human Reproduction and Sexual Reproduction in Flowering Plants at about 10% each.",
  answerLink: { href: "/banks/cbse-12-biology", label: "Practise Class 12 Biology by chapter" },
  publishedAt: "2026-11-28",
  updatedAt: "2026-11-28",
  readingMinutes: 7,
  sections: [
    {
      heading: "The paper",
      paragraphs: [
        "Class 12 Biology (044) is 70 marks of theory in three hours, plus 30 of practicals. The 2026-27 sample paper, unchanged in design, follows the 33-question layout shared with Physics and Chemistry, and CBSE's unit marks are Reproduction 16, Genetics and Evolution 20, Biology and Human Welfare 12, Biotechnology 12 and Ecology 10.",
      ],
      links: [BIOLOGY_XII_SYLLABUS, SQP27_BIOLOGY],
    },
    {
      heading: "The chapters that carry the marks",
      paragraphs: [
        "Across 1,805 distinct questions in our 2023–2026 bank, six chapters take about two-thirds of the marks:",
      ],
      bullets: [
        "Molecular Basis of Inheritance: 12.4%. Transcription, the genetic code and translation (91 questions), plus the lac operon and DNA fingerprinting.",
        "Principles of Inheritance and Variation: 11.0%. Monohybrid and dihybrid crosses, and Mendelian and chromosomal disorders.",
        "Biotechnology – Principles and Processes: 10.3%. The tools of recombinant DNA technology are the single most common subtopic in the bank (110 questions).",
        "Human Health and Diseases: 9.9%, and the top case-study chapter (21 four-mark questions), usually immunity, vaccines or a pathogen.",
        "Human Reproduction and Sexual Reproduction in Flowering Plants: about 10% each, and between them most of the five-mark diagram questions.",
      ],
      links: [
        { href: bank("cbse-12-biology", "Molecular Basis of Inheritance"), label: "Molecular Basis of Inheritance questions" },
        { href: bank("cbse-12-biology", "Biotechnology - Principles and Processes"), label: "Biotechnology – Principles and Processes questions" },
      ],
    },
    {
      heading: "Diagrams are half the long answers",
      paragraphs: [
        "Biology's five-markers in our data come mostly from Human Reproduction (46) and Molecular Basis of Inheritance (46), and 100 of the 269 five-mark questions ask you to draw or label something. The human sperm comes up most often (40 questions), then the embryo sac, the lac operon and the ovary. Practise drawing each from memory and check it against the marking scheme. Labels are marked one by one, so a plain diagram with five correct labels beats a beautiful one with three.",
      ],
      links: [
        { href: bank("cbse-12-biology", "Human Reproduction"), label: "Human Reproduction questions" },
      ],
    },
    {
      heading: "Old-syllabus questions to skip",
      paragraphs: [
        "A handful of questions (14 in our bank) are on topics that aren't in the current curriculum's chapter list, such as Strategies for Enhancement in Food Production. We keep them, labelled '(earlier syllabus)' and listed after the current chapters, so you can leave them out.",
      ],
    },
    {
      heading: "Where to practise",
      paragraphs: [
        "PastPaperPrep is our site. Its Class 12 Biology bank sorts 1,805 distinct questions from the 2023–2026 main and compartment papers by chapter and marks, with CBSE's marking scheme for each, so you can drill one chapter's diagram questions or print a set as a worksheet. The 343 questions from 2023 are free.",
        "CBSE's own year-wise papers are on cbse.gov.in, and the current sample paper with its marking scheme is on cbseacademic.nic.in.",
      ],
      links: [CBSE_PAPERS, SQP_XII],
    },
  ],
  faqs: [
    { question: "Which unit has the most marks in CBSE Class 12 Biology?", answer: "Genetics and Evolution: 20 of 70 marks." },
    { question: "Which Biology chapters give the most five-mark questions?", answer: "Human Reproduction and Molecular Basis of Inheritance in 2023–2026 papers, then Sexual Reproduction in Flowering Plants, Principles of Inheritance and Biotechnology." },
    { question: "Are diagrams compulsory in Biology answers?", answer: "Not always, but many long questions ask for one and award marks for each correct label, so practise them." },
  ],
  relatedBanks: [
    { href: "/banks/cbse-12-biology", label: "CBSE Class 12 Biology by chapter" },
    { href: "/articles/cbse-class-12-chemistry-previous-year-questions-chapter-wise", label: "CBSE Class 12 Chemistry chapter-wise" },
  ],
  sources: [BIOLOGY_XII_SYLLABUS, SQP_XII, CBSE_PAPERS],
};

const STANDARD_VS_BASIC: Article = {
  draft: false,
  slug: "cbse-maths-standard-vs-basic",
  title: "CBSE Maths Standard vs Basic: Which Should You Take?",
  description: "What differs between CBSE Class 10 Maths Standard (041) and Basic (241), what each means for Class 11, and the 2026-27 end of the two-level scheme.",
  eyebrow: "CBSE Class 10 Mathematics",
  answer: "Standard (041) and Basic (241) share the same Class 10 syllabus, marks and paper layout, but Basic questions are easier: about 75% of Basic marks test recall and understanding, against about 54% for Standard. Take Standard if you might study maths in Class 11. From 2026-27, CBSE ends the two-level scheme; that year's Class 10 students are the last who can choose Basic.",
  answerLink: { href: "/banks/cbse-10-maths", label: "Practise Standard and Basic questions" },
  publishedAt: "2026-11-28",
  updatedAt: "2026-11-28",
  readingMinutes: 6,
  sections: [
    {
      heading: "What's the same",
      paragraphs: [
        "More than most students expect. Both levels follow one Class 10 Mathematics curriculum with the same unit marks: Number Systems 6, Algebra 20, Coordinate Geometry 6, Geometry 15, Trigonometry 12, Mensuration 10 and Statistics and Probability 11. Both are 80 marks in three hours, with 20 marks of internal assessment, and both use the same 38-question, five-section paper.",
      ],
      links: [MATHS_X_SYLLABUS],
    },
    {
      heading: "What's different",
      paragraphs: [
        "The questions. CBSE's 2025-26 sample papers spell out the split by thinking skill:",
      ],
      bullets: [
        "Standard: about 54% of marks on remembering and understanding, 24% on applying, 22% on analysing, evaluating and creating.",
        "Basic: about 75% on remembering and understanding, 15% on applying, 10% on analysing and beyond.",
      ],
      links: [MATHS_STD_SQP, MATHS_BASIC_SQP],
    },
    {
      heading: "How that shows up in real papers",
      paragraphs: [
        "In our bank of 2023–2026 board questions, Standard papers lean harder on Triangles, Coordinate Geometry and Circles, where the proofs and multi-step problems live. Basic papers spread more evenly, with Coordinate Geometry, Probability and Real Numbers among the most common chapters.",
        "Very few questions are shared word for word: only 5 of 3,826 appear in both a Standard and a Basic paper. So practise your own level. Standard papers will feel unfairly hard to a Basic student, and Basic papers will leave a Standard student over-confident.",
      ],
      links: [
        { href: "/banks/cbse-10-maths", label: "Class 10 Maths questions with Standard and Basic tabs" },
      ],
    },
    {
      heading: "Which should you choose?",
      paragraphs: [
        "If there's any chance you'll take Mathematics in Class 11, especially for science or commerce with maths, choose Standard: it's the paper that prepares you for that level. Schools set their own rules for who can take Mathematics in Class 11, so check yours before you decide.",
        "Choose Basic if you're sure you won't study maths after Class 10 and want a paper that rewards solid fundamentals. A good Basic score is better than a weak Standard one if maths isn't part of your plans.",
      ],
    },
    {
      heading: "The scheme is ending",
      paragraphs: [
        "CBSE's 2026-27 secondary curriculum says that from the 2026-27 session the two-level Basic and Standard scheme 'will be discontinued', and that students in Class 10 in 2026-27 continue under the existing scheme and may still opt for Basic. Younger students move to a common Mathematics paper with an optional Advanced level, starting from Class 9 in 2026-27.",
        "So if you're in Class 10 in 2026-27, the choice is still yours, and the 2023–2026 Standard and Basic papers are exactly the right practice.",
      ],
      links: [CURRICULUM_2027],
    },
  ],
  faqs: [
    { question: "Is the syllabus different for Maths Standard and Basic?", answer: "No. Both follow the same Class 10 Mathematics curriculum and unit marks. The papers differ in difficulty." },
    { question: "Is Maths Basic being removed?", answer: "Yes. CBSE's 2026-27 curriculum discontinues the two-level scheme from 2026-27; students in Class 10 in 2026-27 are the last who can opt for Basic." },
    { question: "Can I take Maths in Class 11 after Basic?", answer: "Schools set their own Class 11 admission rules, so check with yours before choosing. If you're unsure, Standard keeps the option open." },
    { question: "Should I practise Standard papers if I'm taking Basic?", answer: "Practise Basic papers first, since they match your exam. Standard questions are useful extra practice once your basics are solid." },
  ],
  relatedBanks: [
    { href: "/banks/cbse-10-maths", label: "CBSE Class 10 Maths by chapter" },
    { href: "/articles/cbse-class-10-maths-previous-year-questions-chapter-wise", label: "CBSE Class 10 Maths chapter-wise" },
  ],
  sources: [MATHS_X_SYLLABUS, MATHS_STD_SQP, MATHS_BASIC_SQP, CURRICULUM_2027],
};

const CASE_STUDY_ASSERTION: Article = {
  draft: false,
  slug: "cbse-case-study-and-assertion-reason-questions",
  title: "CBSE Competency-Based Questions: Case-Study and Assertion-Reason",
  seoTitle: "CBSE Competency-Based Questions 2027: Case Study & A-R",
  description: "CBSE competency-based questions in 2026-27: how case-study (4-mark) and assertion-reason (1-mark) questions work, which chapters they come from, and a method.",
  eyebrow: "CBSE Class 10 and Class 12",
  answer: "Assertion-reason questions are 1 mark each in Section A; judge both statements separately, then decide whether the reason explains the assertion. Case studies are 4 marks, usually split 1 + 1 + 2; read the passage once for the setting and again for the numbers. In 2023–2026 papers, case studies came most often from Heights and Distances (Class 10 Maths), Probability (Class 12 Maths) and Human Health and Diseases (Class 12 Biology). CBSE says about half of Class 10 board questions are now competency-focused.",
  answerLink: { href: "/cbse", label: "Practise CBSE questions by chapter" },
  publishedAt: "2026-11-28",
  updatedAt: "2026-12-04",
  readingMinutes: 7,
  sections: [
    {
      heading: "What CBSE means by competency-based questions",
      paragraphs: [
        "CBSE's 2026-27 curriculum for Classes 9 and 10 says about 50% of board questions are competency-focused: case-based, source-based, integrated, data interpretation, situational and application-oriented questions. The rest are MCQs and short and long answers. The Class 11 and 12 curriculum doesn't give a figure, but says board papers will have more questions based on real-life situations, and CBSE's 2026-27 sample papers note no change in question paper design from last year.",
        "In practice, that means case studies, questions built on a passage, table or graph, and application questions set in a real situation. Assertion-reason questions test the same reasoning in a one-mark format.",
      ],
      links: [CURRICULUM_2027, CURRICULUM_XII_2027],
    },
    {
      heading: "Where they sit in the paper",
      paragraphs: [
        "Every current CBSE paper in Maths and the sciences has both. Assertion-reason questions are one-markers at the end of Section A: two in Class 10 Maths and Class 12 Maths, four in Class 12 Physics, Chemistry and Biology. Case studies are worth 4 marks: three of them in the Maths papers (Section E) and two in the Class 12 sciences (Section D).",
      ],
      links: [SQP_X, SQP_XII],
    },
    {
      heading: "Assertion-reason: a four-step method",
      paragraphs: [
        "The options are always the same four: both true and R explains A; both true but R doesn't explain A; A true and R false; A false and R true. So:",
      ],
      bullets: [
        "Read A alone and decide true or false, as if R weren't there.",
        "Read R alone and decide true or false.",
        "If both are true, ask: is R the reason A happens? Try saying 'A, because R.' If it sounds like an explanation, it's the first option; if it's just another true fact, it's the second.",
        "Only then look at the options. Most mistakes come from reading the options first and talking yourself into one.",
      ],
    },
    {
      heading: "Which chapters produce assertion-reason questions",
      paragraphs: [
        "Counting every assertion-reason question in our 2023–2026 bank:",
      ],
      bullets: [
        "Class 12 Chemistry has the most (243): Amines, the d- and f-Block and Alcohols, Phenols and Ethers lead.",
        "Class 12 Biology (197): Biotechnology, Molecular Basis of Inheritance and Principles of Inheritance.",
        "Class 10 Science (183): Our Environment, Life Processes and Magnetic Effects of Electric Current.",
        "Class 12 Physics (127): Semiconductor Electronics and Moving Charges and Magnetism.",
        "Class 10 Maths (121), led by Probability and Real Numbers; Class 12 Maths has the fewest (65).",
      ],
    },
    {
      heading: "Case studies: how to read them",
      paragraphs: [
        "A case study gives you a short real-world setting (a ladder against a wall, a quiz contest, a chemical plant) and three or four small questions about it. The trap is that it feels like reading comprehension, so students skim. Don't.",
        "Read it once for the story and once with a pencil, underlining every number and condition. Answer the 1-mark parts first. The 2-mark part often needs a result from an earlier part, so carry it forward. If the last part has an internal choice, pick the one you can finish fastest.",
      ],
    },
    {
      heading: "Where the case studies come from",
      paragraphs: [
        "In our bank, 4-mark case-study questions cluster in a few chapters per subject:",
      ],
      bullets: [
        "Class 10 Maths (265): Heights and Distances (40), Arithmetic Progressions (35) and Areas Related to Circles (32).",
        "Class 10 Science (144): Metals and Non-metals, Light and Electricity (22 each).",
        "Class 12 Maths (122): Probability (41) and Applications of Derivatives (32).",
        "Class 12 Biology (93): Human Health and Diseases (21).",
        "Class 12 Physics and Chemistry (72 each): Ray Optics and Electrostatic Potential in Physics; Biomolecules and Coordination Compounds in Chemistry.",
      ],
      links: [
        { href: bank("cbse-10-maths", "Heights and Distances"), label: "Class 10 Heights and Distances" },
        { href: bank("cbse-12-maths", "Probability"), label: "Class 12 Probability" },
        { href: bank("cbse-12-biology", "Human Health and Diseases"), label: "Class 12 Human Health and Diseases" },
      ],
    },
    {
      heading: "Practising them",
      paragraphs: [
        "On PastPaperPrep (our site), every CBSE bank lets you filter by marks and section, so you can pull up only the 4-mark case studies, or only Section A, for one chapter, check them against CBSE's marking scheme and print them as a worksheet. Questions from 2023 are free in all six banks.",
      ],
      links: [
        { href: "/articles/cbse-class-10-maths-previous-year-questions-chapter-wise", label: "Class 10 Maths chapter-wise guide" },
        { href: "/articles/cbse-class-12-chemistry-previous-year-questions-chapter-wise", label: "Class 12 Chemistry chapter-wise guide" },
      ],
    },
  ],
  faqs: [
    { question: "What percentage of CBSE questions are competency-based?", answer: "For Class 10, CBSE's 2026-27 curriculum says about 50%. The Class 12 curriculum gives no percentage but says papers will have more real-life, application questions." },
    { question: "How many marks is a CBSE assertion-reason question?", answer: "One mark. They appear at the end of Section A." },
    { question: "How many marks is a CBSE case-study question?", answer: "Four, usually split into 1 + 1 + 2 sub-parts." },
    { question: "How do I know if the reason explains the assertion?", answer: "Join them with 'because'. If 'A, because R' is a correct explanation, choose 'both true and R explains A'; if R is true but unrelated, choose 'both true but R doesn't explain A'." },
  ],
  relatedBanks: [
    { href: "/cbse", label: "CBSE previous year questions by chapter" },
    { href: "/banks/cbse-10-science", label: "CBSE Class 10 Science by chapter" },
    { href: "/banks/cbse-12-chemistry", label: "CBSE Class 12 Chemistry by chapter" },
  ],
  sources: [CURRICULUM_2027, CURRICULUM_XII_2027, SQP_X, SQP_XII, MATHS_STD_SQP, PHYSICS_XII_SQP],
};

const BEST_SITES: Article = {
  draft: false,
  slug: "best-websites-for-cbse-previous-year-questions",
  title: "Best Websites for CBSE Previous Year Questions (Class 10 and 12)",
  seoTitle: "Best Websites for CBSE Previous Year Questions",
  description: "Where to find CBSE Class 10 and 12 previous year questions, chapter-wise or year-wise, free or paid, with prices checked on 28 November 2026.",
  eyebrow: "CBSE resource comparison",
  answer: "For whole papers, CBSE's own site (cbse.gov.in) is free and complete. Chapter-wise previous year questions are easy to find as free PDFs or printed books, but they're fixed sets. PastPaperPrep lets you pick exactly which board questions to do (by chapter, marks, section and year, 2023 to 2026), check each against the marking scheme, mark yourself and print only those. 2023 is free.",
  answerLink: { href: "/cbse", label: "Try chapter-wise CBSE questions" },
  publishedAt: "2026-11-28",
  updatedAt: "2026-11-28",
  readingMinutes: 7,
  comparison: {
    caption: "CBSE previous-year question resources, checked 28 November 2026",
    headings: ["Resource", "Best for", "Worth knowing"],
    rows: [
      { label: "CBSE (cbse.gov.in)", pastPaperPrep: "Official year-wise question papers, including compartment and the 2026 second exam", competitor: "Free; whole papers by year, not by chapter" },
      { label: "CBSE Academic", pastPaperPrep: "Official sample papers with marking schemes", competitor: "Free; sample papers, not past board papers" },
      { label: "PastPaperPrep", pastPaperPrep: "Choosing exactly which 2023–2026 board questions to practise: filter by chapter, marks, section and year", competitor: "Marking scheme on every question, self-marking and PDF worksheets; 2023 free" },
      { label: "CBSE Wallah", pastPaperPrep: "Free chapter-wise PYQ PDFs", competitor: "Fixed PDF sets per chapter" },
      { label: "Educart", pastPaperPrep: "Printed chapter-wise solved-paper books", competitor: "Class 12 Physics, Chemistry and Maths solved papers ₹974 (MRP ₹1,147)" },
      { label: "Oswaal 360", pastPaperPrep: "Class 10 online mock papers per subject", competitor: "₹599 per subject (listed ₹999); Class 10 mock papers on this page" },
      { label: "myCBSEguide", pastPaperPrep: "PYQs, sample papers, notes and tests in one subscription", competitor: "₹699 for all subjects" },
      { label: "LearnCBSE", pastPaperPrep: "Free year-wise question papers, sample papers and important questions", competitor: "Free; also chapter-wise MCQs" },
    ],
  },
  sections: [
    {
      heading: "Year-wise or chapter-wise?",
      paragraphs: [
        "You need both, at different times. Chapter-wise practice is for learning: you finish a chapter, then do every board question on it so you see all the ways it's examined. Year-wise papers are for the last six weeks, when you need to sit 80 or 70 marks in three hours.",
        "Year-wise papers are easy to get: CBSE posts them itself. Chapter-wise previous year questions are easy to find too, as free PDFs on sites like CBSE Wallah or EduRev, or in printed books like Educart's. What a PDF or a book can't do is let you choose: only the five-mark Triangles questions, only 2025 and 2026, only the case studies, each checked against its marking scheme as you go. That's the part we built.",
      ],
    },
    {
      heading: "The official sources",
      paragraphs: [
        "CBSE posts its previous years' question papers on cbse.gov.in as downloads per subject, including compartment papers and, for Class 10, the 2026 second exam. Its academic site, cbseacademic.nic.in, has the current sample papers with full marking schemes, which are the best guide to how answers are marked.",
        "Both are free and authoritative. The downside is format: whole papers in archives, so practising one chapter means hunting through many papers.",
      ],
      links: [CBSE_PAPERS, SQP_X, SQP_XII],
    },
    {
      heading: "PastPaperPrep (our site)",
      paragraphs: [
        `Full disclosure: this is us. We took every 2023–2026 CBSE board paper for ${CBSE_SUBJECTS}, split them into ${CBSE_QUESTIONS.toLocaleString("en-US")} distinct questions, and sorted each by chapter, section and marks with CBSE's marking scheme. A question printed in several regional sets appears once.`,
        "You can filter to one chapter's five-markers, mark yourself, and print any selection as a PDF worksheet. All 2023 questions are free; other years need a paid plan. We don't cover Social Science, English or Class 12 Applied Maths yet.",
      ],
      links: [
        { href: "/cbse", label: "CBSE question banks" },
        { href: "/pricing", label: "Pricing" },
      ],
    },
    {
      heading: "Books: Educart and Oswaal",
      paragraphs: [
        "If you'd rather work on paper, Educart sells chapter-wise solved-paper books for Class 12; on 28 November 2026 its Physics, Chemistry and Maths solved-papers set was ₹974 (MRP ₹1,147). They're a good fit if you want everything bound in one place and don't mind carrying it.",
        "Oswaal 360's online offer for Class 10 is per-subject mock-paper courses at ₹599 each (listed at ₹999), including Maths Standard and Maths Basic separately. We didn't find a Class 12 online course on that page.",
      ],
      links: [EDUCART, OSWAAL_360],
    },
    {
      heading: "Free sites",
      paragraphs: [
        "LearnCBSE lists free year-wise previous year question papers (many Class 10 ones with solutions), sample papers, important questions and chapter-wise MCQs for Class 12 subjects. myCBSEguide's ₹699 subscription covers all subjects and lists PYQs, sample papers, notes, chapter-wise question banks and online tests in one place.",
      ],
      links: [LEARNCBSE, MYCBSEGUIDE],
    },
    {
      heading: "A simple plan",
      paragraphs: [
        "During the year, practise chapter by chapter with real board questions as you finish each chapter. Start with CBSE's 2023 papers, or our free 2023 questions sorted by chapter. Use the sample paper's marking scheme to learn how answers are marked. In the last six weeks, switch to full year-wise papers from cbse.gov.in in timed conditions.",
      ],
      links: [
        { href: "/articles/cbse-class-10-maths-previous-year-questions-chapter-wise", label: "Class 10 Maths chapter-wise" },
        { href: "/articles/cbse-class-12-physics-previous-year-questions-chapter-wise", label: "Class 12 Physics chapter-wise" },
      ],
    },
  ],
  faqs: [
    { question: "Where can I get official CBSE previous year question papers?", answer: "On cbse.gov.in, in its Previous Years' Question Papers section. Sample papers with marking schemes are on cbseacademic.nic.in." },
    { question: "Are CBSE previous year questions available chapter-wise for free?", answer: "Yes. Several sites post free chapter-wise PYQ PDFs. PastPaperPrep's 2023 questions are free too, sorted by chapter, with the marking scheme on every question and filters for marks, section and year." },
    { question: "Is Educart or Oswaal better?", answer: "They do different things: Educart sells printed chapter-wise solved-paper books, and Oswaal 360's online page sells Class 10 mock papers per subject. Pick by whether you want books or online tests." },
  ],
  relatedBanks: [
    { href: "/cbse", label: "CBSE previous year questions by chapter" },
    { href: "/banks/cbse-10-maths", label: "CBSE Class 10 Maths" },
    { href: "/banks/cbse-12-physics", label: "CBSE Class 12 Physics" },
  ],
  sources: [CBSE_PAPERS, SQP_X, SQP_XII, EDUCART, OSWAAL_360, MYCBSEGUIDE, LEARNCBSE, CBSE_WALLAH, PPP_PRICING],
};

const SAMPLE_PAPER_GUIDE: Article = {
  draft: false,
  slug: "cbse-sample-paper-2026-27-vs-previous-year-papers",
  title: "CBSE Sample Paper 2026-27 vs Previous Year Papers: How to Use Both",
  seoTitle: "CBSE Sample Paper 2026-27 vs Previous Year Papers",
  description: "CBSE's 2026-27 sample papers and marking schemes are out. What they're for, how they differ from previous year question papers, and a plan using both.",
  eyebrow: "CBSE Class 10 and Class 12",
  answer: "CBSE's 2026-27 sample papers and marking schemes are out for Class 10 and Class 12, and they state there is no change in the question paper design. Use the sample paper to learn the layout and how answers are marked, and previous year papers (2023–2026) for volume: hundreds of real board questions per chapter. Then finish with the sample paper again under timed conditions.",
  answerLink: { href: "/cbse", label: "Practise previous year questions by chapter" },
  publishedAt: "2026-11-28",
  updatedAt: "2026-11-28",
  readingMinutes: 6,
  sections: [
    {
      heading: "What the sample paper is",
      paragraphs: [
        "Every year CBSE publishes one sample question paper (SQP) per subject on cbseacademic.nic.in, with a marking scheme. For 2026-27 there are papers for Class 10 Maths Standard and Basic and Science, and for Class 12 Physics, Chemistry, Biology and Maths, among many other subjects.",
        "Each 2026-27 paper opens with the same note: there is no change in the question paper design and assessment pattern for the session. In other words, the 2027 board papers should look like the 2025 and 2026 ones.",
      ],
      links: [SQP_X, SQP_XII],
    },
    {
      heading: "Sample paper vs previous year papers",
      paragraphs: [
        "They do different jobs. The sample paper is one paper per subject: it shows the exact layout, the mix of question types and, through its marking scheme, how CBSE wants answers written. It's the best guide to the format, but it's a single paper.",
        "Previous year papers are the real board exams, with main, compartment and (for Class 10 in 2026) second-exam papers, across several regional sets each year. From 2023 to 2026 that's thousands of distinct questions per subject, so they show how each chapter is actually examined and which ideas keep coming back.",
        "A student who only does the sample paper sees each chapter once or twice. A student who only does previous year papers may miss a format change. Use both.",
      ],
    },
    {
      heading: "A plan that uses both",
      bullets: [
        "Now: read the 2026-27 sample paper and its marking scheme for each subject, without timing yourself. Notice where the marks go in long answers.",
        "During the year: after each chapter, practise its previous year questions, every one-mark, three-mark and five-mark question from 2023 to 2026, and check them against the marking scheme.",
        "Six weeks out: sit full previous year papers from cbse.gov.in in three hours, mixing main and compartment sets.",
        "Final week: sit the 2026-27 sample paper again, timed, as a dress rehearsal.",
      ],
      paragraphs: [
        "Mark yourself honestly against the scheme each time. The marking scheme rewards steps and keywords, so the gap between what you knew and what you wrote is usually where the marks went.",
      ],
    },
    {
      heading: "The 2026-27 sample papers for our subjects",
      paragraphs: [
        "Each link is CBSE's own PDF; the marking scheme sits next to it on the CBSE Academic page.",
      ],
      links: [SQP27_MATHS_STD, SQP27_MATHS_BASIC, SQP27_SCIENCE, SQP27_PHYSICS, SQP27_CHEMISTRY, SQP27_BIOLOGY, SQP27_MATHS_XII, ...(COMMERCE_LIVE ? [SQP27_ECONOMICS, SQP27_ACCOUNTANCY] : [])],
    },
    {
      heading: "Previous year questions by chapter",
      paragraphs: [
        `PastPaperPrep (our site) has every 2023–2026 CBSE board question for these ${COMMERCE_LIVE ? "eight" : "six"} subjects, sorted by chapter, section and marks, each with CBSE's marking scheme. All 2023 questions are free. Our subject guides go through which chapters carry the most marks.`,
      ],
      links: [
        { href: "/articles/cbse-class-10-maths-previous-year-questions-chapter-wise", label: "Class 10 Maths PYQ chapter-wise" },
        { href: "/articles/cbse-class-10-science-previous-year-questions-chapter-wise", label: "Class 10 Science PYQ chapter-wise" },
        { href: "/articles/cbse-class-12-physics-previous-year-questions-chapter-wise", label: "Class 12 Physics PYQ chapter-wise" },
        { href: "/articles/cbse-class-12-chemistry-previous-year-questions-chapter-wise", label: "Class 12 Chemistry PYQ chapter-wise" },
        { href: "/articles/cbse-class-12-maths-previous-year-questions-chapter-wise", label: "Class 12 Maths PYQ chapter-wise" },
        { href: "/articles/cbse-class-12-biology-previous-year-questions-chapter-wise", label: "Class 12 Biology PYQ chapter-wise" },
        ...(COMMERCE_LIVE ? [
          { href: "/articles/cbse-class-12-economics-previous-year-questions-chapter-wise", label: "Class 12 Economics PYQ chapter-wise" },
          { href: "/articles/cbse-class-12-accountancy-previous-year-questions-chapter-wise", label: "Class 12 Accountancy PYQ chapter-wise" },
        ] : []),
      ],
    },
  ],
  faqs: [
    { question: "Is the CBSE sample paper 2026-27 out?", answer: "Yes. CBSE Academic has published the 2026-27 sample papers and marking schemes for Class 10 and Class 12." },
    { question: "Has the CBSE paper pattern changed for 2026-27?", answer: "No. The 2026-27 sample papers state there is no change in the question paper design and assessment pattern." },
    { question: "Should I practise sample papers or previous year papers?", answer: "Both: the sample paper for the layout and marking style, previous year papers for volume and to see how each chapter is examined." },
    { question: "Are 2023 to 2026 previous year papers still useful for 2027?", answer: "Yes. The design hasn't changed, and the Class 10 and 12 unit marks in the 2026-27 curriculum match 2025-26." },
  ],
  relatedBanks: [
    { href: "/cbse", label: "CBSE previous year questions by chapter" },
    { href: "/banks/cbse-10-maths", label: "CBSE Class 10 Maths" },
    { href: "/banks/cbse-12-physics", label: "CBSE Class 12 Physics" },
  ],
  sources: [SQP_X, SQP_XII, SQP27_MATHS_STD, SQP27_PHYSICS, CBSE_PAPERS],
};

const CLASS_12_ECONOMICS: Article = {
  draft: false,
  slug: "cbse-class-12-economics-previous-year-questions-chapter-wise",
  title: "CBSE Class 12 Economics Previous Year Questions Chapter-wise (2023–2026)",
  seoTitle: "CBSE Class 12 Economics PYQ Chapter-wise with Marking Scheme",
  description: "CBSE Class 12 Economics previous year question papers chapter-wise: Macroeconomics and Indian Economic Development, the top chapters, and how to practise PYQs.",
  eyebrow: "CBSE Class 12 Economics",
  answer: "CBSE Class 12 Economics is one 80-mark paper in two halves: Macroeconomics and Indian Economic Development, 40 marks each. In 2023–2026 board papers, National Income and Related Aggregates carried the most marks (about 17%) and the most 6-markers, then Determination of Income and Employment (13%). In Indian Economic Development, the comparison with Pakistan and China comes up most, and LPG reforms supply many of the long answers.",
  answerLink: { href: "/banks/cbse-12-economics", label: "Practise Class 12 Economics by chapter" },
  publishedAt: "2026-11-29",
  updatedAt: "2026-11-29",
  readingMinutes: 7,
  sections: [
    {
      heading: "The paper",
      paragraphs: [
        "Economics (030) is one theory paper of 80 marks in three hours, plus a 20-mark project done at school. Section A is Macroeconomics and Section B is Indian Economic Development, and both are compulsory. CBSE's 2026-27 sample paper says the design hasn't changed, so 2023–2026 board papers are still the right practice.",
        "Across the paper there are 34 questions: 20 one-mark MCQs (including assertion-reason and statement questions), 4 three-mark answers in 60–80 words, 6 four-mark answers in 80–100 words, and 4 six-mark answers in 100–150 words. Each section carries 40 marks.",
      ],
      links: [SQP27_ECONOMICS],
    },
    {
      heading: "How the marks split",
      paragraphs: [
        "CBSE's 2026-27 curriculum gives Macroeconomics 40 marks: National Income and Related Aggregates 10, Money and Banking 6, Determination of Income and Employment 12, Government Budget and the Economy 6, and Balance of Payments 6. Indian Economic Development gets 40: the development experience from 1947 to 1990 plus the reforms since 1991 (12), current challenges facing the Indian economy (20), and the comparison with India's neighbours (8).",
        "In our 1,438 distinct board questions from 2023 to 2026, the chapters that carry the marks are:",
      ],
      bullets: [
        "National Income and Related Aggregates: 17.2% of marks and the most 6-mark questions (63). Expect a calculation by the income, expenditure or value-added method, and a question on real vs nominal GDP or GDP and welfare.",
        "Determination of Income and Employment: 13.2%, and the top 4-mark chapter (85 questions). Aggregate demand, the propensities to consume and save, and the investment multiplier.",
        "Government Budget and the Economy: 8.0%, with the second-most 6-markers (45): revenue vs capital expenditure, and the deficits.",
        "Comparative Development Experiences of India and its Neighbours: 7.6% and 147 questions, the most in Indian Economic Development. Usually India, Pakistan and China on growth, sectors and human development indicators.",
        "Indian Economy 1950–1990 (7.4%) and Liberalisation, Privatisation and Globalisation (6.7%, with 33 six-markers) round out the big IED chapters.",
      ],
      links: [ECONOMICS_XII_SYLLABUS],
    },
    {
      heading: "Two halves, two kinds of answer",
      paragraphs: [
        "Macroeconomics is closer to maths. The most common ideas in our data are the circular flow of income and the methods of calculating national income (112 questions) and equilibrium output with the investment multiplier (107). Write the formula, show each step, and give the unit; the marking scheme gives marks for the steps, not just the answer.",
        "Indian Economic Development is about argument and evidence. Answers are marked against points in the scheme, and the word limits are real: a 4-marker wants two or three developed points in 80–100 words, not a page. Learn a few facts per chapter you can drop in (plan targets, reform years, India–China–Pakistan comparisons), because they're what turn a general answer into a full-mark one.",
      ],
      links: [
        { href: bank("cbse-12-economics", "National Income and Related Aggregates"), label: "National Income questions" },
        { href: bank("cbse-12-economics", "Determination of Income and Employment"), label: "Determination of Income and Employment questions" },
        { href: bank("cbse-12-economics", "Comparative Development Experiences of India and its Neighbours"), label: "India and its neighbours questions" },
      ],
    },
    {
      heading: "A chapter-wise routine",
      paragraphs: [
        "Start with the two Macroeconomics chapters that carry a quarter of the paper between them: National Income, then Determination of Income and Employment. Do every one-mark question first to fix the definitions, then every numerical, then the 6-markers.",
        "For Indian Economic Development, work a chapter at a time and write the long answers against the clock. Compare each one with the marking scheme's points and note which point you missed.",
        "Keep an eye on assertion-reason and statement-based MCQs: 72 in our bank, most often from Determination of Income and Employment, the Balance of Payments and the neighbours chapter. Our case-study and assertion-reason guide has a method for them.",
      ],
      links: [
        { href: "/articles/cbse-case-study-and-assertion-reason-questions", label: "How to answer assertion-reason questions" },
      ],
    },
    {
      heading: "Where to practise",
      paragraphs: [
        "PastPaperPrep is our site. The Class 12 Economics bank sorts 1,438 distinct board questions from the 2023–2026 main and compartment papers by chapter, with Macroeconomics and Indian Economic Development tabs. MCQs mark themselves, and every long answer shows CBSE's official marking scheme. All 391 questions from 2023 are free, and you can print any set as a worksheet.",
        "For full timed papers, CBSE posts each year's question papers on cbse.gov.in, and the 2026-27 sample paper with its marking scheme on cbseacademic.nic.in.",
      ],
      links: [CBSE_PAPERS, SQP_XII],
    },
  ],
  faqs: [
    { question: "How many chapters are there in Class 12 Economics?", answer: "Our bank follows CBSE's curriculum in 13 chapters: 5 in Macroeconomics and 8 in Indian Economic Development. Both parts are compulsory and worth 40 marks each." },
    { question: "Which chapter has the most marks in CBSE Class 12 Economics?", answer: "National Income and Related Aggregates: about 17% of marks in 2023–2026 board papers, and 10 of 80 in CBSE's unit table. Determination of Income and Employment has the highest unit weight in Macroeconomics, at 12 marks." },
    { question: "What are the word limits in Class 12 Economics answers?", answer: "CBSE's 2026-27 sample paper asks for 60–80 words for 3-mark answers, 80–100 for 4-mark answers and 100–150 for 6-mark answers." },
    { question: "Is Macroeconomics or Indian Economic Development harder?", answer: "They test different things: Macroeconomics has calculations and diagrams, Indian Economic Development has explained points. Practise both, since each is 40 marks." },
  ],
  relatedBanks: [
    { href: "/banks/cbse-12-economics", label: "CBSE Class 12 Economics by chapter" },
    { href: "/articles/cbse-class-12-accountancy-previous-year-questions-chapter-wise", label: "CBSE Class 12 Accountancy chapter-wise" },
    { href: "/articles/cbse-sample-paper-2026-27-vs-previous-year-papers", label: "CBSE sample paper 2026-27 vs previous year papers" },
  ],
  sources: [ECONOMICS_XII_SYLLABUS, SQP27_ECONOMICS, CBSE_PAPERS],
};

const CLASS_12_ACCOUNTANCY: Article = {
  draft: false,
  slug: "cbse-class-12-accountancy-previous-year-questions-chapter-wise",
  title: "CBSE Class 12 Accountancy Previous Year Questions Chapter-wise (2023–2026)",
  seoTitle: "CBSE Class 12 Accounts PYQ Chapter-wise with Marking Scheme",
  description: "CBSE Class 12 Accountancy (Accounts) previous year question papers chapter-wise: Part A, Financial Statements vs Computerised Accounting, and the top chapters.",
  eyebrow: "CBSE Class 12 Accountancy",
  answer: "CBSE Class 12 Accountancy is one 80-mark paper: Part A (Partnership and Company Accounts, 60 marks) for everyone, then Part B (20 marks), either Analysis of Financial Statements or Computerised Accounting. In 2023–2026 board papers, Accounting for Share Capital carried the most marks (about 15%) and the most 6-markers, then Admission and Retirement/Death of a partner and Debentures at about 11% each.",
  answerLink: { href: "/banks/cbse-12-accountancy", label: "Practise Class 12 Accountancy by chapter" },
  publishedAt: "2026-11-29",
  updatedAt: "2026-11-29",
  readingMinutes: 7,
  sections: [
    {
      heading: "The paper",
      paragraphs: [
        "Accountancy (055) is an 80-mark theory paper in three hours, plus 20 marks of project or practical work at school. CBSE's 2026-27 sample paper has 34 questions and says the design hasn't changed, so 2023–2026 board papers are still the right practice.",
      ],
      bullets: [
        "Part A, questions 1–26, is compulsory: Accounting for Partnership Firms (36 marks) and Accounting for Companies (24 marks).",
        "Part B, questions 27–34, is worth 20 marks, and you answer one option: Option I, Analysis of Financial Statements (12 marks plus Cash Flow Statement 8), or Option II, Computerised Accounting (20 marks).",
        "Questions 1–16 and 27–30 are one mark each; 17–20, 31 and 32 are three marks; 21, 22 and 33 are four marks; 23–26 and 34 are six marks.",
      ],
      links: [SQP27_ACCOUNTANCY, ACCOUNTANCY_XII_SYLLABUS],
    },
    {
      heading: "Financial Statements or Computerised Accounting?",
      paragraphs: [
        "Both Part B options are worth the same 20 marks, and you sit one of them, so check which your school teaches. Option I covers the Financial Statements of a Company, their analysis, Accounting Ratios and the Cash Flow Statement; its school component is a project. Option II covers computerised accounting systems, spreadsheets, their business use, and graphs and charts; its school component is practical work.",
        "Part A is the same in both, so practise it whichever option you take. Our bank has a tab for each route: Financial Statements and Computerised Accounting each show Part A plus that option's questions, and All shows everything. In 2023–2026 papers there were 467 Option I questions and 457 Option II questions, alongside 1,437 Part A questions printed for both routes.",
      ],
      links: [
        { href: bank("cbse-12-accountancy", "Accounting Ratios"), label: "Accounting Ratios questions (Option I)" },
        { href: bank("cbse-12-accountancy", "Spreadsheet"), label: "Spreadsheet questions (Option II)" },
      ],
    },
    {
      heading: "Which chapters carry the marks",
      paragraphs: [
        "Across 2,361 distinct board questions from 2023 to 2026:",
      ],
      bullets: [
        "Accounting for Share Capital: 15.1% of marks and the most 6-markers by far (107). Forfeiture and re-issue of shares alone has 131 questions; issue and allotment has 91.",
        "Reconstitution – Admission of a Partner: 11.7%, and the chapter with the most questions (306). Goodwill, revaluation and new profit-sharing ratios.",
        "Reconstitution – Retirement/Death of a Partner: 11.1%, including the deceased partner's share of profit and the executor's account.",
        "Issue and Redemption of Debentures: 11.0%. Issue of debentures at par, premium and discount is the single most common topic in the bank (204 questions).",
        "Spreadsheet: 9.6%, the heaviest Option II chapter. Accounting Ratios is the top 4-mark chapter (56 questions) in Option I.",
      ],
    },
    {
      heading: "How to practise Accountancy PYQs",
      paragraphs: [
        "Accountancy is marked line by line. In a 6-mark Share Capital question, each journal entry and each working note carries its own marks, so do the question in full, then check every line against CBSE's marking scheme, not just the final balance.",
        "Start with Part A in the order the marks are: Share Capital, then Admission, Retirement and Death, then Debentures. These four chapters are almost half the paper's marks. Partnership Basic Concepts has the most assertion-reason questions (23), and the Profit and Loss Appropriation Account turns up in 155 questions, so make that format automatic.",
        "Textbooks like TS Grewal and DK Goel give you plenty of practice problems. Previous year questions show how CBSE actually asks and marks them, so use both: the book to learn a chapter, then that chapter's board questions to check you can do them the way the examiner wants.",
      ],
      links: [
        { href: bank("cbse-12-accountancy", "Accounting for Share Capital"), label: "Share Capital questions" },
        { href: bank("cbse-12-accountancy", "Reconstitution of a Partnership Firm – Admission of a Partner"), label: "Admission of a Partner questions" },
        { href: bank("cbse-12-accountancy", "Issue and Redemption of Debentures"), label: "Debentures questions" },
      ],
    },
    {
      heading: "Where to practise",
      paragraphs: [
        "PastPaperPrep is our site. The Class 12 Accountancy bank sorts 2,361 distinct board questions from the 2023–2026 main and compartment papers by chapter, with Financial Statements and Computerised Accounting tabs. MCQs mark themselves, and every long answer shows CBSE's official marking scheme. All 616 questions from 2023 are free, and any selection prints as a worksheet.",
        "For full timed papers, CBSE posts each year's papers on cbse.gov.in, and the 2026-27 sample paper with its marking scheme on cbseacademic.nic.in.",
      ],
      links: [CBSE_PAPERS, SQP_XII],
    },
  ],
  faqs: [
    { question: "How many chapters are there in Class 12 Accountancy?", answer: "Our bank follows CBSE's curriculum: 6 chapters in Part A (Partnership and Company Accounts), then 4 in Option I (Analysis of Financial Statements) or 4 in Option II (Computerised Accounting)." },
    { question: "Which chapter has the most marks in CBSE Class 12 Accountancy?", answer: "Accounting for Share Capital: about 15% of marks in 2023–2026 board papers, and the most 6-mark questions." },
    { question: "Do I answer both Financial Statements and Computerised Accounting?", answer: "No. Part B has two options worth 20 marks each, and you attempt only one. Part A (60 marks) is for everyone." },
    { question: "Is TS Grewal enough for Class 12 Accountancy?", answer: "It's a good source of practice problems. Add previous year questions with CBSE's marking scheme to see exactly how board questions are worded and marked." },
  ],
  relatedBanks: [
    { href: "/banks/cbse-12-accountancy", label: "CBSE Class 12 Accountancy by chapter" },
    { href: "/articles/cbse-class-12-economics-previous-year-questions-chapter-wise", label: "CBSE Class 12 Economics chapter-wise" },
    { href: "/articles/cbse-sample-paper-2026-27-vs-previous-year-papers", label: "CBSE sample paper 2026-27 vs previous year papers" },
  ],
  sources: [ACCOUNTANCY_XII_SYLLABUS, SQP27_ACCOUNTANCY, CBSE_PAPERS],
};

export const CBSE_GUIDES: readonly Article[] = [
  CLASS_10_MATHS,
  CLASS_10_SCIENCE,
  CLASS_12_PHYSICS,
  CLASS_12_CHEMISTRY,
  CLASS_12_MATHS,
  CLASS_12_BIOLOGY,
  STANDARD_VS_BASIC,
  CASE_STUDY_ASSERTION,
  BEST_SITES,
  SAMPLE_PAPER_GUIDE,
  CLASS_12_ECONOMICS,
  CLASS_12_ACCOUNTANCY,
];
