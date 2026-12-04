import type { Article } from "@/lib/articles";

/**
 * IB coursework guides (IA, EE, TOK) from the 2026-12-04 competitor review (project 5). Guides only: we do not grade
 * coursework with AI, because the IB's terms claim rights over IB material used as AI input.
 *
 * Demand (Google autocomplete, 4 December 2026): "math ia topics / examples / rubric / word count", "extended essay rubric
 * 2027 / word count / topics", "tok essay titles 2027 / prompts", "tok exhibition prompts / rubric", "biology / chemistry /
 * physics ia ideas / rubric".
 *
 * Facts come from the IB's own guides and pages, read 4 December 2026 (ibo.org blocks scripted requests, so the PDFs were
 * read from archived copies of the exact ibo.org URLs cited below). Criteria are named and summarised in our own words; the
 * IB's descriptors are never copied. Never print TOK prescribed titles: they are IB material released to schools.
 */

const SOURCES = {
  passing: { href: "https://www.ibo.org/about-the-ib/what-it-means-to-be-an-ib-student/recognizing-student-achievement/about-assessment/dp-passing-criteria/", label: "IB: Diploma Programme passing criteria (updated 19 February 2026)" },
  aaGuide: { href: "https://ibo.org/globalassets/new-structure/university-admission/pdfs/subject-guides/mathematics-analysis-approaches-guide.pdf", label: "IB: Mathematics analysis and approaches guide (exploration criteria)" },
  aiGuide: { href: "https://www.ibo.org/globalassets/new-structure/university-admission/pdfs/subject-guides/mathematics-applications-interpretation-guide.pdf", label: "IB: Mathematics applications and interpretation guide" },
  aaUpdates: { href: "https://www.ibo.org/university-admission/latest-curriculum-updates/dp-mathematics-analysis-and-approaches-updates/", label: "IB: Maths AA curriculum update (first assessment 2029)" },
  eeGuide: { href: "https://ibo.org/globalassets/new-structure/university-admission/pdfs/subject-guides/extended-essay-first-assessment-2027-guide-sbs.pdf", label: "IB: Extended essay guide, first assessment 2027" },
  eeUpdates: { href: "https://www.ibo.org/university-admission/latest-curriculum-updates/dp-extended-essay-updates/", label: "IB: Extended essay updates" },
  tokGuide: { href: "https://www.ibo.org/globalassets/new-structure/university-admission/pdfs/subject-guides/theory-of-knowledge-tok-guide.pdf", label: "IB: Theory of knowledge guide (first assessment 2022)" },
  bioGuide: { href: "https://ibo.org/globalassets/new-structure/university-admission/pdfs/subject-guides/biology-guide.pdf", label: "IB: Biology guide, first assessment 2025 (scientific investigation)" },
  chemGuide: { href: "https://ibo.org/globalassets/new-structure/university-admission/pdfs/subject-guides/chemistry-guide.pdf", label: "IB: Chemistry guide, first assessment 2025" },
  physGuide: { href: "https://ibo.org/globalassets/new-structure/university-admission/pdfs/subject-guides/physics-guide.pdf", label: "IB: Physics guide, first assessment 2025" },
  integrity: { href: "https://www.ibo.org/globalassets/new-structure/programmes/shared-resources/pdfs/academic-integrity-policy-en.pdf", label: "IB: Academic integrity policy (updated March 2023)" },
};

const CALCULATOR = { href: "/grade-calculator", label: "IB points calculator (EE and TOK bonus)" };
const AI_NOTE = "If you use an AI tool while planning, follow your school's rules and the IB's academic integrity policy: say what you used it for, and never submit text you did not write.";

/* ------------------------------------------------------------------ */
/* Math IA                                                              */
/* ------------------------------------------------------------------ */

const MATH_IA: Article = {
  draft: false,
  slug: "ib-math-ia-topics-and-criteria",
  title: "IB Math IA: Topic Ideas, Structure and How the Exploration Is Marked",
  seoTitle: "IB Math IA: Topic Ideas, Criteria and Structure",
  description: "IB Math IA guide for AA and AI: the five criteria and their marks, page length, a structure that works, and 20 topic ideas that leave room for real maths.",
  eyebrow: "IB coursework",
  answer: "The Math IA (the exploration) is a 12 to 20 page piece of maths on a question you choose, marked out of 20 and worth 20% at SL and HL. Five criteria split the marks: Presentation 4, Mathematical communication 4, Personal engagement 3, Reflection 3 and Use of mathematics 6. Pick a narrow question where your course's maths does real work, not a broad topic you can only describe.",
  answerLink: { href: "/banks/ib-hl", label: "Practise IB Maths AA by topic" },
  publishedAt: "2026-12-04",
  updatedAt: "2026-12-04",
  readingMinutes: 9,
  sections: [
    {
      heading: "What the exploration is",
      paragraphs: [
        "The exploration is the internal assessment for both IB Maths courses, Analysis and Approaches (AA) and Applications and Interpretation (AI). You choose a question, work on it with maths, and write it up. Your teacher marks it and the IB moderates the marks.",
        "It is worth 20% of your final grade at SL and at HL. The guides suggest about 12 to 20 pages, double-spaced, with graphs and diagrams included. The course gives 10 to 15 hours of class time to it, and most students spend more at home.",
      ],
    },
    {
      heading: "The five criteria, in plain words",
      paragraphs: ["The exploration is marked out of 20. Here is what each criterion is really asking:"],
      bullets: [
        "A, Presentation (4 marks): the piece reads as one organised, coherent argument that a classmate could follow, and it is concise.",
        "B, Mathematical communication (4 marks): correct notation, symbols and terms; graphs, tables and variables labelled and defined.",
        "C, Personal engagement (3 marks): your own thinking shows, such as your own data, your own questions, or approaches you tried and dropped. Simply saying you find it interesting is not enough.",
        "D, Reflection (3 marks): you look back critically at results and methods, including limits and what you'd change, throughout and not just at the end.",
        "E, Use of mathematics (6 marks): the maths is relevant, correct and at the level of your course, and at HL thorough and sophisticated. This is the biggest single criterion.",
      ],
      links: [SOURCES.aaGuide, SOURCES.aiGuide],
    },
    {
      heading: "How to choose a topic",
      paragraphs: [
        "Most weak IAs fail at the topic stage. They describe a famous idea (the golden ratio, the Fibonacci sequence, the maths of music) without asking anything the student then answers. Criterion E rewards maths you do, not maths you report.",
        "A good test: write your question in one sentence ending in a question mark, then list the three techniques from your course you expect to use. If you can't name them, or they are all below your course level, narrow it or change it.",
        "Start from something you already do or know: a sport, a game, a job, your commute, a dataset from a subject you like. Personal engagement is far easier to show when the context is genuinely yours.",
      ],
    },
    {
      heading: "20 topic ideas with room for real maths",
      paragraphs: ["Treat these as starting points to narrow, not titles to copy."],
      bullets: [
        "Modelling the cooling of a cup of tea with your own temperature readings, and testing Newton's law of cooling (AA/AI, calculus or exponential models).",
        "Finding the volume of a real vase or bottle by fitting curves to its profile and using volumes of revolution (AA HL/SL calculus).",
        "Is a basketball player's 'hot hand' real? Streaks in your team's shot data against a binomial model (AI/AA statistics).",
        "Optimising the shape of a drinks can or packaging for minimum material, then comparing with real products (AA calculus).",
        "Modelling the spread of a message through a school group chat with logistic growth (AI/AA).",
        "Voronoi diagrams to decide where a new bus stop or water point should go in your town (AI SL/HL).",
        "Markov chains to find the expected length of a board game such as Snakes and Ladders (AI HL).",
        "Bezier curves: how fonts and logos are drawn, and fitting one to a letter of your choice (AA).",
        "Which mobile phone plan is cheapest for your actual usage? Piecewise and linear models (AI SL).",
        "Predicting a sprinter's time from split data with regression, and testing it on later races (AI).",
        "The maths of a penalty kick: angles and probability of scoring from different positions (AA trigonometry and probability).",
        "Comparing two loan or savings plans with geometric series and finance functions (AI SL).",
        "Modelling a rollercoaster or slide profile with polynomials and checking the gradient limits (AA).",
        "Is the queue at your canteen efficient? Simulating arrivals with a Poisson model (AI HL).",
        "Fitting a sinusoidal model to daylight hours or tides for your city and testing its error (AA/AI trigonometry).",
        "Shortest delivery route between shops in your area with graph theory (AI HL).",
        "Estimating π or an area with Monte Carlo simulation and studying how the error shrinks (AA/AI).",
        "Population of an animal species with a predator-prey differential equation model (AA/AI HL).",
        "The best launch angle for a ball when air resistance is included, compared with the textbook 45 degrees (AA HL).",
        "Testing Benford's law on a dataset you collect, such as town populations or prices (AI statistics).",
      ],
    },
    {
      heading: "A structure that works",
      paragraphs: ["There is no required template, but most strong explorations follow this shape:"],
      bullets: [
        "Introduction: the question, why it matters to you, and the plan, in under a page.",
        "Background: only the maths a classmate needs, defined once.",
        "The exploration: the maths, step by step, with each result interpreted as you go.",
        "Reflection along the way: what a result means, where an assumption breaks, what you tried that failed.",
        "Conclusion: the answer to your question, its limits, and what you'd extend.",
        "Bibliography: every source and any tool you used.",
      ],
      links: [{ href: "/articles/ib-maths-aa-vs-ai", label: "IB Maths AA vs AI" }],
    },
    {
      heading: "Common ways to lose marks",
      paragraphs: [],
      bullets: [
        "Using only maths from below your course (for example, only percentages and bar charts in AA HL).",
        "Long derivations copied from a source instead of applied to your problem.",
        "Graphs from software with no labels, units or explanation.",
        "Running far over 20 pages; concise work scores better on Presentation.",
        "Reflection only in the last paragraph.",
      ],
    },
    {
      heading: "If you start the course in 2027",
      paragraphs: [
        "The IB is updating Maths AA for first teaching in August 2027 and first assessment in May 2029. The exploration stays similar, but SL and HL will share new criteria. If you sit your exams in 2026, 2027 or 2028, the criteria above are yours.",
        AI_NOTE,
      ],
      links: [SOURCES.aaUpdates, SOURCES.integrity],
    },
  ],
  faqs: [
    { question: "How long should a Math IA be?", answer: "The IB guides suggest about 12 to 20 pages, double-spaced, including graphs and diagrams. Concise work scores better on Presentation." },
    { question: "How is the Math IA marked?", answer: "Out of 20: Presentation 4, Mathematical communication 4, Personal engagement 3, Reflection 3 and Use of mathematics 6. It is worth 20% at SL and HL." },
    { question: "Is the Math IA the same for AA and AI?", answer: "Yes, the same task and criteria A to D. Criterion E is judged against the maths of your own course and level." },
    { question: "What is a good Math IA topic?", answer: "A narrow question from your own life or interests where course-level maths does real work, such as modelling your own data, rather than a description of a famous idea." },
  ],
  relatedBanks: [
    { href: "/banks/ib-hl", label: "IB Maths AA HL question bank" },
    { href: "/banks/ib-ai-hl", label: "IB Maths AI HL question bank" },
    { href: "/articles/ib-math-aa-formula-booklet-guide", label: "IB Maths AA formula booklet guide" },
    { href: "/articles/ib-maths-aa-vs-ai", label: "IB Maths AA vs AI" },
  ],
  sources: [SOURCES.aaGuide, SOURCES.aiGuide, SOURCES.aaUpdates, SOURCES.integrity],
};

/* ------------------------------------------------------------------ */
/* Extended Essay 2027                                                  */
/* ------------------------------------------------------------------ */

const EXTENDED_ESSAY: Article = {
  draft: false,
  slug: "ib-extended-essay-guide-2027",
  title: "IB Extended Essay 2027: New Criteria, Word Count and Choosing a Research Question",
  seoTitle: "Extended Essay 2027: New Criteria and Word Count",
  description: "The new IB Extended Essay for May 2027: criteria A to E and their 30 marks, the 4,000 and 500 word limits, the RPF and viva, and picking a research question.",
  eyebrow: "IB coursework",
  answer: "From May 2027 the Extended Essay is marked out of 30 on five criteria: Framework for the essay 6, Knowledge and understanding 6, Analysis and line of argument 6, Discussion and evaluation 8, and Reflection 4. The essay has a 4,000-word limit and the reflective statement a 500-word limit, written on the new reflection and progress form (RPF). Your EE grade combines with TOK for up to 3 bonus points, and an E fails the Diploma.",
  answerLink: CALCULATOR,
  publishedAt: "2026-12-04",
  updatedAt: "2026-12-04",
  readingMinutes: 9,
  comparison: {
    caption: "Extended Essay criteria: first assessment 2027 vs the previous guide",
    headings: ["Criterion", "From May 2027 (30 marks)", "Until November 2026 (34 marks)"],
    rows: [
      { label: "A", pastPaperPrep: "Framework for the essay: 6", competitor: "Focus and method: 6" },
      { label: "B", pastPaperPrep: "Knowledge and understanding: 6", competitor: "Knowledge and understanding: 6" },
      { label: "C", pastPaperPrep: "Analysis and line of argument: 6", competitor: "Critical thinking: 12" },
      { label: "D", pastPaperPrep: "Discussion and evaluation: 8", competitor: "Presentation: 4" },
      { label: "E", pastPaperPrep: "Reflection: 4 (reflective statement only)", competitor: "Engagement: 6" },
    ],
  },
  sections: [
    {
      heading: "Which guide applies to you",
      paragraphs: [
        "The IB published a new Extended Essay guide for first assessment in May 2027. If you submit for the May 2027 session or later, it is yours. Students finishing in November 2026 use the previous guide.",
        "The essay is still a 4,000-word independent piece of research supervised by a teacher, graded A to E, and it still combines with TOK for bonus points.",
      ],
      links: [SOURCES.eeUpdates],
    },
    {
      heading: "The new criteria, in plain words",
      paragraphs: ["Criteria A to D are applied to the whole essay. Criterion E is applied only to your reflective statement."],
      bullets: [
        "A, Framework for the essay (6): a focused research question, a method and sources that suit it, and a structure that holds together.",
        "B, Knowledge and understanding (6): accurate, relevant knowledge of your topic and the subject's terms and methods.",
        "C, Analysis and line of argument (6): you analyse your evidence and build a clear argument towards an answer, rather than reporting.",
        "D, Discussion and evaluation (8): you weigh your evidence, sources and method, consider limits and alternatives, and reach a supported conclusion. It carries the most marks.",
        "E, Reflection (4): your 500-word reflective statement on how your thinking and skills developed through the process.",
      ],
      links: [SOURCES.eeGuide],
    },
    {
      heading: "What else changed in 2027",
      paragraphs: [],
      bullets: [
        "The reflection and progress form (RPF) replaces the RPPF. The reflective statement, up to 500 words, is written on it after you finish.",
        "Three reflection sessions with your supervisor are mandatory. The last is a short concluding interview, the viva voce.",
        "Two pathways: a subject-focused essay or an interdisciplinary essay drawing on two DP subjects. World studies essays now sit in the interdisciplinary pathway.",
        "Supervision stays at 3 to 5 hours in total, and the IB expects about 40 hours of your own work.",
      ],
    },
    {
      heading: "Word count",
      paragraphs: [
        "The essay can be up to 4,000 words; examiners stop reading at that point, so anything past it earns nothing. The bibliography and the usual items the guide lists don't count. The reflective statement has its own 500-word limit.",
        "The limit is a ceiling, not a target, but a strong essay usually needs most of it to analyse and evaluate properly.",
      ],
    },
    {
      heading: "Choosing a research question",
      paragraphs: [
        "The research question drives criterion A, and a good one makes C and D possible. It should be narrow enough to answer in 4,000 words, open enough to argue about, and answerable with sources or data you can actually get.",
        "Narrowing usually takes three steps. Take a broad interest (\"social media and politics\"), pin it to one case (\"Instagram in the 2024 UK election\"), then to one measurable question (\"To what extent did party Instagram posts in the 2024 UK general election target first-time voters?\"). The last version tells the examiner your scope, your evidence and the shape of your argument.",
        "Before you commit, write a one-page plan: the question, three sources or a data plan, and the counter-argument you expect. If any of those is missing, the question isn't ready.",
      ],
    },
    {
      heading: "A realistic timeline",
      paragraphs: [],
      bullets: [
        "Months 1–2: topic, reading, draft research question; first reflection session.",
        "Months 3–5: research or experiment, notes, an outline with your argument in one paragraph.",
        "Month 6: full draft, interim reflection session and your supervisor's feedback.",
        "Month 7: final essay, references checked, then the viva voce and your reflective statement on the RPF.",
      ],
    },
    {
      heading: "Grades and bonus points",
      paragraphs: [
        "The IB doesn't publish fixed mark ranges for grades A to E; senior examiners set the boundaries each session. Your EE grade then pairs with your TOK grade: two A grades or an A and a B give 3 bonus points, and an E in either is a failing condition, whatever your total. Our calculator shows every combination.",
        AI_NOTE,
      ],
      links: [CALCULATOR, SOURCES.passing, SOURCES.integrity],
    },
  ],
  faqs: [
    { question: "What is the Extended Essay word count?", answer: "Up to 4,000 words for the essay and up to 500 words for the reflective statement. Examiners stop reading at 4,000 words." },
    { question: "How is the new Extended Essay marked?", answer: "From May 2027, out of 30: Framework 6, Knowledge and understanding 6, Analysis and line of argument 6, Discussion and evaluation 8, Reflection 4." },
    { question: "What replaced the RPPF?", answer: "The reflection and progress form (RPF). It records three mandatory reflection sessions, the last a viva voce, and holds your 500-word reflective statement." },
    { question: "How many bonus points can the EE give?", answer: "Together with TOK, up to 3. An A and an A or B gives 3; an E in either fails the Diploma." },
  ],
  relatedBanks: [
    { href: "/articles/tok-essay-and-exhibition-2027", label: "TOK essay and exhibition guide" },
    { href: "/articles/ib-may-2027-exam-schedule", label: "IB May 2027 exam schedule" },
    { href: "/ib", label: "IB question banks by topic" },
  ],
  sources: [SOURCES.eeGuide, SOURCES.eeUpdates, SOURCES.passing, SOURCES.integrity],
};

/* ------------------------------------------------------------------ */
/* TOK essay and exhibition                                             */
/* ------------------------------------------------------------------ */

const TOK: Article = {
  draft: false,
  slug: "tok-essay-and-exhibition-2027",
  title: "TOK Essay and Exhibition 2027: How They're Marked and How to Plan Them",
  seoTitle: "TOK Essay and Exhibition 2027: Marking and Planning",
  description: "TOK for May and November 2027: the 1,600-word essay on a prescribed title, the 950-word exhibition on one of 35 prompts, how each is marked and how to plan.",
  eyebrow: "IB coursework",
  answer: "TOK has two assessments, each marked out of 10. The essay, on one of six prescribed titles, is up to 1,600 words, is marked by the IB and counts for two-thirds. The exhibition shows three objects linked to one of 35 IA prompts, in up to 950 words, is marked by your teacher and counts for one-third. The prescribed titles go to schools six months before the submission deadline, so ask your coordinator for yours.",
  answerLink: CALCULATOR,
  publishedAt: "2026-12-04",
  updatedAt: "2026-12-04",
  readingMinutes: 8,
  comparison: {
    caption: "TOK assessment at a glance (TOK guide, first assessment 2022, still current for 2027)",
    headings: ["", "TOK essay", "TOK exhibition"],
    rows: [
      { label: "Marked by", pastPaperPrep: "IB examiners (external)", competitor: "Your teacher, moderated by the IB (internal)" },
      { label: "Weight", pastPaperPrep: "Two-thirds", competitor: "One-third" },
      { label: "Marks", pastPaperPrep: "10", competitor: "10" },
      { label: "Task", pastPaperPrep: "One of six prescribed titles", competitor: "Three objects, one of 35 IA prompts" },
      { label: "Length", pastPaperPrep: "Up to 1,600 words", competitor: "Up to 950 words" },
    ],
  },
  sections: [
    {
      heading: "Has TOK changed for 2027?",
      paragraphs: [
        "No. The current TOK guide was first assessed in 2022 and still applies to the May and November 2027 sessions. What changes each session is the list of six prescribed essay titles.",
        "We don't reproduce the titles: they are IB material, released to schools on the Programme Resource Centre six months before the submission deadline. Your TOK teacher or coordinator will have them.",
      ],
      links: [SOURCES.tokGuide],
    },
    {
      heading: "How the essay is marked",
      paragraphs: [
        "The essay is marked holistically out of 10, not criterion by criterion. The guide frames it as one driving question: does the essay offer a \"clear, coherent and critical exploration\" of the title? In practice that means you answer the title as set, with a clear argument, real examples and counterclaims that you evaluate.",
        "Essays in the top band stay focused on the title's own words, use specific examples, weigh perspectives and say what follows from them. Lower bands describe, drift from the title or use generic examples.",
      ],
    },
    {
      heading: "Planning the essay in five steps",
      paragraphs: [],
      bullets: [
        "Unpack the title: underline its key terms and write what each could mean. Many titles hinge on one word such as \"certainty\", \"should\" or \"always\".",
        "Pick your areas of knowledge. If the title names them, use those; if not, choose two that give a real contrast.",
        "Find specific examples you understand well: a named experiment, a historical debate, a case from your own subjects. Avoid stock examples every essay uses.",
        "Plan claim, counterclaim and evaluation for each area, then a conclusion that answers the title and states its limits.",
        "Write to about 1,550 words, then cut. Examiners stop at 1,600.",
      ],
    },
    {
      heading: "How the exhibition works",
      paragraphs: [
        "You choose one of the 35 IA prompts in the TOK guide and three objects that show how TOK appears in the world around you. Each object needs a specific real-world context, such as your grandmother's recipe book rather than \"a book\", and a commentary on how it links to the prompt. The whole exhibition is up to 950 words and marked out of 10 by your teacher.",
        "Strong exhibitions choose objects that each say something different about the prompt, justify why each object was included, and quote the prompt's exact words.",
      ],
    },
    {
      heading: "Common mistakes",
      paragraphs: [],
      bullets: [
        "Answering a different, easier question than the prescribed title.",
        "Examples that are famous but vague (\"Einstein proved Newton wrong\").",
        "Counterclaims that are stated but not evaluated.",
        "Exhibition objects that are generic types, not specific objects with a context.",
        "Linking each exhibition object to a different prompt; all three must use the same one.",
      ],
    },
    {
      heading: "TOK grades and bonus points",
      paragraphs: [
        "Your TOK grade (A to E) comes from both parts and pairs with your Extended Essay grade for up to 3 bonus points. An E in TOK is a failing condition for the Diploma.",
        AI_NOTE,
      ],
      links: [CALCULATOR, SOURCES.passing, SOURCES.integrity],
    },
  ],
  faqs: [
    { question: "What is the TOK essay word limit?", answer: "1,600 words. The exhibition has a separate limit of 950 words." },
    { question: "Where can I find the TOK prescribed titles for May 2027?", answer: "From your school. The IB releases them to schools on its Programme Resource Centre six months before the submission deadline." },
    { question: "How many IA prompts are there for the TOK exhibition?", answer: "35, listed in the TOK guide. You pick one and link all three objects to it." },
    { question: "How much is the TOK essay worth?", answer: "Two-thirds of the TOK grade; the exhibition is one-third. Each is marked out of 10." },
  ],
  relatedBanks: [
    { href: "/articles/ib-extended-essay-guide-2027", label: "Extended Essay 2027 guide" },
    { href: "/articles/ib-may-2027-exam-schedule", label: "IB May 2027 exam schedule" },
    { href: "/ib", label: "IB question banks by topic" },
  ],
  sources: [SOURCES.tokGuide, SOURCES.passing, SOURCES.integrity],
};

/* ------------------------------------------------------------------ */
/* Science IA                                                           */
/* ------------------------------------------------------------------ */

const SCIENCE_IA: Article = {
  draft: false,
  slug: "ib-science-ia-biology-chemistry-physics",
  title: "IB Biology, Chemistry and Physics IA: Criteria, Ideas and a Plan That Works",
  seoTitle: "IB Science IA: Biology, Chemistry, Physics Criteria",
  description: "The IB science IA for Biology, Chemistry and Physics: four criteria worth 6 marks each, the 3,000-word limit, group rules, a plan and 18 investigation ideas.",
  eyebrow: "IB coursework",
  answer: "In Biology, Chemistry and Physics (first assessment 2025), the internal assessment is one scientific investigation: a report of up to 3,000 words, worth 20% at SL and HL, with about 10 hours of class time. Four criteria are each worth 6 marks: Research design, Data analysis, Conclusion and Evaluation, for 24 in total. You may work in a group of up to three, but each student's investigation must be their own.",
  answerLink: { href: "/banks/ib-biology-hl", label: "Practise IB Biology by topic" },
  publishedAt: "2026-12-04",
  updatedAt: "2026-12-04",
  readingMinutes: 8,
  sections: [
    {
      heading: "The same IA in all three sciences",
      paragraphs: [
        "Since the new science courses (first assessment 2025), Biology, Chemistry and Physics share one internal assessment, the scientific investigation, with the same criteria and rules. It is worth 20% of your grade at SL and at HL, and the course sets aside about 10 hours for it.",
        "The report can be up to 3,000 words. Charts, diagrams, data tables, equations and calculations are among the items that don't count towards it.",
      ],
      links: [SOURCES.bioGuide],
    },
    {
      heading: "The four criteria, in plain words",
      paragraphs: ["Each criterion is worth 6 marks, 24 in total:"],
      bullets: [
        "Research design: a focused research question in context, and a method that would let someone else repeat your work, with variables controlled and enough data planned.",
        "Data analysis: raw data recorded clearly, processed correctly, with uncertainties handled and graphs that fit the question.",
        "Conclusion: an answer to your research question that your analysis supports, set against accepted science.",
        "Evaluation: the strengths and weaknesses of your method, how they affected the result, and realistic improvements.",
      ],
    },
    {
      heading: "Working in a group",
      paragraphs: [
        "Collaboration is optional. Groups can have up to three students, but each student must run an individual investigation: either a different independent variable, or the same independent variable with a different dependent variable. You each write your own report.",
      ],
    },
    {
      heading: "A plan that works",
      paragraphs: [],
      bullets: [
        "Choose one independent variable you can change over at least five values, and one dependent variable you can measure precisely.",
        "Run a quick pilot. It tells you whether your range, timing and equipment work before you spend your hours.",
        "Plan repeats (three or more per value) and list every control variable and how you keep it fixed.",
        "Record raw data with units and uncertainties as you go; photos of your setup help when you write the method.",
        "Analyse with the right tool: a line of best fit with error bars, a statistical test in Biology, a gradient with its uncertainty in Physics.",
        "Write the evaluation from your actual problems, not a generic list.",
      ],
    },
    {
      heading: "18 investigation ideas",
      paragraphs: ["Narrow any of these into one variable you can control and measure."],
      bullets: [
        "Biology: how temperature affects the rate of catalase activity in potato tissue.",
        "Biology: how light intensity affects the rate of photosynthesis in pondweed, by oxygen bubbles or a sensor.",
        "Biology: how salt concentration affects the mass change of potato cylinders (osmosis).",
        "Biology: how caffeine concentration affects the heart rate of Daphnia.",
        "Biology: how the antibacterial effect of garlic extract changes with concentration (zone of inhibition).",
        "Biology: how distance from a path affects the abundance of a plant species, using quadrats.",
        "Chemistry: how temperature affects the rate of reaction of magnesium with hydrochloric acid.",
        "Chemistry: how the vitamin C content of orange juice changes with storage time, by titration.",
        "Chemistry: how concentration affects the electrical conductivity of a salt solution.",
        "Chemistry: how the type of fuel affects its enthalpy of combustion, by calorimetry.",
        "Chemistry: how pH affects the rate at which an antacid tablet neutralises acid.",
        "Chemistry: how the concentration of a dye affects absorbance (Beer–Lambert, with a colorimeter).",
        "Physics: how the length of a pendulum affects its period, and measuring g.",
        "Physics: how drop height affects the bounce height of a ball at different temperatures.",
        "Physics: how the temperature of a wire affects its resistance.",
        "Physics: how the number of turns affects the strength of an electromagnet.",
        "Physics: how the angle of a ramp affects the speed of a rolling cylinder.",
        "Physics: how the thickness of a material affects its absorption of light or sound.",
      ],
    },
    {
      heading: "Common ways to lose marks",
      paragraphs: [],
      bullets: [
        "A research question with no clear independent and dependent variable.",
        "Too few data points or no repeats, so no trend can be trusted.",
        "Uncertainties ignored or quoted without being used.",
        "A conclusion that claims more than the data shows.",
        "An evaluation that lists errors such as \"human error\" without saying how they affected your result.",
      ],
    },
    {
      heading: "Using AI and outside help",
      paragraphs: [AI_NOTE],
      links: [SOURCES.integrity],
    },
  ],
  faqs: [
    { question: "How many words is the IB science IA?", answer: "Up to 3,000 words for the report. Charts, data tables, equations and calculations don't count." },
    { question: "How is the IB Biology, Chemistry or Physics IA marked?", answer: "Out of 24: Research design, Data analysis, Conclusion and Evaluation, 6 marks each. It is worth 20% at SL and HL." },
    { question: "Can I do the science IA in a group?", answer: "Yes, in a group of up to three, but each student must investigate a different variable and write their own report." },
    { question: "Is the IA the same in Biology, Chemistry and Physics?", answer: "Yes. Since first assessment 2025, the three sciences share the same scientific investigation and criteria." },
  ],
  relatedBanks: [
    { href: "/banks/ib-biology-hl", label: "IB Biology HL question bank" },
    { href: "/banks/ib-chemistry-hl", label: "IB Chemistry HL question bank" },
    { href: "/banks/ib-physics-hl", label: "IB Physics HL question bank" },
    { href: "/articles/ib-physics-data-booklet-guide", label: "IB Physics data booklet guide" },
  ],
  sources: [SOURCES.bioGuide, SOURCES.chemGuide, SOURCES.physGuide, SOURCES.integrity],
};

export const IB_COURSEWORK_GUIDES: readonly Article[] = [EXTENDED_ESSAY, MATH_IA, TOK, SCIENCE_IA];
