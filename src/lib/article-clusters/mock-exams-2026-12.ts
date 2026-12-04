import type { Article } from "@/lib/articles";

/**
 * Mock-exam guides and the IB May 2027 schedule (2026-12-04), from the December SEO health check: "ib mock exams" and "igcse mock exams" pick up
 * in December and January, and we had no page for either. Both are method guides, built on facts from our own paper
 * pages (session names, timers, self-marking); no competitor claims.
 */

const CAMBRIDGE_MOCKS = { href: "https://www.cambridgeinternational.org/programmes-and-qualifications/developing-digital-exams/digital-mocks-service/", label: "Cambridge International: Digital Mocks Service" };
const CAMBRIDGE_MOCKS_2027 = { href: "https://www.cambridgeinternational.org/programmes-and-qualifications/developing-digital-exams/digital-mocks-service/january-2027/", label: "Cambridge International: Digital Mocks Service, January 2027 series" };
const SME_MOCKS = { href: "https://www.savemyexams.com/study-tools/mock-exams/", label: "Save My Exams: mock exams" };
const SME_PRICES = { href: "https://www.savemyexams.com/join/", label: "Save My Exams: plans and prices" };
const RV_GOLD = { href: "https://www.revisionvillage.com/revision-village-gold/", label: "Revision Village: Gold plans" };
const IB_SCHEDULE_PAGE = { href: "https://www.ibo.org/programmes/diploma-programme/assessment-and-exams/exam-schedule/", label: "IB: DP and CP exam schedules" };

const IGCSE_MOCKS: Article = {
  draft: false,
  slug: "igcse-mock-exams-past-papers",
  title: "IGCSE Mock Exams: How to Build a Mock From Past Papers",
  seoTitle: "IGCSE Mock Exams: Build a Mock From Past Papers",
  description: "How to prepare for IGCSE mocks, or set your own: which Cambridge past papers to pick, how to time and mark them, and how to turn the result into a revision plan.",
  eyebrow: "Cambridge IGCSE",
  answer: "An IGCSE mock is a full set of past papers sat under exam conditions, set by your school in the months before the May/June series. To build your own, pick the most recent series you haven't seen, take the same papers you'll sit (Core or Extended, the same paper numbers), time each one to its real length, and mark it with the official mark scheme. Then fix the topics that cost the most marks.",
  answerLink: { href: "/past-papers/igcse", label: "Find IGCSE past papers by subject" },
  publishedAt: "2026-12-04",
  updatedAt: "2026-12-04",
  readingMinutes: 6,
  sections: [
    {
      heading: "Pick the right papers",
      paragraphs: ["A mock only tells you something if the papers are new to you and match your real entry:"],
      bullets: [
        "Use the most recent series you haven't done. Save one unseen series per subject for your mock, and practise from older years until then.",
        "Match your entry: Core or Extended, and the same paper numbers you'll sit in May/June (for example Paper 2 and Paper 4 in Maths 0580 Extended).",
        "Take both papers from the same series and variant, so the mock looks like one real sitting.",
        "Check the syllabus years. If your syllabus changed recently, older papers may include topics that are no longer tested.",
      ],
      links: [
        { href: "/past-papers/igcse-maths-0580", label: "IGCSE Maths 0580 past papers" },
        { href: "/past-papers/igcse-physics-0625", label: "IGCSE Physics 0625 past papers" },
      ],
    },
    {
      heading: "Sit it like the real thing",
      paragraphs: [
        "Print the paper or work on paper next to the screen, put your phone in another room, and use only what the exam allows: your calculator, ruler and pen. Each paper page on PastPaperPrep (our site) has a timer already set to that paper's real length, and the mark scheme one tap away for afterwards.",
        "Do the papers on separate days if your exams are on separate days. Two papers back to back is harder than the real timetable and tells you less.",
      ],
    },
    {
      heading: "Mark it honestly",
      paragraphs: [
        "Mark with the official mark scheme, not from memory. Give method marks only where the scheme lists them, and take off accuracy marks for a wrong final answer even if the method was right.",
        "On supported papers, 'Mark this paper' lets you enter your marks question by question and shows which topics cost you marks, so you don't have to sort them by hand.",
      ],
    },
    {
      heading: "Turn the result into a grade, roughly",
      paragraphs: [
        "Cambridge sets new grade thresholds for every series, so use the thresholds for the series you sat, not a fixed percentage. Treat it as a rough guide: a mock taken in January, before you've finished revising, usually scores below your final result.",
      ],
      links: [{ href: "/articles/igcse-grade-thresholds-how-many-marks-for-an-a-star", label: "IGCSE grade thresholds: how many marks for an A*" }],
    },
    {
      heading: "Cambridge's own digital mocks",
      paragraphs: [
        "Cambridge also runs a Digital Mocks Service built from past-paper content. Only schools can book it, not individual students. The January 2027 series runs from 18 January to 14 March 2027, and for IGCSE sciences it covers only the multiple-choice papers of Biology 0610, Chemistry 0620 and Physics 0625. For your other papers, build the mock yourself as above.",
      ],
      links: [CAMBRIDGE_MOCKS_2027],
    },
    {
      heading: "After the mock: fix the biggest topics",
      paragraphs: [
        "List every lost mark by topic and add them up. The two or three topics at the top of that list are your next few weeks. Practise them with past-paper questions sorted by topic, then retest with a different series' paper a few weeks later.",
      ],
      links: [
        { href: "/banks/igcse", label: "IGCSE Maths 0580 questions by topic" },
        { href: "/articles/igcse-maths-0580-most-tested-topics", label: "IGCSE Maths 0580 most-tested topics" },
      ],
    },
  ],
  faqs: [
    { question: "When are IGCSE mock exams?", answer: "Your school sets them, so dates vary; most hold them in the months before the May/June series. Cambridge's own digital mocks, which schools book, run from 18 January to 14 March 2027." },
    { question: "Are IGCSE mocks harder than the real exam?", answer: "They use real past papers, so the questions are the same standard. Scores are often lower because you sit them before you've finished revising." },
    { question: "Which past paper should I use for a mock?", answer: "The most recent series you haven't seen, with the same paper numbers and tier (Core or Extended) as your real entry." },
  ],
  relatedBanks: [
    { href: "/cambridge-igcse", label: "Cambridge IGCSE questions by topic" },
    { href: "/banks/igcse", label: "IGCSE Maths 0580 by topic" },
    { href: "/banks/igcse-physics-0625", label: "IGCSE Physics 0625 by topic" },
  ],
  sources: [CAMBRIDGE_MOCKS, CAMBRIDGE_MOCKS_2027],
};

const IB_MOCKS: Article = {
  draft: false,
  slug: "ib-mock-exams-past-papers",
  title: "IB Mock Exams: How to Build a Mock From Past Papers",
  seoTitle: "IB Mock Exams: Build a Mock From Past Papers",
  description: "How to prepare for IB mocks, or set your own: which past papers and time zones to use, how to time and mark them, and how to plan the months before May.",
  eyebrow: "IB Diploma",
  answer: "IB mocks are full past papers your school sets in the months before the May exams. To build your own, pick a recent session you haven't seen, use your level (HL or SL) and one time zone, time every paper to its real length, and mark it with that paper's markscheme. Then spend the weeks after on the topics that cost the most marks.",
  answerLink: { href: "/past-papers/ib", label: "Find IB past papers by subject" },
  publishedAt: "2026-12-04",
  updatedAt: "2026-12-04",
  readingMinutes: 6,
  sections: [
    {
      heading: "Pick the right papers",
      paragraphs: ["A mock only tells you something if the papers are new to you and match your real entry:"],
      bullets: [
        "Use a recent session you haven't seen. Keep one unseen May session per subject for your mock.",
        "Use your own level. HL and SL papers are different, and some HL papers, like Maths Paper 3, have no SL version.",
        "Take every paper from the same session and time zone (TZ1 or TZ2). The two time zones are different papers, so the other one is a second, unseen mock.",
        "Check the course. Biology, Chemistry and Physics changed for first exams in 2025, so older papers include some topics that are no longer on the course.",
      ],
      links: [
        { href: "/articles/ib-science-past-papers-current-course-compatibility", label: "Which IB science past papers fit the current course" },
        { href: "/past-papers/ib-math-aa-hl", label: "IB Maths AA HL past papers" },
      ],
    },
    {
      heading: "Sit it like the real thing",
      paragraphs: [
        "Work on paper, with the formula or data booklet you'll have in the exam and the right calculator rules: Maths AA Paper 1 is non-calculator. Each paper page on PastPaperPrep (our site) has a timer set to that paper's real length, and the markscheme one tap away.",
        "Follow your real timetable if you can. Papers 1 and 2 are often on different days, and sitting them back to back is harder than the exam.",
      ],
      links: [{ href: "/articles/ib-math-aa-formula-booklet-guide", label: "IB Maths AA formula booklet guide" }],
    },
    {
      heading: "Mark it with the markscheme",
      paragraphs: [
        "Award only what the markscheme lists. In Maths it splits marks into M (method), A (accuracy) and R (reasoning), with rules for carrying an error forward; in the sciences, follow its list of accepted points. Be strict: a generous mock mark helps no one.",
        "On supported papers, 'Mark this paper' lets you enter your marks by question and shows which topics cost you marks.",
      ],
    },
    {
      heading: "What the mock score means",
      paragraphs: [
        "Grade boundaries change every session, and your final grade also includes the internal assessment, so a mock paper score is only a rough guide. What it does show clearly is which topics and question types lose you marks.",
      ],
    },
    {
      heading: "Past papers or bought mock papers?",
      paragraphs: [
        "Some sites sell original mock papers written in the IB style. On 4 December 2026, Save My Exams included mock exams in its Essential plan ($96 a year, US prices), and Revision Village's Gold plan ($249 one-off for one course) included its own Maths mock papers and a prediction exam. They're useful once you've run out of unseen past papers. Real past papers come first, though: they're what the IB actually set and marked.",
      ],
      links: [SME_PRICES, RV_GOLD],
    },
    {
      heading: "After the mock: the months before May",
      paragraphs: [
        "Sort every lost mark by topic and fix the top two or three first, with past-paper questions on just those topics. Retest with the other time zone's paper a few weeks later, and leave April for full timed papers.",
      ],
      links: [
        { href: "/articles/ib-may-2027-exam-schedule", label: "IB May 2027 exam schedule" },
        { href: "/articles/improve-ib-grades-past-paper-practice", label: "How to improve IB grades with past papers" },
        { href: "/banks/ib-hl", label: "IB Maths AA HL questions by topic" },
      ],
    },
  ],
  faqs: [
    { question: "When are IB mock exams?", answer: "Your school sets them, so dates vary; most hold them in the months before May. The May 2027 exams themselves run from 23 April to 18 May 2027." },
    { question: "Should I use TZ1 or TZ2 papers for a mock?", answer: "Either, but take every paper from the same session and time zone. Keep the other time zone as a second unseen mock." },
    { question: "Do IB mock results count?", answer: "No, mocks aren't part of the IB grade, though schools often use them for predicted grades." },
  ],
  relatedBanks: [
    { href: "/ib", label: "IB questions by topic" },
    { href: "/banks/ib-hl", label: "IB Maths AA HL by topic" },
    { href: "/banks/ib-chemistry-hl", label: "IB Chemistry HL by topic" },
  ],
  sources: [IB_SCHEDULE_PAGE, SME_MOCKS, SME_PRICES, RV_GOLD],
};

const IB_MAY_2026_PDF = { href: "https://www.ibo.org/globalassets/new-structure/programmes/dp/pdfs/may-2026-examination-schedule.pdf", label: "IB: May 2026 examination schedule, with the planning note for 2027 (PDF)" };
const IB_MAY_2027_COPY = { href: "https://mhsib.weebly.com/uploads/1/3/8/5/138557084/may_2027_final_examination_schedule.pdf", label: "The IB's May 2027 examination schedule, final version, as published by a school (PDF)" };
const IB_RESULTS_FAQ = { href: "https://www.ibo.org/programmes/diploma-programme/assessment-and-exams/getting-results/assessment-faq/", label: "IB: assessment FAQ (results release times)" };

/**
 * IB May 2027 schedule (2026-12-04). ibo.org has no May 2027 PDF yet (its schedule page lists up to November 2026, and
 * the guessed PDF URLs 404). The IB's "FINAL VERSION" May 2027 document has gone to schools; two school-hosted copies
 * were read and the morning/afternoon split cross-checked against a third school's timetable. The copy says to confirm
 * with the coordinator. Results: the IB FAQ's standing rule, 12.00 GMT on 6 July for May sessions.
 */
const IB_MAY_2027: Article = {
  draft: false,
  slug: "ib-may-2027-exam-schedule",
  title: "IB May 2027 Exam Schedule: Dates for Maths, Sciences and More",
  seoTitle: "IB May 2027 Exam Schedule: Dates by Subject",
  description: "IB May 2027 exam dates for Maths AA and AI, Physics, Chemistry, Biology, Economics, Business Management and Computer Science, with start times and results day.",
  eyebrow: "IB Diploma",
  answer: "The IB's final May 2027 timetable runs from Friday 23 April to Tuesday 18 May 2027. Only two small SL papers sit on 23 April; the main timetable starts on Monday 26 April. Physics is on 28 and 29 April, Chemistry on 5 and 6 May, Biology on 10 and 11 May, Economics on 11 and 12 May and Maths on 13 and 14 May, with Maths HL Paper 3 the last paper of the session on 18 May. Results go live on 6 July 2027.",
  answerLink: { href: "/past-papers/ib", label: "Practise with IB past papers" },
  publishedAt: "2026-12-04",
  updatedAt: "2026-12-04",
  readingMinutes: 5,
  sections: [
    {
      heading: "Where these dates come from",
      paragraphs: [
        "The IB has sent schools the final version of the May 2027 timetable, but on 4 December 2026 its public exam-schedule page still listed files only up to November 2026. The dates below are from that final version, as published by schools for their students. Your IB coordinator has the official copy and your school's exact start times, so check with them.",
      ],
      links: [IB_SCHEDULE_PAGE],
    },
    {
      heading: "Sciences",
      paragraphs: ["Physics comes first and Biology last, about two weeks apart:"],
      bullets: [
        "Physics: Paper 1 (1A and 1B) Wednesday 28 April, afternoon; Paper 2 Thursday 29 April, morning.",
        "Chemistry: Paper 1 Wednesday 5 May, afternoon; Paper 2 Thursday 6 May, morning.",
        "Biology: Paper 1 Monday 10 May, afternoon; Paper 2 Tuesday 11 May, morning.",
        "Lengths are the same in all three: Paper 1 is 2 hours at HL and 1 hour 30 at SL; Paper 2 is 2 hours 30 at HL and 1 hour 30 at SL.",
      ],
      links: [
        { href: "/past-papers/ib-physics-hl", label: "IB Physics HL past papers" },
        { href: "/past-papers/ib-chemistry-hl", label: "IB Chemistry HL past papers" },
        { href: "/past-papers/ib-biology-hl", label: "IB Biology HL past papers" },
      ],
    },
    {
      heading: "Maths AA and AI",
      paragraphs: [
        "Both Maths courses sit at the same times. Paper 1 is on Thursday 13 May (afternoon) and Paper 2 on Friday 14 May (morning): 2 hours each at HL, 1 hour 30 at SL. HL Paper 3 (1 hour 15) is on Tuesday 18 May in the afternoon, the last paper of the whole session, so HL students get the weekend and the Monday after Paper 2 to prepare for it.",
      ],
      links: [
        { href: "/past-papers/ib-math-aa-hl", label: "IB Maths AA HL past papers" },
        { href: "/past-papers/ib-math-ai-hl", label: "IB Maths AI HL past papers" },
      ],
    },
    {
      heading: "Economics, Business Management and Computer Science",
      paragraphs: ["Business Management and Computer Science fall in the first week; Economics is in the third:"],
      bullets: [
        "Economics: Paper 2 comes first, Tuesday 11 May, afternoon (1 hour 45); then Paper 1 (1 hour 15) and HL Paper 3 (1 hour 45) on Wednesday 12 May, morning.",
        "Business Management: Paper 1 (1 hour 30) and HL Paper 3 (1 hour 15) Tuesday 27 April, afternoon; Paper 2 Wednesday 28 April, morning (1 hour 45 at HL, 1 hour 30 at SL).",
        "Computer Science, the new course first examined in 2027: Paper 1 Friday 30 April, afternoon; Paper 2 Monday 3 May, morning (2 hours each at HL, 1 hour 15 at SL).",
      ],
      links: [
        { href: "/past-papers/ib-economics-hl", label: "IB Economics HL past papers" },
        { href: "/past-papers/ib-business-management-hl", label: "IB Business Management HL past papers" },
      ],
    },
    {
      heading: "What time the papers start",
      paragraphs: [
        "Morning and afternoon start times depend on your school's exam zone and are local times. For example, schools in the UK start at 9.00 am and 1.00 pm, in Singapore and Hong Kong at 9.30 am and 1.30 pm, and in most of the Americas at 8.30 am and 12.30 pm.",
      ],
    },
    {
      heading: "What moved since 2026",
      paragraphs: [
        "Most subjects sit about a day earlier than in May 2026, but Chemistry moves from 15 and 18 May to 5 and 6 May, so Chemistry students lose about ten days of revision compared with last year's cohort. The session also ends two days earlier: Maths HL Paper 3 was on 20 May in 2026.",
      ],
      links: [IB_MAY_2026_PDF],
    },
    {
      heading: "Results day",
      paragraphs: [
        "The IB releases May-session results on its candidate website from 12.00 GMT on 6 July, so May 2027 results arrive on Tuesday 6 July 2027. Your coordinator gives you the personal code and PIN to log in.",
      ],
      links: [IB_RESULTS_FAQ],
    },
    {
      heading: "Plan your revision around it",
      paragraphs: [
        "Count back from your own first paper, not from 23 April. Leave the last two weeks before it for full timed papers, and use the gaps between your subjects for the topics your mocks showed were weakest. Every IB paper page on PastPaperPrep (our site) opens free with its markscheme and a timer set to the real length.",
      ],
      links: [
        { href: "/articles/ib-mock-exams-past-papers", label: "IB mock exams: build a mock from past papers" },
        { href: "/articles/improve-ib-grades-past-paper-practice", label: "How to improve IB grades with past papers" },
      ],
    },
  ],
  faqs: [
    { question: "When do the IB May 2027 exams start?", answer: "Friday 23 April 2027, with two SL papers that afternoon. The main timetable starts on Monday 26 April." },
    { question: "When is the last IB exam in May 2027?", answer: "Maths AA and AI HL Paper 3, on the afternoon of Tuesday 18 May 2027." },
    { question: "When are IB May 2027 results released?", answer: "From 12.00 GMT on Tuesday 6 July 2027, on the IB candidate website." },
    { question: "Is the May 2027 schedule final?", answer: "Yes. The version schools have is marked final, though the IB had not posted it on its public schedule page by 4 December 2026. Confirm your times with your IB coordinator." },
  ],
  relatedBanks: [
    { href: "/ib", label: "IB questions by topic" },
    { href: "/banks/ib-hl", label: "IB Maths AA HL by topic" },
    { href: "/banks/ib-chemistry-hl", label: "IB Chemistry HL by topic" },
  ],
  sources: [IB_SCHEDULE_PAGE, IB_MAY_2027_COPY, IB_MAY_2026_PDF, IB_RESULTS_FAQ],
};

export const MOCK_EXAM_GUIDES: readonly Article[] = [IB_MAY_2027, IB_MOCKS, IGCSE_MOCKS];
