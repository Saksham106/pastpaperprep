import type { Article } from "@/lib/articles";
import { getCatalogBanksForDisplay } from "@/lib/catalog";

/**
 * "vs" pages from the 2026-12-04 competitor review (docs/audits/2026-12-04-competitor-analysis, project 5).
 * Picked by Google autocomplete on 4 December 2026: "revision dojo cost / pro", "clastify ib", "revisiondojo vs clastify",
 * "clastify vs revisiondojo" and "medly vs save my exams" all complete; IB Math Revision, TutorChase and Seneca "vs" queries
 * do not. Every competitor fact was re-read on the vendor's own pages on 4 December 2026 (RevisionDojo with plain GET
 * requests only; its rendered list prices are the ones price-pages-2026-12.ts read in a browser the same day).
 * Re-read the sources before changing any figure. Our own figures come from the catalogue and pricing model.
 */

const CHECKED = "checked 4 December 2026";
/** RevisionDojo prices were re-read on 26 December 2026, after it cut list prices and added pay-once exam passes. */
const RD_CHECKED = "checked 26 December 2026";

const ib = getCatalogBanksForDisplay().filter((bank) => bank.qualification === "IB Diploma");
const count = (slugs: readonly string[]) => ib.filter((bank) => slugs.includes(bank.slug)).reduce((sum, bank) => sum + bank.questionCount, 0);
const fmt = (value: number) => value.toLocaleString("en-US");
const IB_QUESTIONS = fmt(ib.reduce((sum, bank) => sum + bank.questionCount, 0));
const IB_SUBJECTS = [...new Set(ib.map((bank) => bank.subject.replace("Mathematics", "Maths")))].join(", ");
const BIOLOGY = fmt(count(["ib-biology-hl", "ib-biology-sl"]));
const MATHS_AA = fmt(count(["ib-hl", "ib-sl"]));

const OUR_PRICES = "Whole IB past papers with markschemes are free with no sign-up. The topic banks cost $6 a month ($48 a year) for one subject, from $10 a month for two to five subjects, $25 a month for every bank, or one exam pass paid once until your exams (for May/June 2027, bought in late December 2026: $35 for one subject or $154 for every bank).";

const RD = {
  pricing: { href: "https://www.revisiondojo.com/pricing", label: "RevisionDojo: pricing and IB exam passes, read 26 December 2026" },
  free: { href: "https://revisiondojo.com/help-center/whats-free", label: "RevisionDojo help centre: what's free (updated 2 October 2026)" },
  features: { href: "https://www.revisiondojo.com/features", label: "RevisionDojo: features" },
  schools: { href: "https://www.revisiondojo.com/schools", label: "RevisionDojo: schools (35,000+ questions claim)" },
  app: { href: "https://apps.apple.com/us/app/id6755540324", label: "RevisionDojo on the App Store" },
};
const CL = {
  pricing: { href: "https://www.clastify.com/pricing", label: "Clastify: pricing, read 4 December 2026" },
  bank: { href: "https://www.clastify.com/question-bank", label: "Clastify: question bank subject counts" },
  review: { href: "https://www.clastify.com/review", label: "Clastify: examiner review prices" },
  grader: { href: "https://www.clastify.com/ai-grader/ee", label: "Clastify: AI grader (beta)" },
  home: { href: "https://www.clastify.com/", label: "Clastify: home page claims" },
};
const MEDLY = {
  free: { href: "https://www.medlyai.com/uk/exams/blog/medly_freemium_2026", label: "Medly: free plan and paid price (updated 1 November 2026)" },
  tutor: { href: "https://www.medlyai.com/uk/ai-tutor", label: "Medly: AI tutor, boards and exam boards" },
  changelog: { href: "https://www.medlyai.com/uk/changelog", label: "Medly: changelog" },
  vsSme: { href: "https://www.medlyai.com/uk/exams/blog/Medly_AI_vs_Save_My_Exams", label: "Medly's own Medly vs Save My Exams page" },
  app: { href: "https://apps.apple.com/gb/app/id6670685314", label: "Medly on the App Store (UK)" },
};
const SME = {
  join: { href: "https://www.savemyexams.com/join/", label: "Save My Exams: plans and prices (US-dollar view), read 4 December 2026" },
  why: { href: "https://www.savemyexams.com/learning-hub/support/why-pay-for-save-my-exams/", label: "Save My Exams: Free vs Essential vs Premium (updated 7 October 2026)" },
  ai: { href: "https://www.savemyexams.com/study-tools/ai-study-tools/", label: "Save My Exams: AI study tools and Smart Mark courses" },
  about: { href: "https://www.savemyexams.com/learning-hub/sme-articles/what-is-save-my-exams/", label: "Save My Exams: what is Save My Exams (updated 30 September 2026)" },
};

const IB_BANK_LINKS = [
  { href: "/banks/ib-hl", label: "IB Maths AA HL question bank" },
  { href: "/banks/ib-biology-hl", label: "IB Biology HL question bank" },
  { href: "/banks/ib-chemistry-hl", label: "IB Chemistry HL question bank" },
  { href: "/ib", label: "All IB question banks" },
  { href: "/pricing", label: "PastPaperPrep pricing" },
] as const;

/* ------------------------------------------------------------------ */
/* PastPaperPrep vs RevisionDojo                                        */
/* ------------------------------------------------------------------ */

const VS_REVISIONDOJO: Article = {
  draft: false,
  slug: "pastpaperprep-vs-revisiondojo",
  title: "PastPaperPrep vs RevisionDojo: Real IB Past Papers or an All-in-One AI Platform?",
  seoTitle: "PastPaperPrep vs RevisionDojo for IB (2026)",
  description: "PastPaperPrep vs RevisionDojo for IB: real past-paper questions vs an AI study platform. Prices, exam passes, free plans and coursework tools, checked 26 December 2026.",
  eyebrow: "PastPaperPrep vs RevisionDojo",
  answer: "RevisionDojo is an all-in-one IB and MYP platform: an AI tutor, notes, lessons, a large exam-style question bank and coursework feedback, with paid plans listed at $99 to $199 a month, or $249 to $419 once for access to May 2027. PastPaperPrep is a bank of real IB past-paper questions sorted by topic, with the official markscheme under each one, from $6 a month and with whole papers free. Choose RevisionDojo if you want AI coursework feedback and a tutor in one place; choose PastPaperPrep if what you need is real exam practice at a low price.",
  answerLink: { href: "/past-papers/ib", label: "Open a free IB past paper" },
  publishedAt: "2026-12-04",
  updatedAt: "2026-12-26",
  readingMinutes: 7,
  comparison: {
    caption: `PastPaperPrep vs RevisionDojo, ${RD_CHECKED} (US dollars)`,
    headings: ["Feature", "PastPaperPrep", "RevisionDojo"],
    rows: [
      { label: "Programmes", pastPaperPrep: "IB Diploma, Cambridge IGCSE and A Level, CBSE", competitor: "IB Diploma and MYP" },
      { label: "Questions", pastPaperPrep: `${IB_QUESTIONS} real IB past-paper questions with official markschemes`, competitor: "35,000+ exam-style questions it wrote; past papers on Pro and Ultra" },
      { label: "Free", pastPaperPrep: "Whole past papers, no sign-up; older years of each bank", competitor: "Free account: 10 energy a week, 3 notes, 3 lessons; marking costs energy" },
      { label: "Monthly", pastPaperPrep: "$6 one subject; $25 every bank", competitor: "Lite $99, Pro $139, Ultra $199 (list prices)" },
      { label: "Pay once to May/June 2027", pastPaperPrep: "Exam pass: $35 one subject; $154 every bank", competitor: "Exam pass: Lite $249, Pro $339, Ultra $419" },
      { label: "AI help", pastPaperPrep: "Pepper: hints, markscheme explanations, photo marking", competitor: "Jojo AI tutor, essay marker, voice tutor on Ultra" },
      { label: "IA / EE / TOK", pastPaperPrep: "Free guides; no coursework feedback", competitor: "AI coursework feedback and 5,100+ exemplars on Pro" },
      { label: "Phone app", pastPaperPrep: "Works in the browser", competitor: "iOS app, 4.76 stars from 143 US ratings" },
    ],
  },
  sections: [
    {
      heading: "The short answer",
      paragraphs: [
        "These two sites solve different problems. RevisionDojo tries to be your whole IB study setup: it teaches, it chats, it gives feedback on coursework and it sets you questions. PastPaperPrep does one thing: it gives you the real questions the IB has already asked, by topic, with the markscheme the examiners used.",
        "If you have the budget and want a tutor-like tool for everything, RevisionDojo is built for that. If you mostly need to get through a lot of real Paper 1 and Paper 2 questions before May, PastPaperPrep costs a fraction of the price and the questions are the genuine article.",
      ],
    },
    {
      heading: "What RevisionDojo offers",
      paragraphs: [
        "RevisionDojo covers the IB Diploma and the MYP. Its features page lists a question bank of exam-style questions by topic, past papers with video walkthroughs, predicted papers, notes and lessons, flashcards, an AI tutor called Jojo, an essay marker and a coursework grader that gives criterion-level feedback on IA, EE and TOK drafts. Its schools page claims more than 35,000 exam-style IB questions.",
        "Paid plans are Lite, Pro and Ultra. Past papers and predicted papers are limited or unavailable on Lite and start at Pro. Pro adds unlimited AI chat and grading, full coursework feedback and over 5,100 exemplars. Ultra adds voice tutoring and university-application tools. There is also an iOS app, rated 4.76 from 143 US ratings on 21 December 2026.",
      ],
      links: [RD.features, RD.pricing],
    },
    {
      heading: "RevisionDojo's price and free account",
      paragraphs: [
        "All RevisionDojo prices are in US dollars. In December 2026 it roughly halved its list prices and added IB exam passes: you pay once, and access ends after the exam session you pick. On 26 December 2026 the passes listed Lite $249, Pro $339 and Ultra $419 for the May 2027 exams, rising to $499, $649 and $859 for May 2029. Monthly billing listed $99, $139 and $199, and 3-monthly and 6-monthly billing cost less per month.",
        "Two caveats. RevisionDojo runs sales (10% off on 26 December), and its page says your account, location or a discount code can change the total, so the figure you see may not match ours. Check the price at checkout.",
        "Our exam pass works the same way, for a lot less. For the May/June 2027 exams, bought in late December 2026, one subject is $35 and every bank is $154, paid once with no renewal.",
        "There is a free account that never expires. Its help centre lists 10 energy a week, 3 notes, 3 lessons and 5 flashcard decks a week, and 3 essay markings a month. The question bank and past papers are free to browse and answer; marking an answer costs energy.",
      ],
      links: [RD.free, { href: "/articles/revisiondojo-price-is-it-worth-it", label: "RevisionDojo price explained" }],
    },
    {
      heading: "What PastPaperPrep offers",
      paragraphs: [
        `PastPaperPrep has ${IB_QUESTIONS} real IB past-paper questions across ${IB_SUBJECTS}. Each one is cut from an official paper and shown with the official markscheme, so you practise exactly what examiners ask and see exactly how marks are given. You can filter by topic, paper and year, time yourself, mark your own answers and print a worksheet.`,
        "Pepper, our AI helper, gives hints, explains a markscheme line you don't follow and can mark a photo of your working against the markscheme. Worked explanations sit under many questions.",
        OUR_PRICES,
      ],
      links: [{ href: "/past-papers/ib", label: "Free IB past papers" }, { href: "/pricing", label: "PastPaperPrep pricing" }],
    },
    {
      heading: "Written questions vs real past papers",
      paragraphs: [
        "RevisionDojo's question bank is written in the style of the exam. That is useful for volume and for topics the old papers cover thinly. But no written question has been through IB setting and moderation, and the wording and mark allocation can drift from the real thing.",
        "Real past-paper questions show you the IB's phrasing, the command terms it actually uses and how the markscheme splits marks between method and answer. That is the most direct preparation for the exam you will sit. RevisionDojo does include real past papers too, from Pro upwards.",
      ],
      links: [{ href: "/articles/improve-ib-grades-past-paper-practice", label: "How to improve your IB grades with past papers" }],
    },
    {
      heading: "Coursework: where RevisionDojo is ahead",
      paragraphs: [
        "If your IA, Extended Essay or TOK essay is the main worry, RevisionDojo has tools for it: AI feedback against the criteria, exemplars and a Coursework Studio. PastPaperPrep does not mark coursework.",
        "We publish free guides instead: how each piece is marked, how to choose a topic and how to plan it. Whatever tool you use, check your school's rules on AI feedback before you upload a draft.",
      ],
      links: [
        { href: "/articles/ib-extended-essay-guide-2027", label: "Extended Essay 2027 guide" },
        { href: "/articles/ib-math-ia-topics-and-criteria", label: "Math IA guide" },
        { href: "/grade-calculator", label: "IB points calculator" },
      ],
    },
    {
      heading: "Which should you pick?",
      paragraphs: [],
      bullets: [
        "Pick RevisionDojo if you want one platform for notes, an AI tutor and coursework feedback, and the price suits you.",
        "Pick PastPaperPrep if you want real IB past-paper questions by topic with official markschemes, at $6 a month for a subject.",
        "Use both if you like: RevisionDojo's free account for notes and lessons, PastPaperPrep for exam practice.",
      ],
    },
  ],
  faqs: [
    { question: "Is RevisionDojo free?", answer: "It has a free account with weekly limits: 10 energy, 3 notes and 3 lessons a week, plus 3 essay markings a month (help centre, October 2026). Full access needs Lite, Pro or Ultra." },
    { question: "How much does RevisionDojo cost a month?", answer: "Its list prices on 26 December 2026 were $99 for Lite, $139 for Pro and $199 for Ultra a month, down from $198 to $398 earlier in December. Sales can show you a lower figure." },
    { question: "Does RevisionDojo have a one-time payment?", answer: "Yes. Its IB exam passes charge once and end after the session you pick: $249 to $419 for May 2027 (Lite to Ultra), checked 26 December 2026. A PastPaperPrep exam pass for May/June 2027 is $35 for one subject or $154 for every bank." },
    { question: "Does RevisionDojo use real IB past papers?", answer: "Its question bank is exam-style questions it wrote. It also offers real past papers with video walkthroughs from the Pro plan." },
    { question: "Is PastPaperPrep cheaper than RevisionDojo?", answer: "Yes. One PastPaperPrep subject is $6 a month and every bank is $25 a month, and whole IB past papers are free. Paying once to May/June 2027 costs $35 for one subject, against $249 for RevisionDojo Lite." },
    { question: "Does PastPaperPrep mark IAs or Extended Essays?", answer: "No. We publish free coursework guides and an IB points calculator, but we don't grade coursework." },
  ],
  relatedBanks: IB_BANK_LINKS,
  sources: [RD.pricing, RD.free, RD.features, RD.schools, RD.app],
};

/* ------------------------------------------------------------------ */
/* PastPaperPrep vs Clastify                                            */
/* ------------------------------------------------------------------ */

const VS_CLASTIFY: Article = {
  draft: false,
  slug: "pastpaperprep-vs-clastify",
  title: "PastPaperPrep vs Clastify: Which Is Better for IB Exam Practice?",
  seoTitle: "PastPaperPrep vs Clastify for IB (2026)",
  description: "PastPaperPrep vs Clastify: real IB past-paper questions or examiner-written practice, coursework exemplars, AI grading and prices, checked 4 December 2026.",
  eyebrow: "PastPaperPrep vs Clastify",
  answer: "Clastify is an IB-only platform best known for coursework: over 10,000 IA, EE and TOK exemplars, paid examiner reviews and an AI grader in beta, plus a 12,530-question bank written by IB examiners. PastPaperPrep is a bank of real IB past-paper questions with official markschemes, plus Cambridge and CBSE. For coursework, Clastify is the stronger tool. For exam practice on real questions, PastPaperPrep is the better fit, and whole papers on it are free.",
  answerLink: { href: "/banks/ib-biology-hl", label: "Try the IB Biology HL bank" },
  publishedAt: "2026-12-04",
  updatedAt: "2026-12-04",
  readingMinutes: 6,
  comparison: {
    caption: `PastPaperPrep vs Clastify, ${CHECKED}`,
    headings: ["Feature", "PastPaperPrep", "Clastify"],
    rows: [
      { label: "Programmes", pastPaperPrep: "IB Diploma, Cambridge IGCSE and A Level, CBSE", competitor: "IB Diploma only" },
      { label: "Questions", pastPaperPrep: `${IB_QUESTIONS} real IB past-paper questions`, competitor: "12,530 IB-style questions written by IB examiners" },
      { label: "IB Biology", pastPaperPrep: `${BIOLOGY} questions (HL and SL)`, competitor: "2,122 questions" },
      { label: "Free", pastPaperPrep: "Whole past papers, no sign-up; older years of each bank", competitor: "30 credits a month; limited exemplars and bank" },
      { label: "Monthly billing", pastPaperPrep: "$6 one subject; $25 every bank", competitor: "Premium $12.99; Pro $22.99" },
      { label: "Yearly billing", pastPaperPrep: "$48 one subject; $216 every bank", competitor: "Premium $7.99 a month; Pro $13.99 a month" },
      { label: "IA / EE / TOK", pastPaperPrep: "Free guides", competitor: "10,000+ exemplars; examiner review $44.99–$59.99; AI grader (beta)" },
      { label: "Phone app", pastPaperPrep: "Works in the browser", competitor: "No app found" },
    ],
  },
  sections: [
    {
      heading: "The short answer",
      paragraphs: [
        "Clastify started as a coursework site and coursework is still where it is strongest. PastPaperPrep is built for the exams. Plenty of IB students would sensibly use Clastify for their IA and EE and a past-paper bank for Paper 1 and Paper 2.",
      ],
    },
    {
      heading: "What Clastify offers",
      paragraphs: [
        "Clastify covers IB subjects only. Its home page lists more than 10,000 coursework exemplars, 568+ study notes and a question bank. Its question bank holds 12,530 IB-style questions, described as verified by actual IB examiners, with no AI-generated content. By subject that is 1,560 for Maths AA, 1,248 for Maths AI, 2,122 for Biology, 1,056 for Chemistry and 1,152 for Physics.",
        "For coursework it has an AI grader for IA, EE and TOK drafts, labelled beta, which predicts a mark by criterion. It also sells human examiner reviews: $44.99 for TOK, $49.99 for an IA and $59.99 for an EE. Clai, its AI assistant, answers questions about its notes and markschemes. We found no Clastify app on the App Store.",
      ],
      links: [CL.home, CL.bank, CL.review],
    },
    {
      heading: "Clastify's prices",
      paragraphs: [
        "The headline $7.99 and $13.99 on Clastify's pricing page are monthly rates when you pay for a year; the page opens on annual billing. Paying month by month costs $12.99 for Premium and $22.99 for Pro, and six-monthly billing is $8.99 and $15.99 a month. The page shows prices with a \"$\" sign and no currency code.",
        "Free accounts get 30 credits a month and limited access. Premium unlocks the full question bank, notes, flashcards and exemplars with examiner comments. Pro adds unlimited credits and AI grading, and up to 150 IA, EE and TOK grading reports a month (5 a day).",
      ],
      links: [CL.pricing],
    },
    {
      heading: "What PastPaperPrep offers",
      paragraphs: [
        `PastPaperPrep has ${IB_QUESTIONS} real IB past-paper questions across ${IB_SUBJECTS}, each with the official markscheme. Maths AA alone has ${MATHS_AA} questions across HL and SL. Filter by topic, paper and year, time yourself, mark your own answers and print a worksheet.`,
        "Pepper, our AI helper, gives hints and explains markscheme points, and it can mark a photo of your working.",
        OUR_PRICES,
      ],
      links: [{ href: "/past-papers/ib", label: "Free IB past papers" }],
    },
    {
      heading: "Examiner-written vs real past-paper questions",
      paragraphs: [
        "Questions written by examiners can be very good, and Clastify's are checked. But they are still new questions: they were never sat by a real cohort, and they have no real markscheme from a real session. Real past papers carry the exact command terms, the real mark splits and the traps that actually caught students.",
        "Clastify's question count is the larger in some subjects and ours in others. The two banks count questions differently, so treat the numbers as scale.",
      ],
    },
    {
      heading: "Which should you pick?",
      paragraphs: [],
      bullets: [
        "Pick Clastify for IA, EE and TOK: exemplars, examiner reviews and criterion feedback.",
        "Pick PastPaperPrep for exam practice on real IB questions with official markschemes, from $6 a month or free on whole papers.",
        "Need both? Clastify's free tier for exemplars plus our free past papers costs nothing.",
      ],
    },
  ],
  faqs: [
    { question: "How much is Clastify a month?", answer: "Paid monthly, Premium is $12.99 and Pro $22.99. Paid annually, they work out at $7.99 and $13.99 a month (pricing page, 4 December 2026)." },
    { question: "Does Clastify use real IB past papers?", answer: "Its question bank is IB-style questions written and verified by IB examiners, not past-paper questions." },
    { question: "Is Clastify good for the IA and EE?", answer: "Yes, that is its strength: 10,000+ exemplars, an AI grader in beta and paid human examiner reviews." },
    { question: "Does PastPaperPrep have coursework exemplars?", answer: "No. We have free coursework guides and an IB points calculator; our focus is exam questions." },
  ],
  relatedBanks: IB_BANK_LINKS,
  sources: [CL.pricing, CL.bank, CL.review, CL.grader, CL.home],
};

/* ------------------------------------------------------------------ */
/* RevisionDojo vs Clastify                                             */
/* ------------------------------------------------------------------ */

const RD_VS_CLASTIFY: Article = {
  draft: false,
  slug: "revisiondojo-vs-clastify",
  title: "RevisionDojo vs Clastify: Which IB Platform Is Worth Paying For?",
  seoTitle: "RevisionDojo vs Clastify for IB (2026)",
  description: "RevisionDojo vs Clastify compared for IB students: coursework tools, question banks, AI, free plans and prices, checked 4 December 2026.",
  eyebrow: "RevisionDojo vs Clastify",
  answer: "Both are IB platforms with AI coursework feedback, exemplars and an exam-style question bank. RevisionDojo is the bigger, pricier all-in-one: an AI tutor, notes and lessons, an iOS app and MYP, listed at $99 to $199 a month (26 December 2026). Clastify is cheaper ($12.99 to $22.99 a month, less on annual billing), has more exemplars and sells human examiner reviews. Neither bank is made of real IB past papers, so pair either with real past-paper practice.",
  answerLink: { href: "/past-papers/ib", label: "Free real IB past papers" },
  publishedAt: "2026-12-04",
  updatedAt: "2026-12-26",
  readingMinutes: 6,
  comparison: {
    caption: `RevisionDojo vs Clastify, ${CHECKED} (US dollars)`,
    headings: ["Feature", "RevisionDojo", "Clastify"],
    rows: [
      { label: "Programmes", pastPaperPrep: "IB Diploma and MYP", competitor: "IB Diploma" },
      { label: "Question bank", pastPaperPrep: "35,000+ exam-style questions", competitor: "12,530 examiner-written questions" },
      { label: "Free", pastPaperPrep: "10 energy, 3 notes, 3 lessons a week", competitor: "30 credits a month" },
      { label: "Monthly billing", pastPaperPrep: "Lite $99, Pro $139, Ultra $199", competitor: "Premium $12.99, Pro $22.99" },
      { label: "Longer terms", pastPaperPrep: "Quarterly, six-monthly, or an exam pass to May 2027 ($249–$419)", competitor: "Six-monthly or yearly ($7.99–$15.99 a month)" },
      { label: "Exemplars", pastPaperPrep: "5,100+ (Pro)", competitor: "10,000+" },
      { label: "Coursework feedback", pastPaperPrep: "AI feedback; Ultra IA/EE/TOK feedback", competitor: "AI grader (beta); human examiner review $44.99–$59.99" },
      { label: "Phone app", pastPaperPrep: "iOS, 4.75 stars (140 US ratings)", competitor: "No app found" },
    ],
  },
  sections: [
    {
      heading: "Two different bets on IB revision",
      paragraphs: [
        "RevisionDojo wants to be the one app an IB student opens every day: an AI tutor called Jojo, notes and lessons, flashcards, a question bank, past and predicted papers, and AI feedback on coursework. Clastify is narrower and older in its coursework focus: exemplars first, then examiner reviews, a question bank and notes.",
      ],
    },
    {
      heading: "Coursework: IA, EE and TOK",
      paragraphs: [
        "Clastify lists over 10,000 coursework exemplars, most with examiner mark schemes, and sells reviews by IB examiners: $44.99 for TOK, $49.99 for an IA and $59.99 for an EE. Its AI grader is labelled beta, and Pro includes up to 150 grading reports a month.",
        "RevisionDojo's Pro plan lists full coursework feedback, a Coursework Studio, oral practice and grading, and over 5,100 exemplars and guides. Ultra adds a higher tier of IA, EE and TOK feedback. Its feedback is AI, not a human examiner.",
        "If you want a person to read your EE, Clastify is the only one of the two that sells that.",
      ],
      links: [CL.review, RD.pricing],
    },
    {
      heading: "Question banks",
      paragraphs: [
        "RevisionDojo's schools page claims 35,000+ exam-style IB questions with markschemes. Clastify's bank has 12,530 questions written and checked by IB examiners. Both are newly written questions in the exam's style. RevisionDojo also offers real past papers with video walkthroughs from Pro upwards.",
        "Written questions are good for volume. For the final weeks, real past papers are the better test, because they show the IB's actual wording and markschemes.",
      ],
      links: [{ href: "/articles/improve-ib-grades-past-paper-practice", label: "How to improve your IB grades with past papers" }],
    },
    {
      heading: "Price",
      paragraphs: [
        "This is the biggest gap. RevisionDojo lists $99 to $199 a month, or $249 to $419 once for access to May 2027 (26 December 2026, after it halved its prices), and it runs sales. Clastify is $12.99 to $22.99 a month, or $7.99 to $13.99 a month billed yearly.",
        "Both have free tiers: RevisionDojo gives 10 energy a week plus some notes and lessons; Clastify gives 30 credits a month.",
      ],
      links: [{ href: "/articles/revisiondojo-price-is-it-worth-it", label: "RevisionDojo price explained" }],
    },
    {
      heading: "Our take",
      paragraphs: [
        "For coursework on a budget, Clastify is the better value, and its human reviews are a real differentiator. For a daily AI tutor across subjects with an app, RevisionDojo does more, at a much higher price.",
        "For exam practice, consider a third option alongside either: real IB past-paper questions by topic. Whole IB past papers with markschemes are free on PastPaperPrep, and the topic banks start at $6 a month.",
      ],
      links: [{ href: "/articles/pastpaperprep-vs-revisiondojo", label: "PastPaperPrep vs RevisionDojo" }, { href: "/articles/pastpaperprep-vs-clastify", label: "PastPaperPrep vs Clastify" }],
    },
  ],
  faqs: [
    { question: "Is RevisionDojo or Clastify cheaper?", answer: "Clastify, by a wide margin: $12.99 to $22.99 a month against RevisionDojo's listed $99 to $199 (26 December 2026)." },
    { question: "Which has better IA and EE help?", answer: "Clastify has more exemplars and sells human examiner reviews. RevisionDojo has AI feedback inside its Pro and Ultra plans." },
    { question: "Do either use real IB past papers?", answer: "Both question banks are newly written exam-style questions. RevisionDojo also offers real past papers from Pro upwards." },
    { question: "Is there a free alternative for IB past papers?", answer: "Yes. Whole IB past papers with markschemes are free on PastPaperPrep with no sign-up." },
  ],
  relatedBanks: IB_BANK_LINKS,
  sources: [RD.pricing, RD.free, RD.schools, CL.pricing, CL.bank, CL.review],
};

/* ------------------------------------------------------------------ */
/* Medly vs Save My Exams                                               */
/* ------------------------------------------------------------------ */

const MEDLY_VS_SME: Article = {
  draft: false,
  slug: "medly-vs-save-my-exams",
  title: "Medly vs Save My Exams: AI Marking or a Revision Notes Library?",
  seoTitle: "Medly vs Save My Exams (2026): Price and AI Marking",
  description: "Medly vs Save My Exams compared: AI marking, free plans, prices, IGCSE and IB coverage and apps, checked 4 December 2026, plus a cheaper way to practise.",
  eyebrow: "Medly vs Save My Exams",
  answer: "Medly is an AI tutor that marks every answer you give, typed, handwritten or photographed, with a free plan of 5 marked questions a day and a paid plan at £24.99 a month. Save My Exams is a large library of revision notes and exam-style questions with Smart Mark AI marking on selected GCSE, IGCSE and A Level courses, from $40 a month or $96 a year. Medly suits students who want feedback on every answer; Save My Exams suits students who learn from notes. Both are UK-first.",
  answerLink: { href: "/past-papers/igcse", label: "Free IGCSE past papers" },
  publishedAt: "2026-12-04",
  updatedAt: "2026-12-04",
  readingMinutes: 6,
  comparison: {
    caption: `Medly vs Save My Exams, ${CHECKED}`,
    headings: ["Feature", "Medly", "Save My Exams"],
    rows: [
      { label: "Courses", pastPaperPrep: "GCSE, A Level, IGCSE, IB, AP, SAT; UK-first", competitor: "IGCSE, GCSE, A Level, IB, AP and more; 1,000+ courses" },
      { label: "Free", pastPaperPrep: "5 marked questions, 20 tutor messages and 1 paper upload a day", competitor: "Weekly allowance of notes and questions; past papers free" },
      { label: "Paid", pastPaperPrep: "£24.99 a month or £180 a year (US $24.99 a month)", competitor: "Essential $40 a month or $96 a year; Premium $80 a month or $192 a year" },
      { label: "AI marking", pastPaperPrep: "Every answer: typed, handwritten or photo", competitor: "Smart Mark on 28 courses; none for IB or Cambridge A Level" },
      { label: "Questions", pastPaperPrep: "Exam-style questions it wrote; real papers to download", competitor: "Exam-style questions it wrote; real past papers to download" },
      { label: "Notes", pastPaperPrep: "Lessons, notes and textbooks", competitor: "23,000+ revision notes" },
      { label: "Phone app", pastPaperPrep: "iOS 4.72 stars (5,059 UK ratings); Android", competitor: "No official app found" },
    ],
  },
  sections: [
    {
      heading: "The short answer",
      paragraphs: [
        "Medly is built around AI marking: you answer, it marks, and it tracks your mastery by topic. Save My Exams is built around content: notes written by teachers, exam questions, flashcards and mock papers, with AI marking added on some courses. Students who need feedback on writing answers tend to prefer Medly. Students who need to learn the content first tend to prefer Save My Exams.",
      ],
    },
    {
      heading: "What Medly offers",
      paragraphs: [
        "Medly is a London company founded in 2023. It covers GCSE, A Level, IGCSE, IB, AP and SAT, with UK exam boards plus Cambridge (CIE). It marks typed answers, answers handwritten on a built-in canvas and photos of written work, and it can mark a whole uploaded paper. It added a voice tutor and study paths in October 2026.",
        "Its question bank is exam-style questions written to board specifications; real past papers are separate downloads. Its iOS app is rated 4.72 from 5,059 UK ratings, and an Android app launched in September 2026. Its IGCSE and IB coverage is thinner than its GCSE coverage; in September it listed Business Management, Computer Science, Geography and Global Politics as new IB subjects.",
      ],
      links: [MEDLY.tutor, MEDLY.changelog],
    },
    {
      heading: "What Save My Exams offers",
      paragraphs: [
        "Save My Exams says it serves 3 million+ students, teachers and parents with 23,000+ revision notes, 10,000+ past-paper PDFs and 1,000+ courses. Its exam questions and mock exams are written by its teachers and examiners to resemble the real exam; the past papers it hosts are the real ones.",
        "Smart Mark, its AI marker, works on typed, drawn or uploaded handwritten answers on 28 courses, including Cambridge IGCSE Biology, Chemistry, Computer Science, Economics, Maths and Physics. The list has no IB course and no Cambridge A Level course. We found no official Save My Exams app.",
      ],
      links: [SME.about, SME.ai],
    },
    {
      heading: "Free plans and prices",
      paragraphs: [
        "Medly's free plan has no end date and needs no card: 5 marked questions, 20 AI tutor messages and 1 uploaded paper a day, with lessons, notes and past papers unlimited. The paid plan is £24.99 a month or £180 a year, and $24.99 a month in the US. Medly Mondays give unlimited practice in one subject for 24 hours each week.",
        "Save My Exams' free plan gives a weekly allowance of notes and exam questions. In US dollars, Essential is $40 a month, $48 for three months or $96 a year. Premium, which adds unlimited Smart Mark and model answers, is $80 a month, $96 for three months or $192 a year, with a 7-day free trial on the annual plan.",
      ],
      links: [MEDLY.free, SME.join, SME.why],
    },
    {
      heading: "If you study IGCSE, A Level or IB",
      paragraphs: [
        "Both sites are strongest on UK GCSE. For Cambridge A Level, Save My Exams' AI marking is not available, and Medly's Cambridge coverage is small. For IB, neither marks with AI across the board.",
        "If what you need is practice on real Cambridge or IB past-paper questions by topic, PastPaperPrep covers IGCSE, A Level, IB and CBSE with the official mark scheme under every question. Whole papers are free, and topic banks are $6 a month for one subject.",
      ],
      links: [{ href: "/past-papers", label: "Free past papers" }, { href: "/articles/pastpaperprep-vs-save-my-exams", label: "PastPaperPrep vs Save My Exams" }],
    },
  ],
  faqs: [
    { question: "Is Medly better than Save My Exams?", answer: "For marking every answer you write, yes: Medly marks typed, handwritten and photographed answers on every question. For notes and breadth of content, Save My Exams has more." },
    { question: "Is Medly free?", answer: "Yes, with limits: 5 marked questions, 20 tutor messages and 1 paper upload a day. Paid is £24.99 a month or £180 a year." },
    { question: "How much is Save My Exams?", answer: "In US dollars, Essential is $40 a month or $96 a year, and Premium is $80 a month or $192 a year (4 December 2026)." },
    { question: "Does Save My Exams have AI marking for IB?", answer: "Not on 4 December 2026. Smart Mark covers 28 GCSE, IGCSE and A Level courses, with no IB course." },
  ],
  relatedBanks: [
    { href: "/banks/igcse", label: "IGCSE Maths 0580 question bank" },
    { href: "/banks/igcse-chemistry-0620", label: "IGCSE Chemistry 0620 question bank" },
    { href: "/banks/a-level-maths-9709", label: "A Level Maths 9709 question bank" },
    { href: "/articles/pastpaperprep-vs-save-my-exams", label: "PastPaperPrep vs Save My Exams" },
  ],
  sources: [MEDLY.free, MEDLY.tutor, MEDLY.changelog, MEDLY.app, SME.join, SME.why, SME.ai, SME.about],
};

export const VS_PAGES_2026_12: readonly Article[] = [VS_REVISIONDOJO, VS_CLASTIFY, RD_VS_CLASTIFY, MEDLY_VS_SME];
