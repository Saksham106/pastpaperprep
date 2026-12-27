import type { Article } from "@/lib/articles";
import { getCatalogBanksForDisplay } from "@/lib/catalog";

/**
 * Articles picked from the weekly rival watch (docs/audits/rival-watch/reports/2026-12-14.md and 2026-12-21.md).
 *
 * Demand (Google autocomplete, 26 December 2026): "ib new syllabus 2027" completes to psychology, math and computer
 * science; "ib math new syllabus 2027", "ib math aa new syllabus", "when will ib math syllabus change" and "ib history new
 * syllabus" all complete. "sortmyprep" completes to "is sortmyprep free" and "sort my prep pricing". Rivals published
 * syllabus explainers this month (IB Math Revision, RevisionDojo) and we had none.
 *
 * Facts:
 * - Psychology, Computer Science and History dates, papers, marks and weightings come from the IB subject guides
 *   (first assessment 2027 / 2027 / 2028), read 26 December 2026 from the copies our bank and notes builds pinned
 *   (ibo.org blocks scripted requests; the ibo.org URLs below are the official locations).
 * - Maths AA/AI 2029: the new guide is not published yet (due February 2027). Dates and the removed topics are reported
 *   from the IB's curriculum review by independent sites; only facts two sources agree on are stated plainly, and the IA
 *   change is flagged as reported. Re-read the guide once it is out and update this page.
 * - SortMyPrep: its home page, FAQ and study-resource pages, read 26 December 2026. It publishes no prices.
 */

const ib = getCatalogBanksForDisplay().filter((bank) => bank.qualification === "IB Diploma");
const fmt = (value: number) => value.toLocaleString("en-US");
const countFor = (slugs: readonly string[]) => fmt(ib.filter((bank) => slugs.includes(bank.slug)).reduce((sum, bank) => sum + bank.questionCount, 0));
const PSYCH = countFor(["ib-psychology-hl", "ib-psychology-sl"]);
const CS = countFor(["ib-computer-science-hl", "ib-computer-science-sl"]);
const HISTORY = countFor(["ib-history-hl", "ib-history-sl"]);
const ALL_QUESTIONS = fmt(getCatalogBanksForDisplay().reduce((sum, bank) => sum + bank.questionCount, 0));

const IB = {
  updates: { href: "https://www.ibo.org/university-admission/latest-curriculum-updates/", label: "IB: latest curriculum updates (index of subject changes)" },
  psychGuide: { href: "https://ibo.org/globalassets/new-structure/university-admission/pdfs/subject-guides/psychology-first-assessment-2027-guide-sbs.pdf", label: "IB: Psychology guide, first assessment 2027" },
  psychUpdates: { href: "https://www.ibo.org/university-admission/latest-curriculum-updates/psychology-updates/", label: "IB: Psychology updates" },
  csBrief: { href: "https://www.ibo.org/globalassets/new-structure/university-admission/pdfs/dp_comp_sci_subjectbrief_en.pdf", label: "IB: Computer science subject brief (guide first assessed 2027)" },
  historyUpdates: { href: "https://www.ibo.org/university-admission/latest-curriculum-updates/history-updates/", label: "IB: History updates (guide first assessed 2028)" },
  aaUpdates: { href: "https://www.ibo.org/university-admission/latest-curriculum-updates/dp-mathematics-analysis-and-approaches-updates/", label: "IB: Maths AA curriculum update (first assessment 2029)" },
};
const SECONDARY = {
  ibmr: { href: "https://ibmathrevision.com/ib-maths-new-syllabus-2029", label: "IB Math Revision (independent): IB Maths new syllabus 2029, checked against the IB's review reports on 13 December 2026" },
  moyAa: { href: "https://www.moymath.com/2026/05/ib-mathematics-aa-2027-curriculum.html", label: "Moymath (independent): IB Maths AA 2027 curriculum changes" },
  moyAi: { href: "https://www.moymath.com/2026/05/ib-mathematics-applications-and.html", label: "Moymath (independent): IB Maths AI 2027 curriculum changes" },
  harland: { href: "https://harland.com.tw/harland-review/ib-curriculum-changes-2027/", label: "Harland (independent): IB curriculum changes by subject, September 2026" },
};
const SMP = {
  home: { href: "https://sortmyprep.com/", label: "SortMyPrep: home page (subjects and features), read 26 December 2026" },
  faq: { href: "https://sortmyprep.com/faq", label: "SortMyPrep: FAQ, read 26 December 2026" },
  igcse: { href: "https://sortmyprep.com/igcse", label: "SortMyPrep: IGCSE study resources" },
  ibdp: { href: "https://sortmyprep.com/ibdp", label: "SortMyPrep: IB Diploma study resources" },
};

/* ------------------------------------------------------------------ */
/* IB new syllabus 2027: the hub                                        */
/* ------------------------------------------------------------------ */

const IB_NEW_SYLLABUS: Article = {
  draft: false,
  slug: "ib-new-syllabus-2027",
  title: "IB New Syllabus 2027: Which Subjects Change, When, and Do Old Past Papers Still Help?",
  seoTitle: "IB New Syllabus 2027: Psychology, CS, History, Maths",
  description: "New IB syllabus dates: Psychology and Computer Science from May 2027, History from May 2028, Maths AA and AI from May 2029. What changes, and how to use old papers.",
  eyebrow: "IB syllabus changes",
  answer: "Four IB subjects have a new guide close to exam time. Psychology and Computer Science are examined on new guides for the first time in May 2027. History follows in May 2028, and Maths AA and AI in May 2029. Your syllabus depends on your exam session, not your start date. Old past papers still help with every one of them, as long as you know which questions still fit.",
  answerLink: { href: "/ib", label: "IB question banks by topic" },
  publishedAt: "2026-12-26",
  updatedAt: "2026-12-26",
  readingMinutes: 8,
  comparison: {
    caption: "IB Diploma subjects with a new guide, from the IB's guides and updates (read 26 December 2026)",
    headings: ["Subject", "First exams on the new guide", "Who sits the old course"],
    rows: [
      { label: "Psychology", pastPaperPrep: "May 2027 (taught from August 2025)", competitor: "Nobody from May 2027" },
      { label: "Computer Science", pastPaperPrep: "May 2027 (taught from August 2025)", competitor: "Nobody from May 2027" },
      { label: "History", pastPaperPrep: "May 2028 (taught from August 2026)", competitor: "May and November 2027 candidates" },
      { label: "Maths AA and AI", pastPaperPrep: "May 2029 (taught from August 2027)", competitor: "Every session up to November 2028" },
    ],
  },
  sections: [
    {
      heading: "First, find your syllabus",
      paragraphs: [
        "The IB changes subjects one at a time, on a cycle of about seven years. What matters is your exam session. If you sit your exams in May 2027, you are on the new Psychology and Computer Science guides, but the old History and Maths ones. If you sit in May 2029, every subject on this page is new for you.",
        "If you are unsure, the first page of your subject guide says \"First assessment\" and a year. Your teacher will have it, and so will the IB's curriculum updates page.",
      ],
      links: [IB.updates],
    },
    {
      heading: "Psychology: new from May 2027",
      paragraphs: [
        "The old core-and-options course is gone. The new course is built from concepts (bias, causality, change, measurement, perspective and responsibility), content (the biological, cognitive and sociocultural approaches and research methodology) and four contexts: health and well-being, human development, human relationships, and learning and cognition.",
        "Paper 1 (1 hour 30 minutes, 35 marks) has short answers on content, short answers applying it to an unseen situation, and one concept-based essay. Paper 2 (1 hour 30 minutes, 35 marks) asks about your class practicals and an unseen study. HL adds Paper 3 (1 hour 45 minutes, 30 marks), four questions on research data. The IA is now a research proposal (24 marks): you design a study rather than run one. It is worth 30% at SL and 20% at HL.",
        `Old papers still help. The approaches, studies and research methods carry over, so SAQs and ERQs from 2019 to 2026 are good practice for Paper 1 sections A and C and for Paper 3's data questions. Our IB Psychology banks hold ${PSYCH} real questions from those papers, sorted onto the new guide's concepts and contexts where they fit and labelled as earlier syllabus where they don't.`,
      ],
      links: [IB.psychGuide, { href: "/banks/ib-psychology-hl", label: "IB Psychology HL past papers by topic" }, { href: "/banks/ib-psychology-sl", label: "IB Psychology SL past papers by topic" }],
    },
    {
      heading: "Computer Science: new from May 2027",
      paragraphs: [
        "The new course has two themes. Theme A, concepts of computer science, covers computer fundamentals, networks, databases and machine learning. Theme B, computational thinking and problem-solving, covers programming, object-oriented programming and, at HL only, abstract data types. The four options and Paper 3 are gone.",
        "Paper 1 tests theme A and now includes the pre-seen case study at SL as well as HL. Paper 2 tests theme B. At SL each paper is 1 hour 15 minutes and 50 marks; at HL each is 2 hours and 80 marks. The IA, a computational solution marked out of 30, takes 35 hours and is worth 30% at SL and 20% at HL.",
        `Networks, databases, programming and OOP questions from the old papers are still useful. Our IB Computer Science banks hold ${CS} real questions from 2019 to 2026, mapped onto the new guide where they fit cleanly and labelled with their old topic where they don't, so you can skip what the new course dropped.`,
      ],
      links: [IB.csBrief, { href: "/banks/ib-computer-science-hl", label: "IB Computer Science HL past papers by topic" }, { href: "/articles/best-ib-computer-science-resources", label: "Best IB Computer Science resources" }],
    },
    {
      heading: "History: new from May 2028",
      paragraphs: [
        "If you sit History in 2027, nothing changes for you. From May 2028, prescribed subjects become five focused studies (such as climate and innovation, or protest and change), and world history topics become four thematic studies: conflict, innovation and transformation, authoritarian rule, and popular movements. HL keeps a regional study, with two studies chosen from twelve in one region.",
        "Paper 1 (1 hour 15 minutes, 24 marks) stays source-based. Paper 2 (1 hour 45 minutes, 25 marks) gains a section on historical concepts, and each thematic question has a short part and an essay part. HL Paper 3 (2 hours, 30 marks) drops to two essays. The historical investigation stays at 24 marks.",
        `Essay practice transfers well, especially for Paper 3 and the thematic studies. Our IB History banks hold ${HISTORY} real questions from 2017 to 2026, sorted by the current guide's topics, which is the right setup for 2027 candidates.`,
      ],
      links: [IB.historyUpdates, { href: "/banks/ib-history-hl", label: "IB History HL past papers by topic" }, { href: "/banks/ib-history-sl", label: "IB History SL past papers by topic" }],
    },
    {
      heading: "Maths AA and AI: new from May 2029",
      paragraphs: [
        "Maths changes last. The new guides are due in February 2027 for teaching from August 2027, with first exams in May 2029. Everyone who sits Maths up to November 2028 stays on the current course. The change mostly trims content rather than adding it: financial applications and bivariate data leave AA, and topics such as complex numbers and the Poisson distribution leave AI HL. Papers get slightly shorter.",
      ],
      links: [{ href: "/articles/ib-maths-new-syllabus-2029", label: "IB Maths new syllabus 2029: every reported change" }, IB.aaUpdates],
    },
    {
      heading: "Other subjects",
      paragraphs: [
        "Independent summaries of the IB's updates list Design Technology, Visual Arts and the Extended Essay as also first assessed in May 2027, and Language B, Language ab initio and Dance in May 2029. The sciences (Biology, Chemistry, Physics) changed in 2025 and are not due again for several years. Economics and Business Management have no new guide announced for 2027 or 2028.",
      ],
      links: [SECONDARY.harland, { href: "/articles/ib-extended-essay-guide-2027", label: "Extended Essay 2027 guide" }],
    },
    {
      heading: "How to use old past papers on a new syllabus",
      paragraphs: [],
      bullets: [
        "Check each question against your new guide. If the topic is still there, it is good practice, even if the paper layout has changed.",
        "Skip removed topics, but don't throw out a whole paper because one question is out of date.",
        "Practise the new formats with the IB's specimen papers, which your teacher can get from the IB's resource centre.",
        "Use the markscheme to learn how marks are given. Command terms and mark allocation change much less than topic lists.",
      ],
    },
  ],
  faqs: [
    { question: "Is there a new IB syllabus in 2027?", answer: "For some subjects. Psychology, Computer Science, Design Technology, Visual Arts and the Extended Essay are examined on new guides from May 2027. History follows in May 2028 and Maths AA and AI in May 2029. Most other subjects are unchanged for 2027." },
    { question: "When does the IB Maths syllabus change?", answer: "New Maths AA and AI guides are taught from August 2027 and examined from May 2029. Exams up to November 2028 use the current course." },
    { question: "Are old IB Psychology past papers still useful for 2027?", answer: "Yes. The approaches, studies and research methods carry over, so old SAQs, ERQs and Paper 3 questions are good practice. The paper layout and the IA are new, so use the specimen papers for format." },
    { question: "Does IB Computer Science still have Paper 3?", answer: "No. From May 2027 there are two papers. The case study moves into Paper 1, and SL students now study it too." },
    { question: "I sit History in May 2027. Which syllabus am I on?", answer: "The current one. The new History guide is first examined in May 2028." },
  ],
  relatedBanks: [
    { href: "/banks/ib-psychology-hl", label: "IB Psychology HL" },
    { href: "/banks/ib-computer-science-hl", label: "IB Computer Science HL" },
    { href: "/banks/ib-history-hl", label: "IB History HL" },
    { href: "/banks/ib-hl", label: "IB Maths AA HL" },
    { href: "/ib", label: "All IB question banks" },
  ],
  sources: [IB.updates, IB.psychGuide, IB.psychUpdates, IB.csBrief, IB.historyUpdates, IB.aaUpdates, SECONDARY.harland],
};

/* ------------------------------------------------------------------ */
/* IB Maths new syllabus 2029                                           */
/* ------------------------------------------------------------------ */

const IB_MATHS_2029: Article = {
  draft: false,
  slug: "ib-maths-new-syllabus-2029",
  title: "IB Maths New Syllabus 2029: What Changes in AA and AI, and Who It Affects",
  seoTitle: "IB Maths New Syllabus (2027 Teaching, 2029 Exams)",
  description: "New IB Maths AA and AI courses start in August 2027, with first exams in May 2029. What leaves each course, how papers change, and why 2027–28 candidates are unaffected.",
  eyebrow: "IB Maths syllabus change",
  answer: "The IB's revised Maths AA and AI courses are taught from August 2027 and examined from May 2029. Anyone sitting Maths up to November 2028 stays on the current syllabus, so every current past paper still applies. The new courses mostly remove topics rather than add them. Financial applications and bivariate data leave AA, several statistics and complex-number topics leave AI HL, and papers lose a few marks. The official guide is due in February 2027.",
  answerLink: { href: "/articles/ib-math-past-papers-by-topic", label: "IB Maths past papers by topic" },
  publishedAt: "2026-12-26",
  updatedAt: "2026-12-26",
  readingMinutes: 7,
  comparison: {
    caption: "IB Maths exam papers: current course vs the course first examined in May 2029 (as reported from the IB's curriculum review)",
    headings: ["Paper", "Now", "From May 2029"],
    rows: [
      { label: "SL Papers 1 and 2", pastPaperPrep: "80 marks each", competitor: "75 marks each" },
      { label: "HL Papers 1 and 2", pastPaperPrep: "110 marks each", competitor: "100 marks each" },
      { label: "HL Paper 3", pastPaperPrep: "55 marks, 1 hour 15 minutes", competitor: "50 marks, 1 hour" },
      { label: "Internal assessment", pastPaperPrep: "Mathematical exploration, 20 marks, separate SL and HL criteria", competitor: "Still an exploration out of 20; SL and HL to share new criteria" },
    ],
  },
  sections: [
    {
      heading: "Does this affect you?",
      paragraphs: [
        "Only if your Maths exam is in May 2029 or later. The timeline the IB has given schools is: new guides, specimen papers and formula booklets published in February 2027, first teaching in August 2027, first exams in May 2029. The current course is examined for the last time in November 2028.",
        "So if you started the Diploma in August 2025 or August 2026, you are on the current course. Every AA and AI past paper since 2021 is written for it, and that stays true until your exams.",
      ],
      links: [IB.aaUpdates],
    },
    {
      heading: "What leaves Maths AA",
      paragraphs: [
        "Two independent summaries of the IB's review agree on these removals:",
      ],
      bullets: [
        "AA SL: financial applications and bivariate data (correlation and regression).",
        "AA HL: financial applications, bivariate data, proof by counterexample and Euler's method for differential equations.",
      ],
      links: [SECONDARY.moyAa, SECONDARY.ibmr],
    },
    {
      heading: "What leaves Maths AI",
      paragraphs: [
        "AI loses more, especially at HL. Reported removals include:",
      ],
      bullets: [
        "AI SL: logarithms and the trapezoidal rule.",
        "AI HL: complex numbers, the vector product, the Poisson distribution, hypothesis tests for a normal mean and a Poisson mean, and the test for the correlation coefficient.",
      ],
      links: [SECONDARY.moyAi, SECONDARY.ibmr],
    },
    {
      heading: "Smaller changes still to confirm",
      paragraphs: [
        "IB Math Revision, which says it checked the IB's review reports, lists further trims, such as sigma notation, variance and sampling techniques at AA SL, and three-figure bearings in several courses. It also says AI HL gains one item, the trace of a matrix. Not every summary agrees on these details yet, so treat them as likely and check the guide when it comes out in February 2027.",
        "The IA stays an exploration marked out of 20. The IB's update says SL and HL will share one set of criteria, reported as four criteria in place of today's five. The exact criteria and word limit come with the guide.",
      ],
      links: [SECONDARY.ibmr, { href: "/articles/ib-math-ia-topics-and-criteria", label: "Math IA guide (current criteria)" }],
    },
    {
      heading: "If you sit Maths in 2029: are old past papers still useful?",
      paragraphs: [
        "Yes, very. Nothing new is being added to AA, so almost every AA question from the current papers is still on your syllabus. Skip financial maths and regression questions and you can use the rest as they are. For AI HL, skip complex numbers, Poisson and the removed hypothesis tests. Mark totals per paper drop a little, but question styles and the markscheme approach stay the same.",
        "Our IB Maths banks let you filter by topic, so you can leave out a removed topic in one click and practise the rest.",
      ],
      links: [
        { href: "/banks/ib-hl", label: "IB Maths AA HL by topic" },
        { href: "/banks/ib-sl", label: "IB Maths AA SL by topic" },
        { href: "/banks/ib-ai-hl", label: "IB Maths AI HL by topic" },
        { href: "/banks/ib-ai-sl", label: "IB Maths AI SL by topic" },
      ],
    },
    {
      heading: "Choosing between AA and AI for the new course",
      paragraphs: [
        "If you are picking courses for August 2027, the choice works the same way as before: AA leans towards algebra, proof and calculus, and AI towards modelling, statistics and technology. AI HL loses more content in the new course, so its gap with AA HL in statistics narrows a little.",
      ],
      links: [{ href: "/articles/ib-maths-aa-vs-ai", label: "IB Maths AA vs AI: how to choose" }, { href: "/articles/ib-new-syllabus-2027", label: "Every IB subject changing in 2027–2029" }],
    },
  ],
  faqs: [
    { question: "When does the new IB Maths syllabus start?", answer: "First teaching is August 2027 and first exams are May 2029. The guide itself is due in February 2027." },
    { question: "Is the IB Maths syllabus changing in 2027?", answer: "Teaching of the new courses starts in 2027, but exams in 2027 and 2028 still use the current syllabus. The first exams on the new courses are in May 2029." },
    { question: "What topics are removed from IB Maths AA?", answer: "Financial applications and bivariate data at SL and HL, plus proof by counterexample and Euler's method at HL, according to independent summaries of the IB's review. The official guide is due in February 2027." },
    { question: "Are new topics added to IB Maths?", answer: "No new topics are reported for AA or AI SL. AI HL is reported to gain the trace of a matrix." },
    { question: "Can I use current past papers for the 2029 course?", answer: "Yes. Most questions stay on the syllabus. Skip the removed topics and use the specimen papers for the new mark totals." },
  ],
  relatedBanks: [
    { href: "/banks/ib-hl", label: "IB Maths AA HL" },
    { href: "/banks/ib-sl", label: "IB Maths AA SL" },
    { href: "/banks/ib-ai-hl", label: "IB Maths AI HL" },
    { href: "/banks/ib-ai-sl", label: "IB Maths AI SL" },
  ],
  sources: [IB.aaUpdates, SECONDARY.moyAa, SECONDARY.moyAi, SECONDARY.ibmr],
};

/* ------------------------------------------------------------------ */
/* PastPaperPrep vs SortMyPrep                                          */
/* ------------------------------------------------------------------ */

const VS_SORTMYPREP: Article = {
  draft: false,
  slug: "pastpaperprep-vs-sortmyprep",
  title: "SortMyPrep Review: Is It Free, and How Does It Compare to PastPaperPrep?",
  seoTitle: "SortMyPrep Review: Is It Free? vs PastPaperPrep",
  description: "SortMyPrep is an AI exam-prep site for IGCSE, A Level and IB. What it offers, whether it is free, and how it compares with PastPaperPrep, checked 26 December 2026.",
  eyebrow: "PastPaperPrep vs SortMyPrep",
  answer: "SortMyPrep is a newer AI exam-prep platform for Cambridge IGCSE, AS and A Level, and the IB Diploma. It offers topic-wise questions, an AI tutor called sorty, photo marking of handwritten answers and an exam builder. Sign-up is free with no card, but on 26 December 2026 it published no prices. PastPaperPrep focuses on real past-paper questions sorted by topic with the official mark schemes. Whole papers are free and the topic banks cost from $6 a month.",
  answerLink: { href: "/past-papers", label: "Free past papers and mark schemes" },
  publishedAt: "2026-12-26",
  updatedAt: "2026-12-26",
  readingMinutes: 5,
  comparison: {
    caption: "PastPaperPrep vs SortMyPrep, checked 26 December 2026",
    headings: ["Feature", "PastPaperPrep", "SortMyPrep"],
    rows: [
      { label: "Boards", pastPaperPrep: "Cambridge IGCSE and A Level, IB Diploma, CBSE", competitor: "Cambridge IGCSE and AS & A Level, IB Diploma" },
      { label: "Questions", pastPaperPrep: `${ALL_QUESTIONS} real past-paper questions with official mark schemes`, competitor: "Real past-paper questions (IGCSE) and its own exam-style questions (IB), with its own step-by-step solutions" },
      { label: "Free", pastPaperPrep: "Whole past papers with mark schemes, no sign-up; free years in every bank", competitor: "Free sign-up, no card; free topic notes" },
      { label: "Price", pastPaperPrep: "$6 a month one subject; $25 every bank; exam pass paid once", competitor: "No prices published" },
      { label: "AI help", pastPaperPrep: "Pepper: hints, explanations and photo marking against the mark scheme", competitor: "sorty: voice tutor, screen sharing and photo marking" },
      { label: "Worksheets", pastPaperPrep: "Topic worksheets as PDFs with mark schemes", competitor: "Exam builder by topic, difficulty and length" },
    ],
  },
  sections: [
    {
      heading: "What SortMyPrep offers",
      paragraphs: [
        "SortMyPrep calls itself an AI-powered exam-prep platform for IGCSE, AS and A Level, and IB Diploma students. Its FAQ says it covers 39 subjects. On 26 December 2026 its home page marked nine IGCSE subjects as live, including Maths 0580, Additional Maths 0606, Biology 0610, Chemistry 0620, Physics 0625 and Economics 0455. It also had free topic notes for several A Level and IB subjects.",
        "The main features are topic-wise questions and full practice papers with its own step-by-step \"Sorted Solutions\". There is an AI tutor, sorty, that you can talk to by voice and share your screen with. It can mark a photo of your handwritten answer, shows a predicted grade and weak topics, and has an exam builder for custom worksheets.",
      ],
      links: [SMP.home, SMP.faq],
    },
    {
      heading: "Is SortMyPrep free?",
      paragraphs: [
        "You can register for free without a card, and its notes pages are open to read. It had no pricing page on 26 December 2026, so it isn't clear what stays free after sign-up or what a paid plan costs. Check inside the app before you rely on it for a whole subject.",
      ],
    },
    {
      heading: "Real questions vs written questions",
      paragraphs: [
        "SortMyPrep's IGCSE pages describe real past-paper questions organised by syllabus topic. Its IB pages describe exam-style practice questions with markschemes and explanations from SortMyPrep. Both can be useful. Just know which one you are answering: only real past-paper questions show you the board's exact wording and how its examiners split the marks.",
        `PastPaperPrep only uses real questions. ${ALL_QUESTIONS} of them are cut from official papers across Cambridge IGCSE, A Level, IB and CBSE. Each one sits with the official mark scheme, and many have worked explanations too.`,
      ],
      links: [{ href: "/past-papers", label: "Browse free whole past papers" }],
    },
    {
      heading: "Where the two overlap",
      paragraphs: [
        "Both sites sort questions by topic, both let you mark a photo of your working with AI, and both build worksheets. For the IGCSE subjects both cover (Maths, Additional Maths, the sciences and Economics), the choice comes down to price, which you can see upfront on our pricing page, and whether you want our official mark schemes or SortMyPrep's own solutions.",
        "PastPaperPrep also covers subjects SortMyPrep doesn't list as live yet: Cambridge A Level Maths, Further Maths, Physics, Chemistry, Biology, Economics and Computer Science, a wide range of IB subjects, and CBSE Class 10 and 12.",
      ],
      links: [{ href: "/cambridge-igcse", label: "IGCSE question banks" }, { href: "/cambridge-a-level", label: "A Level question banks" }, { href: "/ib", label: "IB question banks" }, { href: "/pricing", label: "PastPaperPrep pricing" }],
    },
    {
      heading: "Which should you use?",
      paragraphs: [],
      bullets: [
        "Try SortMyPrep if you want a voice AI tutor and are happy to sign up before seeing a price.",
        "Use PastPaperPrep if you want real past-paper questions by topic with official mark schemes, free whole papers, and clear prices from $6 a month.",
        "You can use both: the free parts of each cost nothing.",
      ],
    },
  ],
  faqs: [
    { question: "Is SortMyPrep free?", answer: "Sign-up is free and needs no card, and its topic notes are free to read. It published no prices on 26 December 2026, so check what is included after you register." },
    { question: "What does SortMyPrep cover?", answer: "Cambridge IGCSE, AS and A Level, and the IB Diploma. Its FAQ says 39 subjects; its home page marked nine IGCSE subjects as live on 26 December 2026." },
    { question: "Does SortMyPrep use real past papers?", answer: "Its IGCSE pages describe real past-paper questions by topic. Its IB pages describe exam-style questions with its own markschemes and explanations." },
    { question: "How much does PastPaperPrep cost?", answer: "Whole past papers are free with no sign-up. Topic banks cost $6 a month for one subject, from $10 a month for two to five, $25 a month for every bank, or one exam pass paid once until your exams." },
  ],
  relatedBanks: [
    { href: "/banks/igcse", label: "IGCSE Maths 0580 by topic" },
    { href: "/banks/igcse-chemistry-0620", label: "IGCSE Chemistry 0620 by topic" },
    { href: "/banks/igcse-physics-0625", label: "IGCSE Physics 0625 by topic" },
    { href: "/pricing", label: "PastPaperPrep pricing" },
  ],
  sources: [SMP.home, SMP.faq, SMP.igcse, SMP.ibdp],
};

export const RIVAL_WATCH_2026_12_26: readonly Article[] = [IB_NEW_SYLLABUS, IB_MATHS_2029, VS_SORTMYPREP];
