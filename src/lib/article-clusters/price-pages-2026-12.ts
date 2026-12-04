import type { Article } from "@/lib/articles";

/**
 * Price pages for the three revision sites students search prices for (2026-12-04 SEO pass). Google suggest shows
 * "revisiondojo price" and "save my exams price / worth it" families, and we had no page for either query. Revision Village
 * price searches already land on pastpaperprep-vs-revision-village ("Revision Village Pricing (2026)"), refreshed instead. Every competitor figure was read on the vendor's own page on 4 December 2026
 * (RevisionDojo billing tabs clicked in a browser; Save My Exams from its join-page
 * Product JSON-LD). Re-read the pages before changing any figure. Our own prices come from src/lib/pricing-model.ts.
 */

const RD_PRICING = { href: "https://www.revisiondojo.com/pricing", label: "RevisionDojo: pricing (Lite, Pro and Ultra), read 4 December 2026" };
const SME_JOIN = { href: "https://www.savemyexams.com/join/", label: "Save My Exams: plans and prices (US-dollar view), read 4 December 2026" };
const SME_WHY_PAY = { href: "https://www.savemyexams.com/learning-hub/support/why-pay-for-save-my-exams/", label: "Save My Exams: Free vs Essential vs Premium, read 4 December 2026" };
const OUR_PRICING = { href: "https://pastpaperprep.com/pricing", label: "PastPaperPrep pricing" };

const IB_BANKS = [
  { href: "/banks/ib-hl", label: "IB Maths AA HL question bank" },
  { href: "/banks/ib-physics-hl", label: "IB Physics HL question bank" },
  { href: "/banks/ib-chemistry-hl", label: "IB Chemistry HL question bank" },
] as const;

/** One paragraph of our own prices, shared so the three pages never disagree. */
const OUR_PRICES =
  "PastPaperPrep (our site) keeps whole past papers with their mark schemes free, with no sign-up. Topic question banks cost $6 a month or $48 a year for one subject, from $10 a month or $84 a year for two to five subjects, $25 a month or $216 a year for every bank, or $299 once for Lifetime All Access.";

const REVISIONDOJO_PRICE: Article = {
  draft: false,
  slug: "revisiondojo-price-is-it-worth-it",
  title: "RevisionDojo Price 2026: Lite, Pro and Ultra Plans, and Is It Worth It?",
  seoTitle: "RevisionDojo Price 2026: Lite, Pro and Ultra Plans",
  description: "RevisionDojo costs $251 to $459 one-time to May 2027 in its Cyber Sale, or $99 to $199 a month. What each plan includes, and cheaper IB past-paper practice.",
  eyebrow: "IB revision prices",
  answer: "RevisionDojo has three paid plans: Lite, Pro and Ultra. On 4 December 2026, during a \"50% off\" Cyber Sale, access through the May 2027 IB exams cost $251, $344 or $459 one-time; the crossed-out full prices were $502, $688 and $918. Monthly billing was $99, $139 or $199 a month. Past papers and predicted papers are listed as limited or unavailable on Lite; they start at Pro. Prices are in US dollars.",
  answerLink: { href: "/past-papers/ib", label: "Free IB past papers and markschemes" },
  publishedAt: "2026-12-04",
  updatedAt: "2026-12-04",
  readingMinutes: 6,
  comparison: {
    caption: "RevisionDojo plans and PastPaperPrep, prices read 4 December 2026 (US dollars)",
    headings: ["Option", "PastPaperPrep", "RevisionDojo"],
    rows: [
      { label: "Free", pastPaperPrep: "Whole IB past papers with markschemes, no sign-up", competitor: "No free plan listed on the pricing page" },
      { label: "Pay once", pastPaperPrep: "$299 Lifetime All Access", competitor: "To May 2027: Lite $251, Pro $344, Ultra $459 (sale; full price $502, $688, $918)" },
      { label: "Monthly", pastPaperPrep: "$6 one subject; $25 every bank", competitor: "Lite $99, Pro $139, Ultra $199" },
      { label: "Every 3 months", pastPaperPrep: "No 3-month plan", competitor: "Lite $199, Pro $279, Ultra $339" },
      { label: "Every 6 months", pastPaperPrep: "No 6-month plan", competitor: "Lite $279, Pro $379, Ultra $459" },
      { label: "Yearly", pastPaperPrep: "$48 one subject; $216 every bank", competitor: "No yearly plan shown" },
      { label: "Past papers", pastPaperPrep: "Free whole papers; real questions by topic in the banks", competitor: "Pro and Ultra (limited or unavailable on Lite)" },
    ],
  },
  sections: [
    {
      heading: "RevisionDojo prices on 4 December 2026",
      paragraphs: [
        "RevisionDojo's pricing page offers four ways to pay. The page was running a \"Cyber Sale - 50% off\" with a countdown, and showed every price next to a crossed-out price twice as high, so expect the figures to change when the sale ends:",
      ],
      bullets: [
        "Through May 2027 exams, one-time: Lite $251, Pro $344, Ultra $459.",
        "Monthly: Lite $99, Pro $139, Ultra $199, billed every month.",
        "Quarterly: Lite $199, Pro $279, Ultra $339, billed every 3 months.",
        "Semiannual: Lite $279, Pro $379, Ultra $459, billed every 6 months.",
      ],
      links: [RD_PRICING],
    },
    {
      heading: "What Lite, Pro and Ultra include",
      paragraphs: [
        "Every plan covers all six of your IB subjects plus the core, with RevisionDojo's questionbank, walkthroughs, practice exams, notes, flashcards, lessons and videos.",
        "Lite caps AI chat and energy at 25 a week, and lists past papers, predicted papers, the adaptive study planner and full textbooks as limited or unavailable. Pro adds past papers and predicted papers, the study planner, unlimited AI chat, energy and grading, and coursework feedback for IAs, the EE and TOK. Ultra adds the Visualizations Hub, full textbooks in supported subjects, unlimited voice tutoring, its top IA, EE and TOK feedback, and university application tools.",
      ],
    },
    {
      heading: "The old Plus and Pro plans",
      paragraphs: [
        "Many reviews, and a September 2026 RevisionDojo blog post, still describe Free, Plus and Pro plans billed over 24 months. On 4 December the pricing page showed Lite, Pro and Ultra instead, so check the live page rather than a price quoted in a review.",
      ],
    },
    {
      heading: "Is RevisionDojo worth it?",
      paragraphs: [
        "It depends on what you will use. If you want notes, lessons, an AI tutor and coursework feedback in one place, Pro is the plan that includes them, at $344 to May 2027 during the sale. If what you need most is past-paper practice, note that Lite does not include past papers, so the cheapest plan with them is Pro.",
        "For exam practice alone, compare cheaper routes before paying for a full study platform. Whole IB past papers and their markschemes are free on our site, and our topic banks cost $6 a month for one subject.",
      ],
    },
    {
      heading: "Cheaper ways to practise IB past papers",
      paragraphs: [OUR_PRICES, "Ask your teacher too whether your school subscribes to the IB's own Questionbank."],
      links: [...IB_BANKS, { href: "/articles/pastpaperprep-vs-revision-village", label: "Revision Village Gold pricing" }, OUR_PRICING],
    },
  ],
  faqs: [
    { question: "How much is RevisionDojo per month?", answer: "On 4 December 2026, monthly billing was $99 for Lite, $139 for Pro and $199 for Ultra, during a 50% off sale. The crossed-out full monthly prices were twice that." },
    { question: "Does RevisionDojo Lite include past papers?", answer: "No. The pricing page lists past papers and predicted papers as limited or unavailable on Lite. They are included from Pro." },
    { question: "Is there a free RevisionDojo plan?", answer: "The pricing page on 4 December 2026 listed only paid plans: Lite, Pro and Ultra. Its help centre described a free account with weekly limits in October 2026. Free IB past papers with markschemes are on PastPaperPrep without sign-up." },
    { question: "What happened to RevisionDojo Plus?", answer: "Older reviews describe Free, Plus and Pro plans. On 4 December 2026 the pricing page showed Lite, Pro and Ultra instead." },
  ],
  relatedBanks: [
    { href: "/ib", label: "IB question banks" },
    ...IB_BANKS,
  ],
  sources: [RD_PRICING, { href: "https://revisiondojo.com/help-center/whats-free", label: "RevisionDojo help centre: What do I get for free? (checked 14 October 2026)" }, OUR_PRICING],
};

const SAVE_MY_EXAMS_PRICE: Article = {
  draft: false,
  slug: "save-my-exams-price-is-it-worth-it",
  title: "Save My Exams Price 2026: Free vs Essential vs Premium, and Is It Worth It?",
  seoTitle: "Save My Exams Price 2026: Free vs Essential vs Premium",
  description: "Save My Exams Essential costs $96 a year and Premium $192 a year in US dollars, or $40 and $80 a month. What Free, Essential and Premium include, and cheaper options.",
  eyebrow: "Revision site prices",
  answer: "Save My Exams has three levels. In US dollars on its join page on 4 December 2026, Essential cost $40 a month, $48 every 3 months or $96 a year, and Premium cost $80 a month, $96 every 3 months or $192 a year, with a 7-day free trial on Premium annual. Prices differ by country. The free account has a weekly allowance of revision notes and limited exam questions.",
  answerLink: { href: "/past-papers", label: "Free past papers and mark schemes" },
  publishedAt: "2026-12-04",
  updatedAt: "2026-12-04",
  readingMinutes: 6,
  comparison: {
    caption: "Save My Exams and PastPaperPrep, US-dollar prices read 4 December 2026",
    headings: ["Option", "PastPaperPrep", "Save My Exams"],
    rows: [
      { label: "Free", pastPaperPrep: "Whole past papers with mark schemes, no sign-up", competitor: "Weekly allowance of revision notes; try exam questions; past paper downloads" },
      { label: "Monthly", pastPaperPrep: "$6 one subject; $25 every bank", competitor: "Essential $40; Premium $80" },
      { label: "Every 3 months", pastPaperPrep: "No 3-month plan", competitor: "Essential $48; Premium $96" },
      { label: "Yearly", pastPaperPrep: "$48 one subject; $216 every bank", competitor: "Essential $96; Premium $192 (7-day free trial)" },
      { label: "Pay once", pastPaperPrep: "$299 Lifetime All Access", competitor: "No one-time plan shown" },
      { label: "Boards", pastPaperPrep: "Cambridge IGCSE and A Level, IB, CBSE", competitor: "IGCSE, GCSE, A Level and IB" },
    ],
  },
  sections: [
    {
      heading: "Save My Exams prices",
      paragraphs: [
        "These are the US-dollar prices on the Save My Exams join page on 4 December 2026, which its page data marks as valid until 31 December 2026. UK and other visitors see prices in their own currency, so check the page from your country.",
      ],
      bullets: [
        "Essential: $40 billed monthly, $48 every 3 months ($16 a month), or $96 a year ($8 a month).",
        "Premium: $80 billed monthly, $96 every 3 months ($32 a month), or $192 a year ($16 a month), with a 7-day free trial on the annual plan.",
      ],
      links: [SME_JOIN],
    },
    {
      heading: "The cheapest way to pay",
      paragraphs: [
        "Monthly billing is the most expensive option per month. Essential for 3 months costs $48, only $8 more than a single month at $40, and a year of Essential costs the same as 3 months of Premium. If you will use it for more than one month, the 3-month or annual plan is cheaper.",
      ],
    },
    {
      heading: "Free vs Essential vs Premium",
      paragraphs: [
        "A free account gives a weekly allowance of revision notes, a taste of exam questions and answers, past paper downloads, flashcards, and trial use of Target Tests and the chat tools.",
        "Essential removes the limits on revision notes and exam questions with answers, and adds mock exams you can take and download with their answers. Target Tests still have some limits.",
        "Premium adds unlimited Target Tests, unlimited feedback on your exam answers (Smart Mark where your course has it), unlimited model answers, full Strengths & Weaknesses insights, and PDF downloads of notes and exam questions.",
      ],
      links: [SME_WHY_PAY],
    },
    {
      heading: "Is Save My Exams worth it?",
      paragraphs: [
        "Essential is worth it if you use its revision notes most days and want unlimited exam questions in one place across several subjects. Premium is worth it mainly for marking feedback and model answers; if you mark your own work against the mark scheme, Essential covers most of what you need.",
        "If you mainly want real past-paper practice, you may not need either. Save My Exams' free account already includes past paper downloads, and whole past papers with mark schemes are free on our site too, with no sign-up.",
      ],
    },
    {
      heading: "Cheaper ways to practise past papers",
      paragraphs: [OUR_PRICES],
      links: [
        { href: "/banks/igcse", label: "IGCSE Maths 0580 question bank" },
        { href: "/banks/ib-hl", label: "IB Maths AA HL question bank" },
        { href: "/articles/pastpaperprep-vs-save-my-exams", label: "PastPaperPrep vs Save My Exams" },
        OUR_PRICING,
      ],
    },
  ],
  faqs: [
    { question: "How much is Save My Exams per year?", answer: "In US dollars on 4 December 2026, Essential cost $96 a year and Premium $192 a year. Prices in pounds and other currencies differ." },
    { question: "How much is Save My Exams per month?", answer: "Billed monthly, Essential cost $40 and Premium $80 in US dollars. Paying for 3 months or a year costs much less per month." },
    { question: "Is there a Save My Exams free trial?", answer: "The Premium annual plan includes a 7-day free trial. A free account is also available, with a weekly allowance of revision notes and limited exam questions." },
    { question: "What is the difference between Essential and Premium?", answer: "Essential gives unlimited revision notes, exam questions with answers and mock exams. Premium adds unlimited Target Tests, answer feedback with Smart Mark where available, model answers and PDF downloads." },
  ],
  relatedBanks: [
    { href: "/cambridge-igcse", label: "Cambridge IGCSE question banks" },
    { href: "/ib", label: "IB question banks" },
    { href: "/banks/igcse", label: "IGCSE Maths 0580 question bank" },
  ],
  sources: [SME_JOIN, SME_WHY_PAY, OUR_PRICING],
};

export const PRICE_PAGES: readonly Article[] = [REVISIONDOJO_PRICE, SAVE_MY_EXAMS_PRICE];
