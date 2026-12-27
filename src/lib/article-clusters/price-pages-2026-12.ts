import type { Article } from "@/lib/articles";

/**
 * Price pages for the three revision sites students search prices for (2026-12-04 SEO pass). Google suggest shows
 * "revisiondojo price" and "save my exams price / worth it" families, and we had no page for either query. Revision Village
 * price searches already land on pastpaperprep-vs-revision-village ("Revision Village Pricing (2026)"), refreshed instead. Every competitor figure was read on the vendor's own page on 4 December 2026
 * (RevisionDojo billing tabs clicked in a browser; Save My Exams from its join-page
 * Product JSON-LD). RevisionDojo was re-read on 26 December 2026 (plain GET of its signed-out price table) after it
 * halved list prices and added IB exam passes; our Lifetime plan is no longer sold, so pay-once rows show the exam pass. Re-read the pages before changing any figure. Our own prices come from src/lib/pricing-model.ts.
 */

const RD_PRICING = { href: "https://www.revisiondojo.com/pricing", label: "RevisionDojo: pricing and IB exam passes (Lite, Pro and Ultra), read 26 December 2026" };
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
  "PastPaperPrep (our site) keeps whole past papers with their mark schemes free, with no sign-up. Topic question banks cost $6 a month or $48 a year for one subject, from $10 a month or $84 a year for two to five subjects, $25 a month or $216 a year for every bank. An exam pass is paid once and ends after your exams: for May/June 2027, bought in late December 2026, it costs $35 for one subject or $154 for every bank.";

const REVISIONDOJO_PRICE: Article = {
  draft: false,
  slug: "revisiondojo-price-is-it-worth-it",
  title: "RevisionDojo Price 2026: Lite, Pro and Ultra, Exam Passes, and Is It Worth It?",
  seoTitle: "RevisionDojo Price 2026: Plans and Exam Passes",
  description: "RevisionDojo now lists Lite, Pro and Ultra at $99 to $199 a month, or $249 to $419 once for access to May 2027. What each plan includes, and cheaper options.",
  eyebrow: "IB revision prices",
  answer: "RevisionDojo has a free account and three paid plans: Lite, Pro and Ultra. On 26 December 2026 its US list prices were $99, $139 and $199 a month, or a one-off IB exam pass of $249, $339 or $419 for access through the May 2027 exams. That is about half what it listed on 4 December. Passes for later sessions cost more, up to $499 to $859 for May 2029. Full past-paper access starts at Pro.",
  answerLink: { href: "/past-papers/ib", label: "Free IB past papers and markschemes" },
  publishedAt: "2026-12-04",
  updatedAt: "2026-12-26",
  readingMinutes: 6,
  comparison: {
    caption: "RevisionDojo plans and PastPaperPrep: US-dollar list prices before any sale, read 26 December 2026 (prices can differ by country)",
    headings: ["Option", "PastPaperPrep", "RevisionDojo"],
    rows: [
      { label: "Free", pastPaperPrep: "Whole IB past papers with markschemes, no sign-up", competitor: "Free account: browse past papers and the question bank and write answers; marking costs energy (10 a week); 10 walkthroughs in total" },
      { label: "Pay once to May/June 2027", pastPaperPrep: "Exam pass: $35 one subject; $154 every bank", competitor: "Exam pass: Lite $249, Pro $339, Ultra $419" },
      { label: "Monthly", pastPaperPrep: "$6 one subject; $25 every bank", competitor: "Lite $99, Pro $139, Ultra $199" },
      { label: "Every 3 or 6 months", pastPaperPrep: "Yearly plans instead", competitor: "3 months: $199, $297, $339; 6 months: $279, $399, $474" },
      { label: "Yearly", pastPaperPrep: "$48 one subject; $216 every bank", competitor: "No yearly plan shown" },
      { label: "Past papers", pastPaperPrep: "Free whole papers; real questions by topic in the banks", competitor: "Free to browse and answer; full access on Pro and Ultra (limited or unavailable on Lite)" },
    ],
  },
  sections: [
    {
      heading: "RevisionDojo prices",
      paragraphs: [
        "RevisionDojo's pricing page now splits into two kinds of plan: IB exam passes, which you pay for once and which end after the exam session you choose, and subscriptions that renew every month, 3 months or 6 months. These are its US-dollar list prices on 26 December 2026, before the 10% sale it was running; prices can differ by country, account or discount code:",
      ],
      bullets: [
        "Exam pass to May 2027: Lite $249, Pro $339, Ultra $419.",
        "Exam pass to November 2027: $349, $449, $599. To May 2028: $399, $479, $699.",
        "Exam pass to November 2028: $449, $569, $779. To May 2029: $499, $649, $859.",
        "Every month: Lite $99, Pro $139, Ultra $199.",
        "Every 3 months: $199, $297, $339. Every 6 months: $279, $399, $474.",
      ],
      // List prices only: sale figures go stale fast. Re-read the page before changing any figure.
      links: [RD_PRICING],
    },
    {
      heading: "What changed in December 2026",
      paragraphs: [
        "On 4 December 2026 the same page listed $198, $278 and $398 a month, or $502, $688 and $918 once to May 2027. By 21 December the list prices had roughly halved and the one-off option had become a choice of five exam sessions, from May 2027 to May 2029. Every plan also has an \"Ask a parent to pay\" button, which sends the payment link to a parent.",
        "If you read a RevisionDojo price in a review or an older article, check the live page. The numbers have changed twice in 2026.",
      ],
    },
    {
      heading: "What Lite, Pro and Ultra include",
      paragraphs: [
        "Every plan covers all six of your IB subjects plus the core, with RevisionDojo's questionbank, walkthroughs, practice exams, notes, flashcards, lessons and videos.",
        "Lite caps AI chat and energy at 25 a week, and lists past papers, predicted papers, the adaptive study planner and full textbooks as limited or unavailable. Pro adds past papers and predicted papers, the study planner, unlimited AI chat, energy and grading, and full coursework feedback for IAs, the EE, TOK and the IO. Ultra adds the Visualizations Hub, full textbooks in supported subjects, unlimited voice tutoring and its top coursework feedback.",
      ],
    },
    {
      heading: "Is RevisionDojo worth it?",
      paragraphs: [
        "It depends on what you will use. If you want notes, lessons, an AI tutor and coursework feedback in one place, Pro is the plan that includes them: $339 once to May 2027, or $139 a month. If what you need most is past-paper practice, start with the free account, which lets you browse past papers and write answers. Lite lists past papers as limited or unavailable, so the cheapest paid plan with full past-paper access is Pro.",
        "For exam practice alone, compare cheaper routes before paying for a full study platform. Whole IB past papers and their markschemes are free on our site. Our exam pass works like RevisionDojo's, paid once and ending after your exams, and for May/June 2027 it costs $35 for one subject.",
      ],
    },
    {
      heading: "Cheaper ways to practise IB past papers",
      paragraphs: [OUR_PRICES, "Ask your teacher too whether your school subscribes to the IB's own Questionbank."],
      links: [...IB_BANKS, { href: "/articles/pastpaperprep-vs-revision-village", label: "Revision Village Gold pricing" }, OUR_PRICING],
    },
  ],
  faqs: [
    { question: "How much is RevisionDojo per month?", answer: "Its list prices on 26 December 2026 were $99 a month for Lite, $139 for Pro and $199 for Ultra, half what it listed earlier in December. 3-monthly and 6-monthly billing cost less per month, and sales sometimes lower the price further." },
    { question: "Can I pay for RevisionDojo once?", answer: "Yes. Its IB exam passes are a single payment that ends after the session you choose: $249 (Lite), $339 (Pro) or $419 (Ultra) for May 2027, rising to $499, $649 and $859 for May 2029 (list prices, 26 December 2026)." },
    { question: "Does RevisionDojo Lite include past papers?", answer: "Not in full. The pricing page lists past papers and predicted papers as limited or unavailable on Lite; full access is included from Pro. A free account can still browse past papers and write answers." },
    { question: "Is there a free RevisionDojo plan?", answer: "Yes. Its help centre (checked 4 December 2026) says a free account never expires and needs no card. You can browse the question bank and past papers and write answers; marking an answer costs energy (10 a week), and you get 10 question walkthroughs in total. The pricing page lists only the paid plans." },
    { question: "What happened to RevisionDojo Plus?", answer: "Older reviews describe Free, Plus and Pro plans. Since early December 2026 the pricing page has shown Lite, Pro and Ultra instead." },
  ],
  relatedBanks: [
    { href: "/ib", label: "IB question banks" },
    ...IB_BANKS,
  ],
  sources: [RD_PRICING, { href: "https://revisiondojo.com/help-center/whats-free", label: "RevisionDojo help centre: What do I get for free? (checked 4 December 2026)" }, OUR_PRICING],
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
  updatedAt: "2026-12-26",
  readingMinutes: 6,
  comparison: {
    caption: "Save My Exams and PastPaperPrep, US-dollar prices read 4 December 2026",
    headings: ["Option", "PastPaperPrep", "Save My Exams"],
    rows: [
      { label: "Free", pastPaperPrep: "Whole past papers with mark schemes, no sign-up", competitor: "Weekly allowance of revision notes; try exam questions; past paper downloads" },
      { label: "Monthly", pastPaperPrep: "$6 one subject; $25 every bank", competitor: "Essential $40; Premium $80" },
      { label: "Every 3 months", pastPaperPrep: "No 3-month plan", competitor: "Essential $48; Premium $96" },
      { label: "Yearly", pastPaperPrep: "$48 one subject; $216 every bank", competitor: "Essential $96; Premium $192 (7-day free trial)" },
      { label: "Pay once", pastPaperPrep: "Exam pass to your exams: $35 one subject or $154 every bank for May/June 2027", competitor: "No one-time plan shown" },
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
