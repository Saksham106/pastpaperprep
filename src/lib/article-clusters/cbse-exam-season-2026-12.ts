import type { Article } from "@/lib/articles";

/**
 * CBSE exam-season guides (2026-12-01): the 2027 date sheet, and the 2026-27 sample papers with marking schemes
 * for Class 12 and Class 10.
 *
 * Verified on 30 November 2026:
 * - Date sheet: every date was read from CBSE's own date sheet PDF (Datesheet_ClassX _XII_2027_Main_06112026.pdf, signed
 *   by the Controller of Examinations, dated 06.11.2026), linked from the cbse.gov.in home page. Class 10 Maths Standard
 *   (041) and Basic (241) Wed 17 Feb, Science (086) Mon 22 Feb, last Class 10 paper Tue 9 Mar; Class 12 Physics (042) Tue
 *   16 Feb, Accountancy (055) Tue 23 Feb, Chemistry (043) Sat 27 Feb, Mathematics (041) Tue 9 Mar, Economics (030) Tue
 *   16 Mar, Biology (044) Thu 25 Mar, last Class 12 paper Fri 9 Apr; these papers all run 10:30 AM to 1:30 PM.
 *   The second Class 10 exam has no confirmed dates in those reports ("May 2027" expected), so it's only mentioned as such.
 * - Sample papers: the first pages of all nine 2026-27 SQP PDFs and the marking schemes on cbseacademic.nic.in were
 *   downloaded and read (instructions pages give sections, question counts, marks and internal-choice counts). Class 10
 *   Science's per-question marks were read from its marking scheme: 39 questions = 20 + 6 + 7 + 3 + 3 = 80 marks.
 *
 * Each SQP opens with "There is no change in the Question Paper Design and Assessment Pattern for Academic Session 2026-27".
 */

const A = "https://cbseacademic.nic.in";
const SQP_X = { href: `${A}/SQP_CLASSX_2026-27.html`, label: "CBSE Academic: Class X sample papers and marking schemes 2026-27" };
const SQP_XII = { href: `${A}/SQP_CLASSXII_2026-27.html`, label: "CBSE Academic: Class XII sample papers and marking schemes 2026-27" };
const pdf = (cls: "X" | "XII", file: string, kind: "SQP" | "MS", label: string) => ({
  href: `${A}/web_material/SQP/Class${cls}_2026_27/${file}-${kind}.pdf`,
  label: `CBSE: ${label} ${kind === "SQP" ? "sample paper" : "marking scheme"} 2026-27 (PDF)`,
});
const PHYSICS_SQP = pdf("XII", "Physics", "SQP", "Class XII Physics");
const PHYSICS_MS = pdf("XII", "Physics", "MS", "Class XII Physics");
const CHEMISTRY_SQP = pdf("XII", "Chemistry", "SQP", "Class XII Chemistry");
const CHEMISTRY_MS = pdf("XII", "Chemistry", "MS", "Class XII Chemistry");
const BIOLOGY_SQP = pdf("XII", "Biology", "SQP", "Class XII Biology");
const BIOLOGY_MS = pdf("XII", "Biology", "MS", "Class XII Biology");
const MATHS_XII_SQP = pdf("XII", "Maths", "SQP", "Class XII Maths");
const MATHS_XII_MS = pdf("XII", "Maths", "MS", "Class XII Maths");
const ECONOMICS_SQP = pdf("XII", "Economics", "SQP", "Class XII Economics");
const ECONOMICS_MS = pdf("XII", "Economics", "MS", "Class XII Economics");
const ACCOUNTANCY_SQP = pdf("XII", "Accountancy", "SQP", "Class XII Accountancy");
const ACCOUNTANCY_MS = pdf("XII", "Accountancy", "MS", "Class XII Accountancy");
const MATHS_STD_SQP = pdf("X", "MathsStandard", "SQP", "Class X Maths Standard");
const MATHS_STD_MS = pdf("X", "MathsStandard", "MS", "Class X Maths Standard");
const MATHS_BASIC_SQP = pdf("X", "MathsBasic", "SQP", "Class X Maths Basic");
const MATHS_BASIC_MS = pdf("X", "MathsBasic", "MS", "Class X Maths Basic");
const SCIENCE_X_SQP = pdf("X", "Science", "SQP", "Class X Science");
const SCIENCE_X_MS = pdf("X", "Science", "MS", "Class X Science");

const CBSE_DATE_SHEET = { href: "https://www.cbse.gov.in/cbsenew/documents/Datesheet_ClassX%20_XII_2027_Main_06112026.pdf", label: "CBSE: Date Sheet for Class X and Class XII Board Examinations, 2027 (6 November 2026)" };
const CBSE_HOME = { href: "https://www.cbse.gov.in/", label: "CBSE: official website" };

const DATE_SHEET: Article = {
  draft: false,
  slug: "cbse-date-sheet-2027-class-10-12",
  title: "CBSE Date Sheet 2027 Class 10 and 12: Subject-Wise Dates and a Revision Plan",
  seoTitle: "CBSE Date Sheet 2027 Class 10 and 12: Subject-wise Dates",
  description: "CBSE date sheet 2027 for Class 10 and 12: Maths, Science, Physics, Chemistry, Biology, Economics and Accountancy dates, gaps between papers, and a revision plan.",
  eyebrow: "CBSE Class 10 and Class 12",
  answer: "CBSE published the 2027 date sheet on 6 November 2026. Class 10 runs 16 February to 9 March 2027, with Maths on 17 February and Science on 22 February. Class 12 runs 16 February to 9 April, starting with Physics on 16 February and ending (for our subjects) with Biology on 25 March. From 1 December you have 77 days to the first paper, enough for a full round of chapter-wise previous year questions.",
  answerLink: { href: "/cbse", label: "Start chapter-wise CBSE PYQs" },
  publishedAt: "2026-12-01",
  updatedAt: "2026-12-01",
  readingMinutes: 8,
  sections: [
    {
      heading: "CBSE date sheet 2027: Class 12 dates",
      paragraphs: [
        "These are the dates for the Class 12 subjects we cover, as published by CBSE on 6 November 2026. Every paper starts at 10:30 am and is three hours long. The last column counts the free days between one paper and the one before it, in the order you'll sit them, not counting either exam day. The first row counts days from 1 December 2026.",
      ],
      bullets: [
        "Physics (042) is first, on Tuesday 16 February, the same day the Class 10 exams begin.",
        "The Physics to Accountancy gap is six days, but Accountancy to Chemistry is only three, the tightest squeeze in this list.",
        "Chemistry to Maths is the longest break at nine days, and Economics to Biology gives eight.",
        "Biology on 25 March is last, so it's the one you can leave to settle longest, but it's also the easiest to leave too late.",
      ],
      links: [
        { href: "/banks/cbse-12-physics", label: "Class 12 Physics PYQs by chapter" },
        { href: "/banks/cbse-12-chemistry", label: "Class 12 Chemistry PYQs by chapter" },
      ],
    },
    {
      heading: "CBSE date sheet 2027: Class 10 dates",
      paragraphs: [
        "Class 10 begins on 16 February (Painting) and finishes on 9 March. Mathematics, Standard (041) and Basic (241) share one date, Wednesday 17 February, the day after the exams open. Science (086) is on Monday 22 February, four free days later. English is on 26 February, Hindi on 3 March and Social Science on 8 March.",
        "That Maths date is early. If you're in Class 10, Maths is your first major paper, so it should be your first full-syllabus revision, not your last.",
        "The 2027 Class 10 date sheet is for the main exam. CBSE's second Class 10 exam, optional and for improvement, is expected in May 2027, but the reports we checked gave no confirmed dates for it. Watch cbse.gov.in for a separate notice.",
      ],
      links: [
        { href: "/banks/cbse-10-maths", label: "Class 10 Maths PYQs by chapter" },
        { href: "/banks/cbse-10-science", label: "Class 10 Science PYQs by chapter" },
      ],
    },
    {
      heading: "What the gaps mean for how you revise",
      paragraphs: [
        "A short gap isn't a reason to panic, it's a reason to plan. Accountancy on 23 February followed by Chemistry on 27 February means your Chemistry revision has to be nearly finished before Accountancy, because the days between are for Accountancy's long entries and ledger work. A nine-day break before Maths, by contrast, is time for one full timed paper and a day to fix the damage.",
        "Two simple rules. Finish the subject that comes second before the subject that comes first when the gap is under four days. And never start a new chapter in the last two days before a paper; use them for questions you've already got wrong once.",
      ],
    },
    {
      heading: "A week-by-week plan from 1 December",
      paragraphs: [
        "The first paper (Class 12 Physics, Class 10 Maths) is on 16 and 17 February, so 1 December leaves about 11 weeks. Adjust for your school's pre-boards, which fall inside this window. The plan assumes one chapter-wise round, one timed round and one fix-up round.",
      ],
      bullets: [
        "Weeks 1 to 4 (1 to 28 December): finish any chapter you haven't covered. After each chapter, do its previous year questions from the one-mark MCQs up to the five- or six-mark answers, and check each against the marking scheme.",
        "Weeks 5 to 7 (29 December to 18 January): second pass on your weakest chapters only. Keep a list of the questions you got wrong. This is your fix-up list.",
        "Weeks 8 to 9 (19 January to 1 February): one full timed paper per subject, in the order of your date sheet, in three hours with no phone. Use the 2026-27 sample paper for the first, and real board papers after that.",
        "Week 10 (2 to 8 February): redo only the fix-up list, then one more timed paper for each of your first two subjects.",
        "Week 11 (9 to 15 February): revise your own notes and formulae. No new material. Sleep.",
        "Between papers: one timed practice of the next subject on the day after each exam, and then a fix-up session. Don't re-study a subject you've already written.",
      ],
      links: [{ href: "/articles/cbse-sample-paper-2026-27-vs-previous-year-papers", label: "How to use the sample paper and previous year papers together" }],
    },
    {
      heading: "Using chapter-wise PYQs in the plan",
      paragraphs: [
        "Chapter-wise previous year questions are the quickest way to find out what a chapter is really asked. In weeks 1 to 4, don't read the chapter a third time. Do its questions, mark them with CBSE's scheme, and go back to the textbook only for the steps you lost.",
        "Our CBSE banks hold the 2023 to 2026 board questions sorted by chapter, with the marking scheme on every question and self-marking. The 2023 questions are free; other years are on a paid plan. You can also print any chapter as a worksheet for the days you're away from a screen.",
      ],
      links: [
        { href: "/banks/cbse-12-maths", label: "Class 12 Maths" },
        { href: "/banks/cbse-12-biology", label: "Class 12 Biology" },
        { href: "/banks/cbse-12-economics", label: "Class 12 Economics" },
        { href: "/banks/cbse-12-accountancy", label: "Class 12 Accountancy" },
      ],
    },
    {
      heading: "Where this date sheet comes from",
      paragraphs: [
        "Every date here was read from CBSE's own date sheet, signed by the Controller of Examinations on 6 November 2026 and linked from the cbse.gov.in home page (checked 30 November 2026). CBSE can revise a date by a later circular, so glance at cbse.gov.in or your school's notice board again in January, and always go by your admit card on the day.",
      ],
      links: [CBSE_DATE_SHEET, CBSE_HOME],
    },
  ],
  comparison: {
    caption: "CBSE 2027 board exam dates for Class 10 and 12 (all papers 10:30 am to 1:30 pm)",
    headings: ["Subject", "Date", "Free days since previous paper"],
    rows: [
      { label: "Class 12 Physics (042)", pastPaperPrep: "Tue 16 Feb 2027", competitor: "77 days from 1 Dec" },
      { label: "Class 12 Accountancy (055)", pastPaperPrep: "Tue 23 Feb 2027", competitor: "6 days after Physics" },
      { label: "Class 12 Chemistry (043)", pastPaperPrep: "Sat 27 Feb 2027", competitor: "3 days after Accountancy" },
      { label: "Class 12 Mathematics (041)", pastPaperPrep: "Tue 9 Mar 2027", competitor: "9 days after Chemistry" },
      { label: "Class 12 Economics (030)", pastPaperPrep: "Tue 16 Mar 2027", competitor: "6 days after Maths" },
      { label: "Class 12 Biology (044)", pastPaperPrep: "Thu 25 Mar 2027", competitor: "8 days after Economics" },
      { label: "Class 10 Maths Standard (041) / Basic (241)", pastPaperPrep: "Wed 17 Feb 2027", competitor: "78 days from 1 Dec" },
      { label: "Class 10 Science (086)", pastPaperPrep: "Mon 22 Feb 2027", competitor: "4 days after Maths" },
    ],
  },
  faqs: [
    { question: "When does the CBSE Class 12 exam 2027 start?", answer: "On 16 February 2027, with Physics. The Class 12 exams run until 9 April 2027." },
    { question: "When is the CBSE Class 10 Maths exam in 2027?", answer: "Wednesday 17 February 2027, for both Maths Standard and Maths Basic. Science follows on Monday 22 February." },
    { question: "When is the CBSE Class 12 Biology exam in 2027?", answer: "Thursday 25 March 2027, the last of the Class 12 subjects we cover. Economics is on 16 March and Maths on 9 March." },
    { question: "Is there a second board exam for Class 10 in 2027?", answer: "CBSE's optional second Class 10 exam is expected in May 2027, but the reports we checked gave no confirmed dates. Check cbse.gov.in for a separate notice." },
    { question: "How many days are there between the Class 12 papers?", answer: "For Physics, Accountancy, Chemistry, Maths, Economics and Biology, the free days between papers are 6, 3, 9, 6 and 8. The tightest is Accountancy to Chemistry." },
    { question: "How should I use previous year questions before boards?", answer: "Practise them chapter by chapter first, then switch to full timed papers about six weeks out. Mark everything against CBSE's marking scheme." },
  ],
  relatedBanks: [
    { href: "/cbse", label: "CBSE previous year questions by chapter" },
    { href: "/banks/cbse-10-maths", label: "CBSE Class 10 Maths" },
    { href: "/banks/cbse-10-science", label: "CBSE Class 10 Science" },
    { href: "/banks/cbse-12-physics", label: "CBSE Class 12 Physics" },
    { href: "/banks/cbse-12-chemistry", label: "CBSE Class 12 Chemistry" },
    { href: "/banks/cbse-12-biology", label: "CBSE Class 12 Biology" },
    { href: "/banks/cbse-12-maths", label: "CBSE Class 12 Maths" },
    { href: "/banks/cbse-12-economics", label: "CBSE Class 12 Economics" },
    { href: "/banks/cbse-12-accountancy", label: "CBSE Class 12 Accountancy" },
    { href: "/articles/cbse-sample-paper-2026-27-vs-previous-year-papers", label: "CBSE sample paper 2026-27 vs previous year papers" },
    { href: "/articles/cbse-class-12-physics-previous-year-questions-chapter-wise", label: "CBSE Class 12 Physics chapter-wise" },
  ],
  sources: [CBSE_DATE_SHEET, CBSE_HOME],
};

const CLASS_12_SQP: Article = {
  draft: false,
  slug: "cbse-class-12-sample-paper-marking-scheme-2026-27",
  title: "CBSE Class 12 Sample Paper and Marking Scheme 2026-27: Pattern for Every Subject",
  seoTitle: "CBSE Class 12 Sample Paper 2026-27 with Marking Scheme",
  description: "CBSE Class 12 sample paper 2026-27 with marking scheme links and the exact paper pattern for Maths, Physics, Chemistry, Biology, Economics and Accountancy.",
  eyebrow: "CBSE Class 12",
  answer: "CBSE's 2026-27 Class 12 sample papers and marking schemes are on cbseacademic.nic.in. Each says there is no change in the question paper design for 2026-27. Physics, Chemistry and Biology are 70-mark papers with 33 questions; Maths is 80 marks with 38; Economics and Accountancy are 80 marks with 34. Download the sample paper and its marking scheme together, and practise real board questions by chapter alongside them.",
  answerLink: { href: "/cbse", label: "Practise Class 12 PYQs by chapter" },
  publishedAt: "2026-12-01",
  updatedAt: "2026-12-01",
  readingMinutes: 8,
  sections: [
    {
      heading: "Where the official sample papers and marking schemes are",
      paragraphs: [
        "CBSE Academic lists every Class XII sample question paper (SQP) with its marking scheme on one page. These are the direct PDFs for the six subjects here, each pair opening at the official file.",
      ],
      links: [
        SQP_XII,
        PHYSICS_SQP, PHYSICS_MS,
        CHEMISTRY_SQP, CHEMISTRY_MS,
        BIOLOGY_SQP, BIOLOGY_MS,
        MATHS_XII_SQP, MATHS_XII_MS,
        ECONOMICS_SQP, ECONOMICS_MS,
        ACCOUNTANCY_SQP, ACCOUNTANCY_MS,
      ],
    },
    {
      heading: "Paper pattern by subject",
      paragraphs: [
        "All six papers are three hours, and the Physics, Chemistry and Maths papers say calculators are not allowed. The numbers below come from the instructions page of each 2026-27 sample paper.",
      ],
      bullets: [
        "Physics (042), 70 marks, 33 questions. Section A: 16 one-markers (12 MCQs, 4 assertion-reason). B: 5 two-markers. C: 7 three-markers. D: 2 case studies of 4 marks. E: 3 five-markers. Internal choice in 2 questions of B, 1 of C and all 3 in E.",
        "Chemistry (043), 70 marks, 33 questions. Same five-section layout: 16 one-mark MCQs, 5 two-markers, 7 three-markers, 2 case-based questions of 4 marks and 3 long answers of 5 marks, with internal choice. A separate question is provided for visually impaired candidates in place of questions with visual inputs.",
        "Biology (044), 70 marks, 33 questions. 16 questions of 1 mark, 5 of 2, 7 of 3, 2 case-based of 4 and 3 of 5. Internal choice in some questions, and neat labelled diagrams are expected wherever needed.",
        "Mathematics (041), 80 marks, 38 questions. Section A: 18 MCQs and 2 assertion-reason questions of 1 mark. B: 5 two-markers. C: 6 three-markers. D: 4 five-markers. E: 3 case studies of 4 marks. Internal choice in 2 questions of B, 3 of C, 2 of D and one sub-part in 2 of the case studies.",
        "Economics (030), 80 marks, 34 questions. Section A Macroeconomics and Section B Indian Economic Development, both compulsory. 20 MCQs of 1 mark, 4 three-markers (60 to 80 words), 6 four-markers (80 to 100 words) and 4 six-markers (100 to 150 words).",
        "Accountancy (055), 80 marks, 34 questions. Part A, Accounting for Partnership Firms and Companies (60 marks), is compulsory. Part B (20 marks) has two options, Analysis of Financial Statements or Computerised Accounting, and you attempt one. Internal choice in 2 three-mark, 2 four-mark and 2 six-mark questions.",
      ],
    },
    {
      heading: "What changed from last year",
      paragraphs: [
        "On the paper pattern, nothing. The 2026-27 papers for Physics, Chemistry, Biology and Maths open with the line that there is no change in the question paper design and assessment pattern for academic session 2026-27. The layouts above are the same as last year's, so the 2023 to 2026 board papers are still the right practice.",
        "What does change is the questions themselves: a new sample paper is a fresh set, so it's worth doing even if you've done last year's. And the marking schemes show the current wording and step splits CBSE expects.",
      ],
      links: [{ href: "/articles/cbse-sample-paper-2026-27-vs-previous-year-papers", label: "Sample paper vs previous year papers: how to use both" }],
    },
    {
      heading: "How to use the marking scheme",
      paragraphs: [
        "Treat the marking scheme as the teacher, not an answer key. After writing an answer, mark it line by line.",
        "Maths: the scheme labels its MCQ section as one mark each with no part marks, and splits longer answers into steps with marks against each. Write every step; a correct final line with a missing step can lose marks.",
        "Physics and Chemistry: the marking scheme gives the reasoning behind each MCQ answer, so read it even when you got the letter right. In numericals, show the formula, the substitution with units and the final value, and in written answers write one clear point per mark.",
        "Biology: look at which keywords the scheme expects in long answers, and draw neat labelled diagrams wherever the paper asks for them.",
        "Economics: marks are given in halves, as in the 2026-27 scheme, for each correct step or point. Match your word count to the question: three marks is 60 to 80 words, six marks 100 to 150.",
        "Accountancy: journal entries and ledger accounts are credited by individual entry or line, so set out every entry and account in full, in the proper format, instead of rushing to the total.",
      ],
      links: [MATHS_XII_MS, ECONOMICS_MS],
    },
    {
      heading: "Practise real PYQs by chapter",
      paragraphs: [
        "A sample paper is one paper. For volume, use previous year questions chapter by chapter. Our CBSE banks sort the 2023 to 2026 board questions by chapter, section and marks, each with CBSE's marking scheme, so you can drill, say, every five-mark Integrals question or every Human Reproduction diagram. You can self-mark, and print any selection as a worksheet. The 2023 questions are free.",
        "A good order: sit the sample paper once untimed to learn the layout, then work through chapter-wise PYQs, then use the sample paper again as a timed rehearsal in the last two weeks.",
      ],
      links: [
        { href: "/banks/cbse-12-physics", label: "Class 12 Physics PYQs" },
        { href: "/banks/cbse-12-chemistry", label: "Class 12 Chemistry PYQs" },
        { href: "/banks/cbse-12-biology", label: "Class 12 Biology PYQs" },
        { href: "/banks/cbse-12-maths", label: "Class 12 Maths PYQs" },
        { href: "/banks/cbse-12-economics", label: "Class 12 Economics PYQs" },
        { href: "/banks/cbse-12-accountancy", label: "Class 12 Accountancy PYQs" },
      ],
    },
  ],
  comparison: {
    caption: "CBSE Class 12 sample paper 2026-27: pattern and theory marks",
    headings: ["Subject", "Paper pattern (2026-27 sample paper)", "Theory marks"],
    rows: [
      { label: "Physics (042)", pastPaperPrep: "33 questions: 16 x 1, 5 x 2, 7 x 3, 2 case studies x 4, 3 x 5", competitor: "70" },
      { label: "Chemistry (043)", pastPaperPrep: "33 questions: 16 x 1, 5 x 2, 7 x 3, 2 case-based x 4, 3 x 5", competitor: "70" },
      { label: "Biology (044)", pastPaperPrep: "33 questions: 16 x 1, 5 x 2, 7 x 3, 2 case-based x 4, 3 x 5", competitor: "70" },
      { label: "Mathematics (041)", pastPaperPrep: "38 questions: 20 x 1, 5 x 2, 6 x 3, 4 x 5, 3 case studies x 4", competitor: "80" },
      { label: "Economics (030)", pastPaperPrep: "34 questions: 20 x 1, 4 x 3, 6 x 4, 4 x 6", competitor: "80" },
      { label: "Accountancy (055)", pastPaperPrep: "34 questions: Part A (60) plus one Part B option (20); 1, 3, 4 and 6-mark questions", competitor: "80" },
    ],
  },
  faqs: [
    { question: "Where can I download the CBSE Class 12 sample paper 2026-27?", answer: "From CBSE Academic, cbseacademic.nic.in, on the Class XII sample papers 2026-27 page. Each subject has a sample question paper PDF and a marking scheme PDF." },
    { question: "Has the CBSE Class 12 paper pattern changed for 2026-27?", answer: "No. The 2026-27 Physics, Chemistry, Biology and Maths sample papers state there is no change in the question paper design and assessment pattern." },
    { question: "How many marks is the Class 12 Physics, Chemistry and Biology theory paper?", answer: "70 marks in three hours, with 33 questions in five sections. Practicals are separate." },
    { question: "How is Class 12 Accountancy divided?", answer: "Part A (Partnership Firms and Companies) is compulsory. Part B has two options, Analysis of Financial Statements or Computerised Accounting, and you attempt one. The paper is 80 marks and 34 questions." },
    { question: "Should I solve the sample paper or previous year papers?", answer: "Both. The sample paper shows the layout and marking style; previous year questions give the volume. Do chapter-wise PYQs first, and the sample paper again as a timed paper near the exam." },
  ],
  relatedBanks: [
    { href: "/cbse", label: "CBSE previous year questions by chapter" },
    { href: "/banks/cbse-12-physics", label: "CBSE Class 12 Physics" },
    { href: "/banks/cbse-12-chemistry", label: "CBSE Class 12 Chemistry" },
    { href: "/banks/cbse-12-biology", label: "CBSE Class 12 Biology" },
    { href: "/banks/cbse-12-maths", label: "CBSE Class 12 Maths" },
    { href: "/banks/cbse-12-economics", label: "CBSE Class 12 Economics" },
    { href: "/banks/cbse-12-accountancy", label: "CBSE Class 12 Accountancy" },
    { href: "/articles/cbse-sample-paper-2026-27-vs-previous-year-papers", label: "CBSE sample paper 2026-27 vs previous year papers" },
    { href: "/articles/cbse-class-12-physics-previous-year-questions-chapter-wise", label: "CBSE Class 12 Physics chapter-wise" },
    { href: "/articles/cbse-date-sheet-2027-class-10-12", label: "CBSE date sheet 2027 for Class 10 and 12" },
  ],
  sources: [SQP_XII, PHYSICS_SQP, CHEMISTRY_SQP, BIOLOGY_SQP, MATHS_XII_SQP, ECONOMICS_SQP, ACCOUNTANCY_SQP, MATHS_XII_MS, ECONOMICS_MS],
};

const CLASS_10_SQP: Article = {
  draft: false,
  slug: "cbse-class-10-sample-paper-marking-scheme-2026-27",
  title: "CBSE Class 10 Sample Paper and Marking Scheme 2026-27: Maths Standard, Basic and Science",
  seoTitle: "CBSE Class 10 Sample Paper 2026-27 with Marking Scheme",
  description: "CBSE Class 10 sample paper 2026-27 with marking scheme links and the exact pattern for Maths Standard, Maths Basic and Science, plus how to practise PYQs.",
  eyebrow: "CBSE Class 10",
  answer: "CBSE's 2026-27 Class 10 sample papers and marking schemes for Maths Standard, Maths Basic and Science are on cbseacademic.nic.in. Maths Standard and Basic are 80 marks and 38 questions in five sections; Science is 80 marks and 39 questions in three subject sections (Biology, Chemistry, Physics). The Basic paper and Science paper both state there is no change in the paper design for 2026-27.",
  answerLink: { href: "/cbse", label: "Practise Class 10 PYQs by chapter" },
  publishedAt: "2026-12-01",
  updatedAt: "2026-12-01",
  readingMinutes: 7,
  sections: [
    {
      heading: "Where the official files are",
      paragraphs: [
        "CBSE Academic lists the Class X sample papers (SQP) and marking schemes together. These are the direct PDFs for the subjects we cover.",
      ],
      links: [SQP_X, MATHS_STD_SQP, MATHS_STD_MS, MATHS_BASIC_SQP, MATHS_BASIC_MS, SCIENCE_X_SQP, SCIENCE_X_MS],
    },
    {
      heading: "Maths Standard and Maths Basic: the pattern",
      paragraphs: [
        "The two papers have the same layout, both are 80 marks in three hours, and neither allows a calculator. Each has 38 questions, all compulsory, in five sections:",
      ],
      bullets: [
        "Section A: 20 one-mark questions. Questions 1 to 18 are MCQs, and 19 and 20 are assertion-reason.",
        "Section B: 5 very short answer questions of 2 marks.",
        "Section C: 6 short answer questions of 3 marks.",
        "Section D: 4 long answer questions of 5 marks.",
        "Section E: 3 case studies of 4 marks each, with sub-parts of 1, 1 and 2 marks.",
        "Internal choice: 2 questions in Section B, 2 in C and 2 in D, plus the 2-mark sub-part of each case study.",
      ],
      links: [{ href: "/articles/cbse-maths-standard-vs-basic", label: "Maths Standard vs Basic: what differs" }],
    },
    {
      heading: "Science: the pattern",
      paragraphs: [
        "Science (086) is 80 marks in three hours, with 39 questions in three sections by subject: Section A Biology (questions 1 to 16), Section B Chemistry (17 to 29) and Section C Physics (30 to 39). An internal choice is provided in some questions, and a separate question is given for visually impaired students where a question needs a picture.",
        "Counting the marks in the marking scheme, the 39 questions are 20 one-markers (MCQs and assertion-reason), 6 two-markers, 7 three-markers, 3 four-mark case-based questions and 3 five-mark long answers.",
      ],
    },
    {
      heading: "What changed from last year",
      paragraphs: [
        "Nothing in the design. The 2026-27 Maths Basic and Science sample papers open with the line that there is no change in the question paper design and assessment pattern for academic session 2026-27, and the Maths Standard paper follows the same layout as before. If you practised on last year's Standard and Basic papers, the format you saw is the format you'll sit.",
        "One scheme change is worth knowing about: CBSE has said the two-level Standard and Basic Maths scheme ends after 2026-27, so this year's Class 10 cohort is the last to choose.",
      ],
    },
    {
      heading: "How to use the marking scheme",
      paragraphs: [
        "Maths: MCQs are one mark each. Longer answers are split into steps in the scheme, so write each step and keep the working in order. The Basic and Standard schemes differ because the questions differ; always use the scheme that matches your paper.",
        "Science: the scheme lists the points that earn each half or full mark, with 'any two' style choices for examples, and often an alternative for the internal-choice option. Biology answers need the right keywords and labelled diagrams, Chemistry answers need balanced equations and named products, and Physics numericals need formula, substitution and unit.",
        "Mark your own answers in a different colour pen. Total the marks you lost by type, such as missing steps, missing units or a wrong keyword, and fix the biggest type first.",
      ],
    },
    {
      heading: "Practise real PYQs by chapter",
      paragraphs: [
        "The sample paper is one set of 38 or 39 questions. Chapter-wise previous year questions show how each chapter is actually examined. Our CBSE Class 10 banks hold the 2023 to 2026 board questions, with Standard and Basic separated in Maths and Biology, Chemistry and Physics tabs in Science. Each has CBSE's marking scheme, self-marking, and a print-as-worksheet option. The 2023 questions are free.",
        "Do the sample paper untimed first, chapter-wise PYQs through the year, and the sample paper again, timed, in your last week. Maths is on 17 February and Science on 22 February, so leave yourself time for a full timed paper in each.",
      ],
      links: [
        { href: "/banks/cbse-10-maths", label: "Class 10 Maths PYQs" },
        { href: "/banks/cbse-10-science", label: "Class 10 Science PYQs" },
        { href: "/articles/cbse-class-10-maths-previous-year-questions-chapter-wise", label: "Class 10 Maths chapter-wise guide" },
        { href: "/articles/cbse-class-10-science-previous-year-questions-chapter-wise", label: "Class 10 Science chapter-wise guide" },
      ],
    },
  ],
  comparison: {
    caption: "CBSE Class 10 sample paper 2026-27: pattern and marks",
    headings: ["Subject", "Paper pattern (2026-27 sample paper)", "Theory marks"],
    rows: [
      { label: "Maths Standard (041)", pastPaperPrep: "38 questions: 20 x 1, 5 x 2, 6 x 3, 4 x 5, 3 case studies x 4", competitor: "80" },
      { label: "Maths Basic (241)", pastPaperPrep: "38 questions: 20 x 1, 5 x 2, 6 x 3, 4 x 5, 3 case studies x 4", competitor: "80" },
      { label: "Science (086)", pastPaperPrep: "39 questions in 3 sections (Biology, Chemistry, Physics): 20 x 1, 6 x 2, 7 x 3, 3 x 4, 3 x 5", competitor: "80" },
    ],
  },
  faqs: [
    { question: "Where can I download the CBSE Class 10 sample paper 2026-27?", answer: "From CBSE Academic, cbseacademic.nic.in, on the Class X sample papers 2026-27 page. Each subject has a sample paper PDF and a marking scheme PDF." },
    { question: "How many questions are in the Class 10 Maths sample paper 2026-27?", answer: "38 in both Standard and Basic: 20 one-markers, 5 two-markers, 6 three-markers, 4 five-markers and 3 case studies of 4 marks." },
    { question: "How is the Class 10 Science paper divided in 2026-27?", answer: "Into three sections by subject. Section A is Biology, Section B is Chemistry and Section C is Physics, with 39 questions and 80 marks in total." },
    { question: "Is the Class 10 paper pattern the same as last year?", answer: "Yes. The 2026-27 sample papers state there is no change in the question paper design and assessment pattern." },
    { question: "Can I use a calculator in Class 10 Maths?", answer: "No. Both the Standard and Basic 2026-27 sample papers state that calculators are not allowed." },
  ],
  relatedBanks: [
    { href: "/cbse", label: "CBSE previous year questions by chapter" },
    { href: "/banks/cbse-10-maths", label: "CBSE Class 10 Maths" },
    { href: "/banks/cbse-10-science", label: "CBSE Class 10 Science" },
    { href: "/articles/cbse-sample-paper-2026-27-vs-previous-year-papers", label: "CBSE sample paper 2026-27 vs previous year papers" },
    { href: "/articles/cbse-maths-standard-vs-basic", label: "CBSE Maths Standard vs Basic" },
    { href: "/articles/cbse-date-sheet-2027-class-10-12", label: "CBSE date sheet 2027 for Class 10 and 12" },
  ],
  sources: [SQP_X, MATHS_STD_SQP, MATHS_BASIC_SQP, SCIENCE_X_SQP, MATHS_STD_MS, MATHS_BASIC_MS, SCIENCE_X_MS],
};

export const CBSE_EXAM_SEASON_GUIDES: readonly Article[] = [DATE_SHEET, CLASS_12_SQP, CLASS_10_SQP];
