import type { Article, ArticleSection } from "@/lib/articles";

/**
 * "Best revision websites" and comparison guides added 2026-12-01. Competitor facts (prices, free tiers,
 * coverage) were read from the competitors' own pages on 2026-11-30:
 * - Pastopic: pastopic.com home, /about, /packs, /topicals and the 0610, 0620 and 0625 subject pages.
 * - Save My Exams: savemyexams.com/join (plan prices in its structured data, FAQ text) and its IGCSE Biology CIE page.
 * - Physics & Maths Tutor: physicsandmathstutor.com home, IGCSE CIE revision pages, Chemistry Stoichiometry page.
 * - Cognito: cognito.org FAQ and its "new GCSE science courses" blog post.
 * - Revizona: revizona.com home and /pricing. ZNotes: znotes.org home. PapaCambridge: pastpapers.papacambridge.com.
 * - Cambridge International: the IGCSE Physics 0625 qualification page.
 * Prices that were not on the pages fetched (Cognito Pro, ZNotes Boost, PapaCambridge Premium) are not quoted.
 *
 * IB Maths facts come from the IB guides (Mathematics: analysis and approaches and applications and interpretation,
 * first assessment 2021), read from local copies of the official PDFs. University requirements come from the
 * University of Cambridge accepted-qualifications page and the LSE undergraduate entry requirements page.
 * PastPaperPrep question counts and free years come from the live bank pages on 2026-11-30.
 */

const CHECKED = "checked 30 November 2026";

const SOURCE_PASTOPIC = { href: "https://pastopic.com/about", label: "Pastopic: about, what is free and how it works" };
const SOURCE_PASTOPIC_PACKS = { href: "https://pastopic.com/packs", label: "Pastopic: Exam Packs" };
const SOURCE_SME = { href: "https://www.savemyexams.com/join/", label: "Save My Exams: membership and pricing" };
const SOURCE_PMT = { href: "https://www.physicsandmathstutor.com/", label: "Physics & Maths Tutor" };
const SOURCE_COGNITO = { href: "https://cognito.org/faq", label: "Cognito: FAQ (what is free and Pro)" };
const SOURCE_REVIZONA = { href: "https://revizona.com/pricing", label: "Revizona: pricing" };
const SOURCE_ZNOTES = { href: "https://znotes.org/", label: "ZNotes" };
const SOURCE_PAPACAMBRIDGE = { href: "https://pastpapers.papacambridge.com/", label: "PapaCambridge: past papers" };
const SOURCE_0610 = { href: "https://www.cambridgeinternational.org/programmes-and-qualifications/cambridge-igcse-biology-0610/", label: "Cambridge International: IGCSE Biology 0610" };
const SOURCE_0620 = { href: "https://www.cambridgeinternational.org/programmes-and-qualifications/cambridge-igcse-chemistry-0620/", label: "Cambridge International: IGCSE Chemistry 0620" };
const SOURCE_0625 = { href: "https://www.cambridgeinternational.org/programmes-and-qualifications/cambridge-igcse-physics-0625/", label: "Cambridge International: IGCSE Physics 0625" };

const PRICING_SECTION = (subject: string): ArticleSection => ({
  heading: `What PastPaperPrep costs for ${subject}`,
  paragraphs: [
    "One bank is $6 a month, multi-bank plans start at $10 a month, and All Access is $25 a month. Cancel any time.",
    `Whole ${subject} past papers with mark schemes are free with no account. The topic bank is free for the oldest exam years (2019 to 2021); 2022 to 2026 papers need a plan.`,
  ],
  links: [{ href: "/pricing", label: "PastPaperPrep pricing" }],
});

const SAVE_MY_EXAMS_PRICES =
  "Save My Exams lists Essential at $8 a month billed $96 a year, $16 a month billed $48 every three months, or $40 for a single month. Premium is $16 a month billed $192 a year (with a 7-day free trial), $32 a month billed $96 every three months, or $80 for a single month. Those are the US dollar prices on its join page, " + CHECKED + ", and it shows them as valid until 31 December 2026.";

const REVIZONA_PRICES =
  "Revizona Pro is $29 a month, or $72 every three months. An Exam Pass for 2027 is a one-off $152 and runs until 30 June 2027. Its free plan has notes and flashcards for one subject, 25 practice questions a week and 10 AI tutor messages a week, with no past papers or mock exams (" + CHECKED + ").";

/* ------------------------------------------------------------------ */
/* Biology                                                              */
/* ------------------------------------------------------------------ */

const BEST_BIOLOGY: Article = {
  draft: false,
  slug: "best-igcse-biology-revision-websites",
  title: "Best IGCSE Biology Revision Websites (2026)",
  description: "The best sites for Cambridge IGCSE Biology 0610 revision in 2026: notes, videos and real exam questions, with free tiers and prices checked 30 November 2026.",
  eyebrow: "Cambridge IGCSE Biology 0610",
  answer: "No single site does everything for IGCSE Biology 0610. Cognito and Pastopic are the strongest free places to learn the content, Save My Exams is the polished paid option with notes and exam questions, and PastPaperPrep is best once you want to drill real Cambridge questions by topic with the official mark scheme under each one. Most students end up using one learning site and one question bank.",
  answerLink: { href: "/banks/igcse-biology-0610", label: "Practise Biology 0610 by topic" },
  publishedAt: "2026-12-01",
  updatedAt: "2026-12-01",
  readingMinutes: 7,
  comparison: {
    caption: "IGCSE Biology 0610 revision sites compared (prices " + CHECKED + ")",
    headings: ["Site", "Best for", "Price"],
    rows: [
      { label: "PastPaperPrep", pastPaperPrep: "Real 0610 questions by topic, mark scheme on each, self-marking, printable worksheets", competitor: "Whole papers free; bank free for 2019 to 2021; from $6 a month" },
      { label: "Pastopic", pastPaperPrep: "Free notes plus topical questions and papers in one place", competitor: "Free; optional US$10 Exam Packs" },
      { label: "Save My Exams", pastPaperPrep: "Notes, exam questions and mock exams from one provider", competitor: "From $8 a month billed $96 a year (Essential)" },
      { label: "Physics & Maths Tutor", pastPaperPrep: "Free notes and topic question PDFs with mark schemes", competitor: "Free, ad-supported" },
      { label: "Cognito", pastPaperPrep: "Free video lessons and notes for first-time learning", competitor: "Notes and videos free; Pro removes limits (price not published on its FAQ)" },
      { label: "ZNotes", pastPaperPrep: "Student-written notes and flashcards", competitor: "Free; paid Boost (current price not found)" },
      { label: "Revizona", pastPaperPrep: "Notes, flashcards and an AI tutor in an app", competitor: "From $29 a month; limited free plan" },
      { label: "YouTube and Cambridge syllabus", pastPaperPrep: "Video explanations and the official topic list", competitor: "Free" },
    ],
  },
  sections: [
    {
      heading: "The short list by job",
      paragraphs: [
        "Biology marks come from two skills: recalling the right terms and processes, and applying them to unfamiliar data. Pick sites for each.",
        "To learn a topic from scratch, start with Cognito, Pastopic or Save My Exams. To test it with real exam questions, use PastPaperPrep, Pastopic or Physics & Maths Tutor. To fix your technique on Paper 4 and Paper 6, use real mark schemes and read how marks are awarded.",
      ],
      bullets: [
        "Learning the content: Cognito, Pastopic, Save My Exams.",
        "Real questions by topic: PastPaperPrep, Pastopic, Physics & Maths Tutor.",
        "Free whole papers: PastPaperPrep, Pastopic, PapaCambridge.",
        "Quick definitions and flashcards: ZNotes, Revizona, Pastopic’s formulas and definitions sheet.",
      ],
    },
    {
      heading: "PastPaperPrep: real 0610 questions by topic",
      paragraphs: [
        "The Biology 0610 bank holds 5,211 past-paper questions from 316 papers (2019 to 2026), sorted into 22 syllabus topics. Each question keeps its diagram, table or experiment context, and the official mark scheme sits under it.",
        "You answer, reveal the scheme and mark yourself. There is a timer, a build-your-own printable PDF worksheet, and worked explanations in the bank. Whole papers with mark schemes are free with no account.",
        "It does not teach the content. If a topic is new to you, learn it first on one of the sites below, then come here to find out whether it stuck.",
      ],
      links: [
        { href: "/banks/igcse-biology-0610", label: "Biology 0610 questions by topic" },
        { href: "/past-papers/igcse-biology-0610", label: "Free Biology 0610 whole papers" },
      ],
    },
    PRICING_SECTION("Biology 0610"),
    {
      heading: "Pastopic: the best free all-rounder",
      paragraphs: [
        "Pastopic covers Cambridge only. Its Biology 0610 page lists 30 notes, 3,407 topical questions and 418 papers, plus a one-page formulas and definitions sheet with 338 items. Notes are written for each syllabus topic and take 15 to 30 minutes to read.",
        "The site says it is free with no sign-up or ads, and that nothing free will move behind a paywall. Optional Exam Packs (US$10 each, a PDF of mock papers with mark schemes and worked solutions) cover Biology 0610 Paper 4 for the 2027 exams.",
        "Free worked solutions are being added a paper at a time, and Biology 0610 had 60 papers done when we looked (" + CHECKED + "). If budget is the constraint, this is where to start.",
      ],
      links: [{ href: "/articles/pastopic-vs-pastpaperprep", label: "Pastopic vs PastPaperPrep in detail" }],
    },
    {
      heading: "Save My Exams: notes and exam questions from one provider",
      paragraphs: [
        "Its IGCSE Biology (CIE) page lists revision notes, exam questions, flashcards, target tests, mock exams and past papers. Writing is clear and exam-board specific, which suits students who want one login for learning and practice.",
        SAVE_MY_EXAMS_PRICES,
        "Its FAQ says a lot of resources are free, but answers to exam questions and past papers need a membership. Compare the price of one year against how many weeks you will actually use it.",
      ],
      links: [{ href: "/articles/pastpaperprep-vs-save-my-exams", label: "PastPaperPrep vs Save My Exams" }],
    },
    {
      heading: "Physics & Maths Tutor: free and ad-supported",
      paragraphs: [
        "PMT’s CAIE IGCSE Biology page lists 21 topics, plus Papers 1 to 6 and Practical Skills. Its topic pages pair notes with question-paper and mark-scheme PDFs (its Chemistry Stoichiometry page shows this layout).",
        "It is free and shows adverts, and it also sells tutoring and revision courses. You download PDFs and mark them yourself, so there is no timer or progress tracking.",
      ],
      links: [{ href: "/articles/pastpaperprep-vs-physics-and-maths-tutor", label: "PastPaperPrep vs PMT" }],
    },
    {
      heading: "Cognito, ZNotes and Revizona",
      paragraphs: [
        "Cognito offers video lessons, notes, quizzes and flashcards. Its FAQ says notes, videos, quizzes and flashcards are free, and Pro removes usage limits; its blog says quizzes, flashcards and exam practice are free up to a weekly limit. It lists Cambridge IGCSE among its boards, so check that a lesson matches the 0610 syllabus before relying on it. We could not find a published Pro price.",
        "ZNotes is student-written notes with videos, flashcards and quizzes, free to use, with a paid Boost tier for unlimited PDFs and extras. We could not find a current Boost price on the pages we checked.",
        REVIZONA_PRICES + " Its pricing page says real Cambridge past papers are part of Pro.",
      ],
    },
    {
      heading: "Free extras: YouTube, PapaCambridge and Cambridge itself",
      paragraphs: [
        "YouTube has full-syllabus 0610 playlists and single-topic lessons. They are good for diagrams and processes, such as osmosis, enzymes and the nephron. Check that the video follows the 2026 to 2028 syllabus.",
        "PapaCambridge hosts yearly past papers and mark schemes for free, with adverts and a Premium tier for notes. Cambridge’s own 0610 page publishes the syllabus, which is the one document you should keep beside every revision site.",
      ],
      links: [
        { href: "/grade-thresholds/igcse-biology-0610", label: "Biology 0610 grade thresholds" },
        { href: "/articles/best-free-igcse-past-paper-websites", label: "Best free IGCSE past paper websites" },
      ],
    },
    {
      heading: "A simple plan for Biology 0610",
      paragraphs: [
        "Learn one topic from a notes or video site, then answer ten real questions on it and mark them with the official scheme. Note every lost mark as recall, data handling or wording, and revisit those first.",
        "Close to the exam, switch to whole papers under timed conditions. The Biology 0610 question-bank comparison covers how question banks differ in more detail.",
      ],
      links: [{ href: "/articles/best-igcse-biology-0610-question-banks", label: "Best IGCSE Biology 0610 question banks" }],
    },
  ],
  faqs: [
    { question: "What is the best free website for IGCSE Biology revision?", answer: "Pastopic is the most complete free option, with notes, topical questions and past papers for Cambridge Biology 0610. Cognito and ZNotes are also good for free notes and videos, and Physics & Maths Tutor is a free source of topic PDFs." },
    { question: "Is Save My Exams worth paying for IGCSE Biology?", answer: "It is worth it if you want notes, exam questions and mock exams in one place and will use it for several months. If you only need real exam questions, a question bank or the free sites may be enough." },
    { question: "Where can I find IGCSE Biology 0610 questions by topic?", answer: "PastPaperPrep, Pastopic and Physics & Maths Tutor all sort real 0610 questions by syllabus topic. PastPaperPrep adds a timer, self-marking and printable worksheets." },
    { question: "Do I need more than one revision website?", answer: "Usually yes: one to learn the content and one to practise real questions. Using many sites at once tends to cost more time than it saves." },
  ],
  relatedBanks: [
    { href: "/banks/igcse-biology-0610", label: "IGCSE Biology 0610 past papers by topic" },
    { href: "/articles/best-igcse-biology-0610-question-banks", label: "Best IGCSE Biology 0610 question banks" },
    { href: "/articles/best-igcse-chemistry-revision-websites", label: "Best IGCSE Chemistry revision websites" },
    { href: "/articles/best-igcse-physics-revision-websites", label: "Best IGCSE Physics revision websites" },
  ],
  sources: [SOURCE_0610, SOURCE_PASTOPIC, SOURCE_SME, SOURCE_PMT, SOURCE_COGNITO, SOURCE_ZNOTES, SOURCE_REVIZONA, SOURCE_PAPACAMBRIDGE],
};

/* ------------------------------------------------------------------ */
/* Chemistry                                                            */
/* ------------------------------------------------------------------ */

const BEST_CHEMISTRY: Article = {
  draft: false,
  slug: "best-igcse-chemistry-revision-websites",
  title: "Best IGCSE Chemistry Revision Websites (2026)",
  description: "The best websites for Cambridge IGCSE Chemistry 0620 revision in 2026, from free notes and videos to real exam questions, with prices checked 30 November 2026.",
  eyebrow: "Cambridge IGCSE Chemistry 0620",
  answer: "For IGCSE Chemistry 0620, use a free learning site such as Cognito or Pastopic to understand each topic, then practise real Cambridge questions by topic. PastPaperPrep is built for that second step, with the official mark scheme under every question, a timer and self-marking. Save My Exams is the paid all-in-one option, and Physics & Maths Tutor is the best free PDF archive.",
  answerLink: { href: "/banks/igcse-chemistry-0620", label: "Practise Chemistry 0620 by topic" },
  publishedAt: "2026-12-01",
  updatedAt: "2026-12-01",
  readingMinutes: 7,
  comparison: {
    caption: "IGCSE Chemistry 0620 revision sites compared (prices " + CHECKED + ")",
    headings: ["Site", "Best for", "Price"],
    rows: [
      { label: "PastPaperPrep", pastPaperPrep: "Real 0620 questions by topic, mark scheme on each, self-marking, printable worksheets", competitor: "Whole papers free; bank free for 2019 to 2021; from $6 a month" },
      { label: "Pastopic", pastPaperPrep: "Free notes, topicals and papers, with a most-asked topics view", competitor: "Free; optional US$10 Exam Packs" },
      { label: "Save My Exams", pastPaperPrep: "Notes, exam questions and mock exams from one provider", competitor: "From $8 a month billed $96 a year (Essential)" },
      { label: "Physics & Maths Tutor", pastPaperPrep: "Free topic PDFs with mark schemes", competitor: "Free, ad-supported" },
      { label: "Cognito", pastPaperPrep: "Free video lessons and notes", competitor: "Notes and videos free; Pro removes limits (price not published on its FAQ)" },
      { label: "ZNotes", pastPaperPrep: "Student-written notes and flashcards", competitor: "Free; paid Boost (current price not found)" },
      { label: "Revizona", pastPaperPrep: "Notes, flashcards and an AI tutor in an app", competitor: "From $29 a month; limited free plan" },
      { label: "YouTube and Cambridge syllabus", pastPaperPrep: "Worked calculations and the official topic list", competitor: "Free" },
    ],
  },
  sections: [
    {
      heading: "What Chemistry 0620 asks of you",
      paragraphs: [
        "Chemistry rewards repeated practice more than reading. Stoichiometry and the mole, electrochemistry, organic chemistry and the practical paper all need working, not just recall, so a site that only offers notes will not get you far.",
        "Pick one place to learn and one place to practise. The table above shows what each site is best for; the sections below say where each one falls short.",
      ],
    },
    {
      heading: "PastPaperPrep: real 0620 questions by topic",
      paragraphs: [
        "The Chemistry 0620 bank has 5,129 past-paper questions from 314 papers (2019 to 2026), sorted into 15 topics from States of matter to Experimental techniques. Each question carries its original diagram or data, and the official mark scheme is under it.",
        "Answer, reveal the scheme and mark yourself, with a timer when you want exam pressure. You can also build a printable PDF worksheet from the filters, for example Extended-only Paper 4 questions on Stoichiometry.",
        "It is a practice tool, not a lesson. Pair it with a notes or video site for the content itself.",
      ],
      links: [
        { href: "/banks/igcse-chemistry-0620", label: "Chemistry 0620 questions by topic" },
        { href: "/past-papers/igcse-chemistry-0620", label: "Free Chemistry 0620 whole papers" },
      ],
    },
    PRICING_SECTION("Chemistry 0620"),
    {
      heading: "Pastopic: free notes and topicals",
      paragraphs: [
        "Pastopic’s Chemistry 0620 page lists 27 notes, 3,431 topical questions and 421 papers, plus a formulas and definitions sheet with 305 items. A “most asked” view ranks topics by how often they appeared in 2021 to 2025 papers, which helps you spend revision time where the marks are.",
        "It is free with no sign-up or ads. Chemistry 0620 Paper 4 also has a paid US$10 Exam Pack of mock papers for 2027, and worked solutions had reached 58 papers when we looked (" + CHECKED + ").",
      ],
      links: [{ href: "/articles/pastopic-vs-pastpaperprep", label: "Pastopic vs PastPaperPrep in detail" }],
    },
    {
      heading: "Save My Exams",
      paragraphs: [
        "It offers revision notes, exam questions, flashcards, target tests, mock exams and past papers for IGCSE sciences. It is a good fit if you want everything behind one login and prefer written explanations to video.",
        SAVE_MY_EXAMS_PRICES,
        "Its FAQ says answers to exam questions and past papers need a membership.",
      ],
      links: [{ href: "/articles/pastpaperprep-vs-save-my-exams", label: "PastPaperPrep vs Save My Exams" }],
    },
    {
      heading: "Physics & Maths Tutor",
      paragraphs: [
        "PMT’s CAIE IGCSE Chemistry page lists 12 topics, from States of Matter to Experimental Techniques and Chemical Analysis. Each topic page pairs summary notes and flashcards with question-paper and mark-scheme PDFs; the Stoichiometry page, for example, splits questions into multiple choice and theory with a mark scheme for each.",
        "It is free and ad-supported, and you mark on paper yourself.",
      ],
      links: [{ href: "/articles/pastpaperprep-vs-physics-and-maths-tutor", label: "PastPaperPrep vs PMT" }],
    },
    {
      heading: "Cognito, ZNotes and Revizona",
      paragraphs: [
        "Cognito has video lessons with notes, quizzes and flashcards. Its FAQ says notes, videos, quizzes and flashcards are free and Pro removes limits; its blog says quizzes, flashcards and exam practice are free up to a weekly limit. It lists Cambridge IGCSE among its boards, but check each lesson against the 0620 syllabus. We could not find a published Pro price.",
        "ZNotes offers student-written notes and flashcards, free, with a paid Boost tier. We could not find a current Boost price.",
        REVIZONA_PRICES,
      ],
    },
    {
      heading: "Free extras: YouTube, PapaCambridge and the syllabus",
      paragraphs: [
        "YouTube is the best free way to see a mole calculation or an electrolysis set-up worked step by step. Choose a playlist that follows the 2026 to 2028 syllabus.",
        "PapaCambridge has free yearly papers and mark schemes, with adverts and a Premium tier for notes. Download Cambridge’s 0620 syllabus too, since the practical skills and apparatus lists are easy to forget.",
      ],
      links: [
        { href: "/grade-thresholds/igcse-chemistry-0620", label: "Chemistry 0620 grade thresholds" },
        { href: "/articles/best-free-igcse-past-paper-websites", label: "Best free IGCSE past paper websites" },
      ],
    },
  ],
  faqs: [
    { question: "What is the best website for IGCSE Chemistry 0620 revision?", answer: "It depends on the job. Cognito and Pastopic are good free places to learn topics, Save My Exams is a strong paid all-in-one, and PastPaperPrep is best for drilling real 0620 questions by topic with mark schemes." },
    { question: "Are there free IGCSE Chemistry past papers by topic?", answer: "Yes. Pastopic and Physics & Maths Tutor are free, and PastPaperPrep’s Chemistry bank is free for 2019 to 2021 questions, with free whole papers and mark schemes too." },
    { question: "How should I revise stoichiometry for 0620?", answer: "Learn the mole method once, then do many real questions and check your working against the mark scheme, because marks are awarded for method as well as the final answer." },
  ],
  relatedBanks: [
    { href: "/banks/igcse-chemistry-0620", label: "IGCSE Chemistry 0620 past papers by topic" },
    { href: "/articles/best-igcse-chemistry-0620-question-banks", label: "Best IGCSE Chemistry 0620 question banks" },
    { href: "/articles/best-igcse-biology-revision-websites", label: "Best IGCSE Biology revision websites" },
    { href: "/articles/best-igcse-physics-revision-websites", label: "Best IGCSE Physics revision websites" },
  ],
  sources: [SOURCE_0620, SOURCE_PASTOPIC, SOURCE_SME, SOURCE_PMT, SOURCE_COGNITO, SOURCE_ZNOTES, SOURCE_REVIZONA, SOURCE_PAPACAMBRIDGE],
};

/* ------------------------------------------------------------------ */
/* Physics                                                              */
/* ------------------------------------------------------------------ */

const BEST_PHYSICS: Article = {
  draft: false,
  slug: "best-igcse-physics-revision-websites",
  title: "Best IGCSE Physics Revision Websites (2026)",
  description: "The best websites for Cambridge IGCSE Physics 0625 revision in 2026: notes, videos and real questions, with free tiers and prices checked 30 November 2026.",
  eyebrow: "Cambridge IGCSE Physics 0625",
  answer: "For IGCSE Physics 0625, learn each topic from a video or notes site, then practise real Cambridge questions until the formulas and units are automatic. Pastopic and Cognito are the best free places to learn, Save My Exams is the paid all-rounder, and PastPaperPrep is best for real 0625 questions by topic with the official mark scheme under each. Physics & Maths Tutor is the strongest free PDF archive.",
  answerLink: { href: "/banks/igcse-physics-0625", label: "Practise Physics 0625 by topic" },
  publishedAt: "2026-12-01",
  updatedAt: "2026-12-01",
  readingMinutes: 7,
  comparison: {
    caption: "IGCSE Physics 0625 revision sites compared (prices " + CHECKED + ")",
    headings: ["Site", "Best for", "Price"],
    rows: [
      { label: "PastPaperPrep", pastPaperPrep: "Real 0625 questions by topic, mark scheme on each, self-marking, printable worksheets", competitor: "Whole papers free; bank free for 2019 to 2021; from $6 a month" },
      { label: "Pastopic", pastPaperPrep: "Free notes, topicals, papers and a formula sheet", competitor: "Free; optional US$10 Exam Packs" },
      { label: "Save My Exams", pastPaperPrep: "Notes, exam questions and mock exams from one provider", competitor: "From $8 a month billed $96 a year (Essential)" },
      { label: "Physics & Maths Tutor", pastPaperPrep: "Free topic PDFs with mark schemes", competitor: "Free, ad-supported" },
      { label: "Cognito", pastPaperPrep: "Free video lessons and notes", competitor: "Notes and videos free; Pro removes limits (price not published on its FAQ)" },
      { label: "ZNotes", pastPaperPrep: "Student-written notes and flashcards", competitor: "Free; paid Boost (current price not found)" },
      { label: "Revizona", pastPaperPrep: "Notes, flashcards and an AI tutor in an app", competitor: "From $29 a month; limited free plan" },
      { label: "YouTube and Cambridge syllabus", pastPaperPrep: "Worked examples and the official topic list", competitor: "Free" },
    ],
  },
  sections: [
    {
      heading: "What good Physics revision looks like",
      paragraphs: [
        "Physics marks come from choosing the right equation, rearranging it, keeping units straight and reading graphs and diagrams. You only get good at that by working many questions, so favour a site that gives you real exam questions as well as notes.",
        "A formula sheet helps. Cambridge gives an equation list in some papers, but not all of it, so know which equations you must remember.",
      ],
    },
    {
      heading: "PastPaperPrep: real 0625 questions by topic",
      paragraphs: [
        "The Physics 0625 bank has 5,789 past-paper questions from 317 papers (2019 to 2026), grouped into 8 topics, including Motion, forces and energy, Thermal physics, Waves, Electricity and magnetism, Nuclear physics and Space physics. Diagrams and graphs stay attached to each question and the official mark scheme sits under it.",
        "Answer first, reveal the scheme and mark yourself. A timer and printable worksheets are built in. It does not teach content, so use a video or notes site to learn a topic first.",
      ],
      links: [
        { href: "/banks/igcse-physics-0625", label: "Physics 0625 questions by topic" },
        { href: "/past-papers/igcse-physics-0625", label: "Free Physics 0625 whole papers" },
      ],
    },
    PRICING_SECTION("Physics 0625"),
    {
      heading: "Pastopic: free notes, topicals and a formula sheet",
      paragraphs: [
        "Pastopic’s Physics 0625 page lists 24 notes, 3,729 topical questions, 425 papers and a formulas and definitions sheet with 213 items. Every formula is labelled as given in the exam or to learn, which is useful when you build your own equation list.",
        "It is free with no sign-up or ads. Physics 0625 Paper 4 has a paid US$10 Exam Pack for 2027 mocks, and worked solutions had reached 49 papers when we looked (" + CHECKED + ").",
      ],
      links: [{ href: "/articles/pastopic-vs-pastpaperprep", label: "Pastopic vs PastPaperPrep in detail" }],
    },
    {
      heading: "Save My Exams",
      paragraphs: [
        "Save My Exams offers revision notes, exam questions, flashcards, target tests, mock exams and past papers for IGCSE sciences, written for Cambridge.",
        SAVE_MY_EXAMS_PRICES,
        "Its FAQ says answers to exam questions and past papers need a membership.",
      ],
      links: [{ href: "/articles/pastpaperprep-vs-save-my-exams", label: "PastPaperPrep vs Save My Exams" }],
    },
    {
      heading: "Physics & Maths Tutor",
      paragraphs: [
        "PMT’s CAIE IGCSE Physics page lists six topics (Motion, Forces and Energy through Space Physics), Papers 1 to 6 and Practical Skills. Its topic pages pair notes with question-paper and mark-scheme PDFs, as its Chemistry Stoichiometry page shows.",
        "It is free and ad-supported, and it has no timer or progress tracking.",
      ],
      links: [{ href: "/articles/pastpaperprep-vs-physics-and-maths-tutor", label: "PastPaperPrep vs PMT" }],
    },
    {
      heading: "Cognito, ZNotes and Revizona",
      paragraphs: [
        "Cognito pairs a video with notes on each subtopic. Its FAQ says notes, videos, quizzes and flashcards are free, and Pro removes limits; its blog says quizzes, flashcards and exam practice are free up to a weekly limit. It lists Cambridge IGCSE among its boards, so check lessons against the 0625 syllabus. We could not find a published Pro price.",
        "ZNotes has student-written notes and flashcards, free, with a paid Boost tier whose current price we could not find.",
        REVIZONA_PRICES,
      ],
    },
    {
      heading: "Free extras: YouTube, PapaCambridge and the syllabus",
      paragraphs: [
        "YouTube has complete 0625 playlists, including a full-syllabus revision playlist and a full course with solved recent papers. Pick one that follows the 2026 to 2028 syllabus, because older videos may include material that has since changed.",
        "PapaCambridge has free yearly papers and mark schemes from 2002 to 2026 for 0625, with adverts and a Premium tier for notes. Cambridge’s own 0625 page lists the 2026 to 2028 syllabus.",
      ],
      links: [
        { href: "/grade-thresholds/igcse-physics-0625", label: "Physics 0625 grade thresholds" },
        { href: "/articles/best-free-igcse-past-paper-websites", label: "Best free IGCSE past paper websites" },
      ],
    },
  ],
  faqs: [
    { question: "What is the best website for IGCSE Physics 0625 revision?", answer: "Use a free learning site such as Pastopic or Cognito for content and a question bank such as PastPaperPrep for real 0625 questions by topic. Save My Exams is the paid all-in-one choice." },
    { question: "Are IGCSE Physics past papers free?", answer: "Yes. Whole papers are free on PastPaperPrep, Pastopic, PapaCambridge and Physics & Maths Tutor. PastPaperPrep’s Physics bank is also free for 2019 to 2021 questions." },
    { question: "How do I get faster at Physics calculations?", answer: "Write the equation, substitute with units, then compare with the mark scheme. Do this on real questions by topic until choosing the equation takes seconds." },
  ],
  relatedBanks: [
    { href: "/banks/igcse-physics-0625", label: "IGCSE Physics 0625 past papers by topic" },
    { href: "/articles/best-igcse-physics-0625-question-banks", label: "Best IGCSE Physics 0625 question banks" },
    { href: "/articles/best-igcse-biology-revision-websites", label: "Best IGCSE Biology revision websites" },
    { href: "/articles/best-igcse-chemistry-revision-websites", label: "Best IGCSE Chemistry revision websites" },
  ],
  sources: [SOURCE_0625, SOURCE_PASTOPIC, SOURCE_SME, SOURCE_PMT, SOURCE_COGNITO, SOURCE_ZNOTES, SOURCE_REVIZONA, SOURCE_PAPACAMBRIDGE],
};

/* ------------------------------------------------------------------ */
/* Pastopic vs PastPaperPrep                                            */
/* ------------------------------------------------------------------ */

const PASTOPIC_VS: Article = {
  draft: false,
  slug: "pastopic-vs-pastpaperprep",
  title: "Pastopic vs PastPaperPrep: Which IGCSE and A Level Site Fits You?",
  seoTitle: "Pastopic vs PastPaperPrep: Free vs Paid Compared",
  description: "Pastopic vs PastPaperPrep compared fairly: boards and subjects, how topical questions work, mark schemes, worked solutions, PDFs and prices, checked 30 November 2026.",
  eyebrow: "Pastopic vs PastPaperPrep",
  answer: "Pastopic is a free Cambridge-only site with notes, topical questions and past papers, and it is a very good first stop on a budget. PastPaperPrep is a paid question bank with free whole papers and free older years, and it also covers IB and CBSE. Pick Pastopic if free and Cambridge is enough. Pick PastPaperPrep if you want a larger, board-wide bank with timer, self-marking and printable worksheets, or you study IB.",
  answerLink: { href: "/banks/igcse-chemistry-0620", label: "Try the Chemistry 0620 bank" },
  publishedAt: "2026-12-01",
  updatedAt: "2026-12-01",
  readingMinutes: 7,
  comparison: {
    caption: "Pastopic vs PastPaperPrep, " + CHECKED,
    headings: ["Feature", "PastPaperPrep", "Pastopic"],
    rows: [
      { label: "Boards", pastPaperPrep: "Cambridge IGCSE and A Level, IB Diploma, CBSE", competitor: "Cambridge only: AS and A Level, IGCSE, O Level" },
      { label: "Price", pastPaperPrep: "Whole papers free; bank free for older years; from $6 a month per bank", competitor: "Free; optional US$10 Exam Packs" },
      { label: "Account needed", pastPaperPrep: "None for whole papers; a free account opens the free question years", competitor: "No sign-up" },
      { label: "Topical questions (IGCSE Chemistry 0620)", pastPaperPrep: "5,129 questions from 314 papers, 2019 to 2026", competitor: "3,431 questions from 421 papers" },
      { label: "Mark schemes", pastPaperPrep: "Official mark scheme shown under the question", competitor: "Official mark scheme one tap away" },
      { label: "Revision notes", pastPaperPrep: "Course notes on some banks, not every subject", competitor: "A note for each syllabus topic on its main subjects" },
      { label: "Worked solutions", pastPaperPrep: "Worked explanations in many IGCSE and IB banks", competitor: "Free, added paper by paper (Chemistry 0620: 58 papers)" },
      { label: "Self-marking and timer", pastPaperPrep: "Timer and self-marking on papers and topic practice", competitor: "Got it, Partly or Missed marking; timed papers; AI marking beta on some Paper 4s" },
      { label: "PDF worksheets", pastPaperPrep: "Build a printable worksheet from your filters (paid banks)", competitor: "Add up to 50 questions to a free PDF" },
      { label: "Ads", pastPaperPrep: "None", competitor: "None" },
    ],
  },
  sections: [
    {
      heading: "Short answer: who should use which",
      paragraphs: [
        "If you study Cambridge IGCSE or A Level, want notes and questions in one place, and cannot or would rather not pay, start with Pastopic. It is free, has no ads, and its quality is high.",
        "If you want to drill a large bank of real questions, use a timer, and build printable worksheets, or you study IB or CBSE, PastPaperPrep is the fit. Many students use both: Pastopic to learn, PastPaperPrep to practise.",
      ],
    },
    {
      heading: "What Pastopic is",
      paragraphs: [
        "Pastopic describes itself as a free site for Cambridge notes, topical questions and past papers. On 30 November 2026 its home page listed 105 subjects and 12,103 papers with mark schemes: 51 AS and A Level subjects, 42 IGCSE subjects and 12 O Level subjects. It says it is not affiliated with or endorsed by Cambridge.",
        "Main subjects such as the sciences, maths, economics and computer science have notes, topicals and past papers. Other subjects, mostly languages and essay subjects, have past papers only.",
      ],
    },
    {
      heading: "How Pastopic’s topical questions work",
      paragraphs: [
        "Pick a subject, then a syllabus topic, and you get every past-paper question tagged to that topic, with the mark scheme a tap away. The Chemistry 0620 Electrochemistry page, for example, lists 202 questions, each labelled with session, paper, Core or Extended and marks, and a count of worked solutions.",
        "You can filter by paper, year and marks, practise multiple choice with instant feedback, mark yourself Got it, Partly or Missed, and redo weak topics. A “most asked” view ranks topics by how often they appeared in 2021 to 2025.",
      ],
    },
    {
      heading: "Pastopic’s price and free tier",
      paragraphs: [
        "Pastopic says it is free with no sign-up, ads or tracking cookies, and that nothing free will move behind a paywall. Its notes, topicals, past papers, mark schemes and PDFs are free.",
        "The paid extra is Exam Packs: new mock papers for 2027, one pack per exam paper, at US$10 per pack as a PDF with mark schemes and worked solutions. For IGCSE there are packs for Biology 0610, Chemistry 0620 and Physics 0625 Paper 4, and Maths 0580 Papers 2 and 4 (" + CHECKED + ").",
      ],
    },
    {
      heading: "Mark schemes, worked solutions and PDFs on Pastopic",
      paragraphs: [
        "Every paper comes with its mark scheme, examiner report and grade thresholds. Free worked solutions are added a paper at a time: when we looked, IGCSE Biology 0610 had 60 papers done, Chemistry 0620 had 58 and Physics 0625 had 49, out of roughly 420 papers each.",
        "AI marking (beta) is free for three answers a day on selected Paper 4 questions, including Biology 0610, Chemistry 0620 and Physics 0625. You can add up to 50 questions to a PDF with space to write answers, followed by their mark schemes.",
      ],
    },
    {
      heading: "What PastPaperPrep offers",
      paragraphs: [
        "PastPaperPrep is a set of question banks for Cambridge IGCSE and A Level, IB Diploma and CBSE. Each question is a real past-paper question with its official mark scheme under it, and you can filter by topic, paper, year and marks, set a timer, mark yourself, and print a worksheet.",
        "For IGCSE Chemistry 0620 the bank has 5,129 questions from 314 papers (2019 to 2026), against Pastopic’s 3,431 questions across 421 papers. The two sites cut and count questions differently, so treat these as scale, not a like-for-like score.",
        "Whole papers with mark schemes are free with no account. In the topic banks, the older exam years (2019 to 2021 for IGCSE sciences) are free, and newer years need a plan from $6 a month for one bank.",
      ],
      links: [
        { href: "/banks/igcse-chemistry-0620", label: "Chemistry 0620 question bank" },
        { href: "/past-papers/igcse-chemistry-0620", label: "Free Chemistry 0620 whole papers" },
        { href: "/pricing", label: "PastPaperPrep pricing" },
      ],
    },
    {
      heading: "Where each one is stronger",
      paragraphs: [
        "Pastopic is stronger on price (free), on notes for each syllabus topic, and on breadth of Cambridge subjects: it lists 105, including many languages. If you only need Cambridge material and no payment, it is hard to beat.",
        "PastPaperPrep is stronger on IB and CBSE, which Pastopic does not cover, and on a larger question count for the IGCSE sciences. It also keeps timer, self-marking and worksheet building in one place, and it has worked explanations in many IGCSE and IB banks.",
        "Neither site replaces the Cambridge syllabus. Check your own code and syllabus year before trusting any topic label.",
      ],
    },
    {
      heading: "A sensible way to use both",
      paragraphs: [
        "Read a Pastopic note on the topic, then answer real questions on it, either in Pastopic’s topicals or in the PastPaperPrep bank. Mark with the official scheme and note why each mark was lost.",
        "Near the exam, sit whole papers under timed conditions. Whole papers on both sites are free.",
      ],
      links: [
        { href: "/articles/best-igcse-chemistry-revision-websites", label: "Best IGCSE Chemistry revision websites" },
        { href: "/articles/best-free-igcse-past-paper-websites", label: "Best free IGCSE past paper websites" },
      ],
    },
  ],
  faqs: [
    { question: "Is Pastopic really free?", answer: "Yes. Pastopic says its notes, topical questions, past papers, mark schemes and PDFs are free, with no sign-up or ads. Its only paid products are optional Exam Packs at US$10 each." },
    { question: "Is it Pastopic or Pasttopic?", answer: "Pastopic, with one t. The site is pastopic.com; \"pasttopic\" and \"pastopics\" are common misspellings of it." },
    { question: "Does Pastopic cover IB or CBSE?", answer: "No. It covers Cambridge AS and A Level, IGCSE and O Level only. PastPaperPrep covers IB Diploma and CBSE as well as Cambridge." },
    { question: "Does PastPaperPrep have free content?", answer: "Yes. Whole past papers with mark schemes are free with no account, and each bank has free older years you can practise by topic." },
    { question: "Which is better for IGCSE Chemistry, Biology or Physics?", answer: "Both work. Pastopic is the free choice with notes. PastPaperPrep has a larger bank, a timer and printable worksheets. Using both is common." },
  ],
  relatedBanks: [
    { href: "/banks/igcse-chemistry-0620", label: "IGCSE Chemistry 0620 question bank" },
    { href: "/banks/igcse-biology-0610", label: "IGCSE Biology 0610 question bank" },
    { href: "/banks/igcse-physics-0625", label: "IGCSE Physics 0625 question bank" },
    { href: "/articles/best-free-igcse-past-paper-websites", label: "Best free IGCSE past paper websites" },
    { href: "/pricing", label: "PastPaperPrep pricing" },
  ],
  sources: [
    SOURCE_PASTOPIC,
    SOURCE_PASTOPIC_PACKS,
    { href: "https://pastopic.com/cambridge/chemistry-0620", label: "Pastopic: IGCSE Chemistry 0620" },
    { href: "https://pastopic.com/topicals", label: "Pastopic: topicals" },
  ],
};

/* ------------------------------------------------------------------ */
/* IB Maths AA vs AI                                                    */
/* ------------------------------------------------------------------ */

const IB_AA_VS_AI: Article = {
  draft: false,
  slug: "ib-maths-aa-vs-ai",
  title: "IB Maths AA vs AI: Which Should You Take (HL or SL)?",
  description: "IB Maths Analysis and Approaches vs Applications and Interpretation: content, papers, calculator rules, the exploration, and what universities ask for.",
  eyebrow: "IB Mathematics",
  answer: "Take Analysis and Approaches (AA) if you enjoy algebra and proof and might study maths, engineering, physics or economics at a demanding university. Take Applications and Interpretation (AI) if you prefer modelling, data and technology, and your university courses do not ask for AA. Many universities, including Cambridge, expect AA HL for maths-based degrees. Check each course page before you choose, because AI HL is not accepted everywhere.",
  answerLink: { href: "/banks/ib-hl", label: "Practise IB Maths AA HL" },
  publishedAt: "2026-12-01",
  updatedAt: "2026-12-01",
  readingMinutes: 8,
  comparison: {
    caption: "IB Maths AA vs AI at a glance (from the IB guides, first assessment 2021)",
    headings: ["Feature", "Analysis and Approaches (AA)", "Applications and Interpretation (AI)"],
    rows: [
      { label: "Built for", pastPaperPrep: "Algebra, proof, generalisation, pure problem solving", competitor: "Modelling, practical problems, use of technology" },
      { label: "Paper 1", pastPaperPrep: "No calculator; short and extended questions", competitor: "Graphic display calculator required; short-response questions" },
      { label: "Paper 2", pastPaperPrep: "Calculator required; short and extended questions", competitor: "Calculator required; extended-response questions" },
      { label: "HL Paper 3", pastPaperPrep: "1 hour, 55 marks, two problem-solving questions, 20%", competitor: "1 hour, 55 marks, two problem-solving questions, 20%" },
      { label: "HL external papers", pastPaperPrep: "Paper 1 and 2 are 120 minutes, 110 marks, 30% each", competitor: "Paper 1 and 2 are 120 minutes, 110 marks, 30% each" },
      { label: "SL external papers", pastPaperPrep: "Paper 1 and 2 are 90 minutes, 80 marks, 40% each", competitor: "Paper 1 and 2 are 90 minutes, 80 marks, 40% each" },
      { label: "Exploration (internal assessment)", pastPaperPrep: "20 marks, 20% of the grade", competitor: "20 marks, 20% of the grade" },
      { label: "Teaching hours", pastPaperPrep: "150 at SL, 240 at HL", competitor: "150 at SL, 240 at HL" },
    ],
  },
  sections: [
    {
      heading: "The short answer",
      paragraphs: [
        "The IB describes AA as for students who enjoy developing mathematics to build mathematical arguments, and who will like exploring both real and abstract applications. It describes AI as for students interested in using maths to describe the world and solve practical problems, with technology alongside mathematical models.",
        "Neither is the “easy” one. They are different: AA leans on algebraic fluency and proof, AI leans on interpreting data and using a graphic display calculator well.",
      ],
    },
    {
      heading: "How the content differs",
      paragraphs: [
        "Both courses have five topics: Number and algebra, Functions, Geometry and trigonometry, Statistics and probability, and Calculus. The suggested teaching hours show the emphasis. At HL, AA gives 39, 32, 51, 33 and 55 hours across those five, and AI gives 29, 42, 46, 52 and 41. So AA spends more on algebra and calculus, and AI spends more on functions and statistics.",
        "At HL, AA adds topics such as complex numbers, proof by induction, Maclaurin series and differential equations. AI’s HL content includes Markov chains and transition matrices, graph theory, Voronoi diagrams and differential equations with numerical methods, and its statistics goes further into hypothesis tests.",
      ],
      links: [
        { href: "/articles/ib-math-aa-formula-booklet-guide", label: "IB Maths AA formula booklet guide" },
        { href: "/articles/ib-math-ai-formula-booklet-guide", label: "IB Maths AI formula booklet guide" },
      ],
    },
    {
      heading: "Paper structure and weightings",
      paragraphs: [
        "SL has two papers and the exploration. Paper 1 and Paper 2 are each 90 minutes, 80 marks and 40% of the grade, and the exploration is 20%.",
        "HL has three papers and the exploration. Paper 1 and Paper 2 are each 120 minutes, 110 marks and 30%. Paper 3 is 60 minutes, 55 marks and 20%, made of two compulsory extended problem-solving questions that build from familiar syllabus content to a generalisation or interpretation. The exploration is again 20%.",
      ],
    },
    {
      heading: "Calculator rules",
      paragraphs: [
        "This is the clearest practical difference. In AA, Paper 1 allows no calculator, so you need exact values, surds and algebra by hand. Paper 2 and Paper 3 need a graphic display calculator.",
        "In AI, a graphic display calculator is required for every paper, and questions expect you to use it well, for example for statistics, finance and solving equations. Showing your method still matters, because marks are awarded for working as well as answers.",
      ],
    },
    {
      heading: "The exploration (IA)",
      paragraphs: [
        "Both courses include the mathematical exploration, an individual written report of 10 to 15 hours of work that is worth 20% of the grade. It is compulsory at SL and HL.",
        "AI students often choose a modelling or data project, and AA students often choose something algebraic or geometric, but the criteria are the same. Pick a topic you actually like, because you will live with it for weeks.",
      ],
    },
    {
      heading: "What universities ask for",
      paragraphs: [
        "Cambridge’s accepted-qualifications page says IB applicants to most courses that require maths are expected to take Higher Level Analysis and Approaches. For Medicine, Natural Sciences (Biological) and Psychological and Behavioural Sciences it recommends AA for the most competitive applications, but says AI will also be considered. If your school does not offer AA, it tells you to contact the College directly.",
        "LSE’s entry requirements split by course. It requires AA HL for courses such as Mathematics and Economics, Financial Mathematics and Statistics, Actuarial Science, Mathematics with Data Science and Data Science. For BSc Economics, Economics with Economic History, Econometrics and Mathematical Economics, and Finance, AA HL is preferred but both streams are considered. Several other courses accept either stream at HL.",
        "Entry requirements change each year and differ course by course. Check the course page of every university you might apply to before you commit.",
      ],
      links: [
        { href: "/banks/ib-hl", label: "IB Maths AA HL questions" },
        { href: "/banks/ib-ai-hl", label: "IB Maths AI HL questions" },
      ],
    },
    {
      heading: "AA or AI for medicine, economics or computer science?",
      paragraphs: [
        "Medicine: Cambridge’s page says AI will be considered for Medicine, so AI HL is not ruled out there, though AA is recommended for the most competitive applications. Check each medical school.",
        "Economics: LSE considers both streams for BSc Economics but prefers AA HL, and its maths-heavy economics degrees require AA HL. If you may want a quantitative economics degree, AA keeps more doors open.",
        "Computer science and engineering: many courses name AA HL, and some accept both. We did not check every university, so read the course page of each one you want.",
      ],
    },
    {
      heading: "HL or SL, and which is harder?",
      paragraphs: [
        "HL is 240 teaching hours and SL is 150, and HL adds Paper 3 and more content. The IB advises students to weigh their own ability, interest, other subjects, academic plans and career when choosing. It says HL AA suits students with strong algebraic skills and the ability to understand simple proof, and HL AI suits students with good algebra and experience of real-world problems who are comfortable exploring with technology.",
        "Which is harder depends on you. AA HL is usually considered more abstract; AI HL is heavy on technology and statistics. Try a few past-paper questions from each before deciding.",
      ],
    },
    {
      heading: "Practise both with real past-paper questions",
      paragraphs: [
        "PastPaperPrep has real IB Maths questions by topic, with the official mark scheme under each. AA HL has 893 questions from 110 papers (2017 to 2026), AA SL has 596, AI HL has 484 from 57 papers (2021 to 2026) and AI SL has 386. Whole papers with mark schemes are free.",
        "Trying a few questions from each course is a cheap way to find out which feels natural.",
      ],
      links: [
        { href: "/banks/ib-hl", label: "IB Maths AA HL" },
        { href: "/banks/ib-sl", label: "IB Maths AA SL" },
        { href: "/banks/ib-ai-hl", label: "IB Maths AI HL" },
        { href: "/banks/ib-ai-sl", label: "IB Maths AI SL" },
        { href: "/past-papers/ib-math-aa-hl", label: "Free AA HL whole papers" },
        { href: "/past-papers/ib-math-ai-hl", label: "Free AI HL whole papers" },
      ],
    },
  ],
  faqs: [
    { question: "Is IB Maths AA harder than AI?", answer: "They are different rather than one being strictly harder. AA is more algebraic and abstract, with a no-calculator Paper 1. AI relies more on a calculator, data and modelling. Pick the one that matches how you like to work and what your target courses ask for." },
    { question: "Can I do medicine with IB Maths AI?", answer: "Often yes. Cambridge’s page says AI will be considered for Medicine, while recommending AA for the most competitive applications. Requirements vary by medical school, so check each one." },
    { question: "Do I need AA HL for economics?", answer: "Not always. LSE prefers AA HL for BSc Economics but considers both streams, while its Mathematics and Economics style degrees require AA HL." },
    { question: "Is there a Paper 3 in both courses?", answer: "Yes, at HL only. In both AA and AI it is a 60-minute, 55-mark paper with two extended problem-solving questions, worth 20% of the grade." },
    { question: "Can I use a calculator in IB Maths?", answer: "In AA, Paper 1 has no calculator and Papers 2 and 3 require a graphic display calculator. In AI, a graphic display calculator is required for every paper." },
  ],
  relatedBanks: [
    { href: "/banks/ib-hl", label: "IB Maths AA HL past papers by topic" },
    { href: "/banks/ib-sl", label: "IB Maths AA SL past papers by topic" },
    { href: "/banks/ib-ai-hl", label: "IB Maths AI HL past papers by topic" },
    { href: "/banks/ib-ai-sl", label: "IB Maths AI SL past papers by topic" },
    { href: "/articles/ib-math-aa-formula-booklet-guide", label: "IB Maths AA formula booklet guide" },
    { href: "/articles/ib-math-ai-formula-booklet-guide", label: "IB Maths AI formula booklet guide" },
    { href: "/articles/best-ib-maths-question-banks-aa-ai", label: "Best IB Maths question banks for AA and AI" },
  ],
  sources: [
    { href: "https://www.ibo.org/globalassets/new-structure/university-admission/pdfs/dp-mathematics-analysis-and-approaches-guide-en.pdf", label: "IB: Mathematics analysis and approaches guide (first assessment 2021)" },
    { href: "https://www.ibo.org/contentassets/5895a05412144fe890312bad52b17044/subject-brief-dp-math-applications-and-interpretations-en.pdf", label: "IB: Mathematics applications and interpretation subject brief" },
    { href: "https://www.undergraduate.study.cam.ac.uk/apply/before/accepted-qualifications", label: "University of Cambridge: accepted qualifications (IB)" },
    { href: "https://www.lse.ac.uk/study-at-lse/Undergraduate/Prospective-Students/How-to-Apply/entry-requirements", label: "LSE: undergraduate entry requirements" },
  ],
};

export const REVISION_WEBSITE_GUIDES: readonly Article[] = [
  BEST_BIOLOGY,
  BEST_CHEMISTRY,
  BEST_PHYSICS,
  PASTOPIC_VS,
  IB_AA_VS_AI,
];
