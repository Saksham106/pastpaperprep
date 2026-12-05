import type { Article } from "@/lib/articles";
import { freeAccessSection } from "@/lib/article-clusters/free-access-section";

const PMT_VS_SAVE_MY_EXAMS: Article = {
  draft: false,
  slug: "physics-and-maths-tutor-vs-save-my-exams",
  title: "PMT vs Save My Exams: Free PDFs or a Paid Membership?",
  description:
    "Physics & Maths Tutor is free and file-based; Save My Exams is a paid revision library. Compare coverage, printing, prices and which one fits your course.",
  eyebrow: "UK and IGCSE revision comparison",
  answer:
    "Neither wins outright, because they solve different problems. Physics & Maths Tutor (PMT) is a free, ad-supported library of past papers, mark schemes, notes and topic questions that you download and organise yourself. Save My Exams sells a paid membership with teacher-written notes, exam-style questions, model answers, feedback and mock exams across several qualifications. Choose PMT for free files. Choose Save My Exams when you need teaching. For supported courses, PastPaperPrep is stronger than both specifically at turning real past-paper questions into a filtered, printable topic set. Its live banks cover Cambridge IGCSE and A Level Maths, sciences, Economics and Computer Science, plus IB Maths, sciences, Economics, Computer Science and Business Management. It is not the best choice if you need lessons, videos, or an unsupported course.",
  answerLink: { href: "/cambridge-igcse", label: "a filtered, printable topic set" },
  publishedAt: "2026-09-15",
  updatedAt: "2026-11-21",
  readingMinutes: 8,
  comparison: {
    caption: "Physics & Maths Tutor vs Save My Exams at a glance",
    headings: ["Dimension", "Physics & Maths Tutor", "Save My Exams"],
    rows: [
      {
        label: "Price model",
        pastPaperPrep: "Free to browse and download; no sign-up required",
        competitor: "Free, Essential and Premium memberships; check current currency, term and included tools",
      },
      {
        label: "What the free tier includes",
        pastPaperPrep: "Papers, mark schemes, notes, topic questions and worksheets",
        competitor:
          "Free account with limited notes and practice plus available past-paper downloads; resources vary by course",
      },
      {
        label: "Practice format",
        pastPaperPrep: "PDFs and pages you select, print and keep yourself",
        competitor: "Online topic questions with model answers, plus downloadable papers",
      },
      {
        label: "Teaching layer",
        pastPaperPrep:
          "Revision notes, cheatsheets, worksheets, model solutions and 11 university admissions-test sections",
        competitor:
          "Teacher- and examiner-written notes, model answers, SmartMark feedback, Target Tests and mock exams",
      },
      {
        label: "Breadth",
        pastPaperPrep: "AQA, CAIE, Edexcel, OCR, Eduqas and WJEC at GCSE, IGCSE, A Level and International A Level",
        competitor: "GCSE, IGCSE, A Level, IB and AP across a much wider subject list",
      },
      {
        label: "Best fit",
        pastPaperPrep: "You want free files and you will decide what to practise",
        competitor: "You want explanations, worked answers and progress tools in one paid account",
      },
      {
        label: "Main limitation",
        pastPaperPrep: "You do the searching, selecting and printing; the catalogue is narrower",
        competitor: "The full feature set sits behind a paid plan, and prices vary by currency and change",
      },
    ],
  },
  sections: [
      {
      heading: "The verdict first, the reasoning after",
      paragraphs: [
        "PMT is a free library. Save My Exams is a paid revision membership. They overlap in the middle, because both can hand you questions on a topic, but they are built for different budgets and different kinds of help.",
        "If tonight's problem is finding a paper, a mark scheme or a worksheet, PMT answers it at no cost. If the problem is not understanding a topic, checking your own answers against a model response, and being told what to revise next, that is what the Save My Exams membership is doing.",
      ],
    },
      freeAccessSection([
        { href: "/past-papers/igcse-maths-0580", label: "IGCSE Maths 0580 whole papers" },
        { href: "/past-papers/igcse-additional-maths-0606", label: "IGCSE Additional Maths 0606 whole papers" },
        { href: "/banks/igcse?free=1", label: "PastPaperPrep IGCSE 0580 bank: free topic practice" },
        { href: "/banks/igcse-additional?free=1", label: "PastPaperPrep IGCSE Additional 0606 bank: free topic practice" },
        { href: "/articles/best-free-igcse-past-paper-websites", label: "Compare free IGCSE paper websites across subjects" },
      ], "For free papers across Cambridge subjects, compare the archive websites in the linked guide. Check the subject code and syllabus before using an older paper."),
    {
      heading: "What PMT gives you for free, and where the money appears",
      paragraphs: [
        "PMT's past-paper section lists AQA, CAIE, Edexcel, OCR, Eduqas and WJEC papers and mark schemes for A Levels, International A Levels, GCSEs and IGCSEs. Its maths revision pages add revision notes, cheatsheets, worksheets, questions by topic, model solutions and past papers for each board. There is also a section covering 11 university admissions tests, including MAT, PAT, STEP, TMUA, TSA and UCAT, plus UCAS guidance.",
        "Two details are worth stating plainly. First, “free” describes the resource site: the same brand sells tutoring and online revision courses through PMT Education, and you can order printed copies of some resources by post. Second, PMT is narrower than its reputation suggests. PMT's own comparison with Save My Exams lists past papers and mark schemes for 13 subjects on its side and over 60 subjects on Save My Exams' side, which is a fair summary of what each catalogue actually holds.",
        "That is not a weakness if your subject is on the list. For a Cambridge IGCSE Mathematics 0580 student, PMT's CIE pages are a genuine free route to real papers and mark schemes, with no account and no paywall in the way.",
      ],
    },
    {
      heading: "What Save My Exams gives away, and what it charges for",
      paragraphs: [
        "Save My Exams' Free plan includes selected revision notes and exam questions, plus unlimited downloads of available past papers and their official mark schemes. Essential provides unlimited core revision notes, exam questions and Mock Exams. Premium adds unlimited model answers and Target Tests, plus PDF downloads of revision notes and exam questions.",
        "Printing is where the two sites get confused, so check the detail. Save My Exams says its past papers and their mark schemes, plus the question papers for its topic questions, can be downloaded and printed. Its own mark schemes and model answers for exam questions cannot be downloaded or edited, for copyright reasons. So “you cannot print from Save My Exams” is wrong, and so is “you can print everything”.",
        "The Free, Essential and Premium guide, checked on 14 October 2026, distinguishes core revision access from additional model-answer and feedback tools. It lists a seven-day trial for Premium, while Essential is charged at signup. For the current amount, currency and billing period, open the plans page. Older price quotes are not a current purchase recommendation.",
      ],
    },
    {
      heading: "Who each one actually suits",
      paragraphs: [
        "PMT suits the student who already knows what to practise, or who is happy to work board-by-board through a paper. It also suits anyone preparing for a UK university admissions test, where PMT provides material that a general revision membership does not.",
        "Save My Exams suits the student who is still learning the material, sits several subjects, or wants to check written answers against model responses. Its single membership covers more subjects and more levels than PMT's catalogue, which is the strongest argument for paying.",
        "The failure mode to avoid is buying an annual membership to solve a paperwork problem. If the real reason you keep skipping topical practice is that assembling a targeted set takes an hour, a content library will not fix that. You will have paid for notes you skim once.",
      ],
    },
    {
      heading: "Where PastPaperPrep fits, honestly",
      paragraphs: [
        "PastPaperPrep has a free whole-paper library as well as its topical banks, but is not a full revision course. It focuses on live question banks: Cambridge IGCSE Mathematics 0580, Additional Mathematics 0606, Biology 0610, Chemistry 0620, Physics 0625, Co-ordinated Sciences 0654, Economics 0455 and Computer Science 0478, plus IB Mathematics AA and AI, Chemistry, Physics, Biology, Economics and Computer Science at HL and SL. The questions are real past-paper questions with source details attached, and you can filter by course, topic, subtopic, year, paper, session, marks and other exam-specific properties before building a printable set.",
        "Prices are $6 per month or $48 per year for one bank. Two to five banks start at $10 per month or $84 per year, with each extra bank at $4 per month or $36 per year. Six or more banks are $25 per month or $216 per year. Complete older exam years can be practised free.",
        "There is no video course, and its free revision notes cover seven courses so far: IB Maths AA and AI, IB Chemistry and Physics, and IGCSE Maths 0580, Chemistry 0620 and Physics 0625. Every IGCSE and IB question on PastPaperPrep has a worked explanation, but it doesn't teach every method from the beginning. For unsupported courses, such as GCSE English or UK-board A Levels, compare the relevant PMT and Save My Exams resources instead.",
      ],
    },
    {
      heading: "A buying order that wastes the least money",
      paragraphs: [
        "Start free and diagnose. Use PMT or the official board papers for a timed paper, mark it, and write down the two or three skills that actually cost you marks. Save My Exams' free tier is good enough to test whether its notes and question style suit the way you work before you pay for anything.",
        "Pay only for the missing feature. Save My Exams offers written revision notes and broader learning tools with plan-dependent access. PastPaperPrep offers free whole papers, a separate free topical selection and a worked explanation on every IGCSE and IB question; paid access adds newer topical inventory and custom worksheets. If the free resources already do the job, buy nothing.",
        "A sensible sequence for one term: free papers to diagnose, one targeted set per week to repair, a mixed paper every fortnight to check transfer, and a decision after four weeks about whether the paid layer is still earning its keep. Cancel the tier you have stopped opening; both PMT's paid courses and PastPaperPrep's subscriptions are easy to keep out of habit.",
      ],
      bullets: [
        "You need papers and mark schemes tonight: PMT, free.",
        "You need a concept explained and your answers checked: Save My Exams.",
        "You need the same weak topic drilled across many real questions, on paper: PastPaperPrep.",
        "You need a university admissions test: PMT.",
      ],
    },
  ],
  faqs: [
    {
      question: "Is Physics & Maths Tutor really free?",
      answer:
        "Its resource site is free to browse and download, needs no account and carries advertising. The money sits elsewhere: PMT Education sells tutoring and revision courses, and printed copies of some resources can be ordered by post.",
    },
    {
      question: "Is Save My Exams worth it when PMT is free?",
      answer:
        "Only if you are using what PMT does not provide. If you need notes, model answers, self-marking practice and mock exams across several subjects, the membership does something PMT cannot. If you only ever download papers and mark schemes, PMT covers that at no cost.",
    },
    {
      question: "Which is better for IGCSE Maths 0580?",
      answer:
        "Both routes work and neither is universally better. PMT gives you free CIE papers, mark schemes and topic questions. Save My Exams adds notes and model answers for a subscription. If what you want is a filtered printable set of real 0580 questions from one weak topic, that is PastPaperPrep's narrower job.",
    },
    {
      question: "How much does Save My Exams cost?",
      answer:
        "At the last check on 12 September 2026 the join page listed $40 for one month, $48 for three months and $96 for twelve months, with a seven-day free trial. Prices depend on your currency and change over time, so read the live join page rather than trusting a figure in an article.",
    },
    {
      question: "Can I use PMT and Save My Exams together?",
      answer:
        "Yes, and that is the cheapest sensible combination. Use PMT for free full papers and mark schemes, and Save My Exams for the notes and model answers you cannot get free anywhere. Add a targeted question source only when the diagnosis is already clear.",
    },
  ],
  relatedBanks: [
    { href: "/banks/igcse", label: "Cambridge IGCSE Mathematics 0580 question bank" },
    { href: "/banks/igcse-additional", label: "Cambridge IGCSE Additional Mathematics 0606 question bank" },
    { href: "/pricing", label: "See PastPaperPrep pricing" },
    { href: "/articles/pastpaperprep-vs-save-my-exams", label: "PastPaperPrep vs Save My Exams" },
    { href: "/articles/best-save-my-exams-alternatives-topical-past-papers", label: "Best Save My Exams alternatives for topical past papers" },
  ],
  sources: [
    { href: "https://www.physicsandmathstutor.com/past-papers/", label: "PMT: Past Papers" },
    { href: "https://www.physicsandmathstutor.com/maths-revision/", label: "PMT: Maths Revision" },
    { href: "https://www.physicsandmathstutor.com/admissions/", label: "PMT: University Admissions" },
    { href: "https://www.pmt.education/blog/students/save-my-exams-alternative-physics-maths-tutor", label: "PMT blog: Save My Exams free alternative" },
    { href: "https://www.savemyexams.com/learning-hub/support/why-pay-for-save-my-exams/", label: "Save My Exams: Free vs Premium" },
    { href: "https://www.savemyexams.com/join/", label: "Save My Exams membership pricing" },
    { href: "https://pastpaperprep.com/pricing", label: "PastPaperPrep pricing" },
    { href: "https://pastpaperprep.com/", label: "PastPaperPrep bank overview" },
  ],
};

/* -------------------------------------------------------------------------- */
/* Article 2: Revision Village vs Save My Exams (IB)                          */
/* -------------------------------------------------------------------------- */

const REVISION_VILLAGE_VS_SAVE_MY_EXAMS: Article = {
  draft: false,
  slug: "revision-village-vs-save-my-exams",
  title: "Revision Village vs Save My Exams: 2026 Prices, Which to Buy",
  description:
    "Revision Village Gold costs $70 a month for one IB course; Save My Exams costs $8 a month billed yearly. Compare prices, free tiers and which suits your IB subjects.",
  eyebrow: "IB Diploma revision comparison",
  answer:
    "Choose Revision Village for video-led IB practice, especially IB Maths: one course costs $70 a month or $249 once until your exams. Choose Save My Exams for written notes and exam-style questions across IB and other qualifications: Essential costs $40 a month or $96 a year for every subject. Prices checked 21 October 2026, in US dollars. PastPaperPrep is a third option for free whole papers and real past-paper questions by topic, from $6 a month.",
  answerLink: { href: "/ib", label: "real past-paper questions by topic" },
  publishedAt: "2026-09-15",
  updatedAt: "2026-11-08",
  readingMinutes: 8,
  comparison: {
    caption: "Revision Village vs Save My Exams for IB at a glance",
    headings: ["Dimension", "Revision Village", "Save My Exams"],
    rows: [
      {
        label: "Monthly price",
        pastPaperPrep: "$70 for one course; $140 for all your IB subjects (up to six)",
        competitor: "$40 Essential; $80 Premium (every subject)",
      },
      {
        label: "Best long-term price",
        pastPaperPrep: "$249 once for one course, or $499 once for all your IB subjects (up to six), until your exams",
        competitor: "$96 a year Essential; $192 a year Premium",
      },
      {
        label: "Trial or guarantee",
        pastPaperPrep: "7-day money-back guarantee on Gold, except purchases within two weeks of the May or November IB maths exams",
        competitor: "7-day free trial on annual Premium only; monthly and 3-month plans are paid from the start",
      },
      {
        label: "Free tier",
        pastPaperPrep: "Subset of topics within a course, no credit card, mobile app and Discord access",
        competitor: "Free account offers limited notes and practice, plus past-paper downloads; course coverage varies",
      },
      {
        label: "Scope",
        pastPaperPrep: "IB Diploma subjects and levels; check your courses against the selected plan",
        competitor: "GCSE, IGCSE, A Level, IB and AP, with the widest subject list of the two",
      },
      {
        label: "Question support",
        pastPaperPrep: "Mark schemes and step-by-step video solutions for every question, plus past-paper solution videos",
        competitor: "Topic questions with teacher- and examiner-written model answers; SmartMark feedback on selected subjects",
      },
      {
        label: "Exam simulation",
        pastPaperPrep: "Practice exams, mock papers, revision ladder and handcrafted prediction papers",
        competitor: "Mock exams, Target Tests and downloadable past papers with mark schemes",
      },
      {
        label: "Best fit",
        pastPaperPrep: "IB students who will actually use video solutions and the prediction-exam ecosystem",
        competitor: "Students taking IB alongside other qualifications, or who prefer reading to watching",
      },
      {
        label: "Main limitation",
        pastPaperPrep: "IB-focused; price and access duration depend on the selected course or suite plan",
        competitor: "IB depth is uneven across subjects, and teaching-heavy video support is thinner",
      },
    ],
  },
  sections: [
      {
      heading: "Which is better for IB, Revision Village or Save My Exams?",
      paragraphs: [
        "Revision Village is better if you learn by watching worked video solutions and most of your spend is on IB Maths. Save My Exams is better if you take several IB subjects, prefer reading notes and model answers, or also need GCSE, IGCSE or A Level material. Check your subject and level on both before choosing.",
        "The mistake to avoid is buying the bigger brand name and then studying the same way you did before. Both sites sell you access; neither forces you to attempt questions with the materials closed. That part stays your job.",
      ],
    },
      freeAccessSection([
        { href: "/articles/revisiondojo-vs-save-my-exams", label: "Compare RevisionDojo and Save My Exams: notes, questions and free limits" },
        { href: "/past-papers/ib-math-aa-hl", label: "IB Maths AA HL whole papers" },
        { href: "/past-papers/ib-math-aa-sl", label: "IB Maths AA SL whole papers" },
        { href: "/banks/ib-hl?free=1", label: "IB Mathematics AA HL question bank: free topic practice" },
        { href: "/banks/ib-sl?free=1", label: "IB Mathematics AA SL question bank: free topic practice" },
      ], "For a notes-and-AI alternative, compare RevisionDojo with Save My Exams below."),
    {
      heading: "How much do Revision Village and Save My Exams cost?",
      paragraphs: [
        "Prices checked on 21 October 2026, in US dollars; your currency and region can change them. Revision Village Gold for one course costs $70 a month, $150 for 3 months, $210 for 6 months, or $249 once for the Full Course, which lasts until your IB exams. The Complete Learning Suite, which covers the IB subjects you personally take (up to six), costs $140 a month, $300 for 3 months, $420 for 6 months, or $499 once. A free account opens a subset of topics in each course.",
        "Save My Exams Essential costs $40 a month, $48 for 3 months, or $96 a year. Premium costs $80 a month, $96 for 3 months, or $192 a year, and adds downloads, answer feedback and a test builder. One membership covers every subject and qualification. Premium has a 7-day free trial on the annual plan only.",
        "So for one IB course over a full year, Save My Exams Essential at $96 is far cheaper than Revision Village at $249. For a single exam month, Save My Exams Essential at $40 is still cheaper than one Revision Village course at $70.",
      ],
    },
    {
      heading: "Two purchase models, not just two websites",
      paragraphs: [
        "Revision Village’s Gold page offers a free subset of course topics and paid Single Course or Complete Learning Suite plans. Access can be bought for a stated period or through the end of the IB Diploma with Full Course. A displayed monthly equivalent for Full Course is not a recurring monthly bill.",
        "Save My Exams’ Free, Essential and Premium guide, checked on 14 October 2026, distinguishes limited free access from unlimited core revision resources on Essential and additional feedback and model-answer tools on Premium. It says Premium has a seven-day trial, which the join page offers on the annual plan only, while Essential is charged at signup. Check current prices for your currency and billing period.",
        "Compare the actual charge, access end date and courses included. A course licence and a recurring cross-subject membership are different purchases. Do not assume a suite covers every possible IB subject or that a headline monthly figure is the bill you will pay.",
      ],
    },
    {
      heading: "When is Revision Village worth the price?",
      paragraphs: [
        "The questionbank is the core. Question sets are organised by topic and difficulty, and Revision Village advertises mark schemes and video solutions for every question. Past-paper pages add full worked solutions taught by IB instructors. Practice Exams cover topic quizzes, full-syllabus mocks and a revision ladder; Prediction Exams are mock papers written for the current cohort; Key Concepts are refresher summaries. Bootcamps, flashcards, a mobile app and the Newton AI assistant round it out.",
        "It is also genuinely IB-only, which is the point. Nothing on the platform is diluted by GCSE content, and the material is written for IB assessment structures. Its own pages describe resources as designed and reviewed by IB examiners and experienced educators.",
        "Treat the headline statistics as marketing rather than evidence. Revision Village states that 85% of IBDP students globally use it, that its Gold students are 4.5 times more likely to achieve a 7, and that Gold users outperform the worldwide IB average by 34%. Those are vendor claims about self-selected users; no independent study is offered on the page, and a student who buys a revision platform is already the kind of student who revises.",
      ],
    },
    {
      heading: "When is Save My Exams worth the price?",
      paragraphs: [
        "Save My Exams’ advantage is its broad written revision library. Its IB hub lists subject-specific notes, exam-style questions and answers, flashcards and mock or practice exams where available. A paid subscription covers its available subjects rather than requiring a separate purchase for each. Resource depth still varies by course.",
        "For offline revision, check the resource and plan. The current Free, Essential and Premium guide allows past-paper downloads on Free and lists revision-note and exam-question PDF downloads on Premium. It also lists Test Builder for teachers with plan-dependent limits. Do not assume every model answer or tool is downloadable or included on Free.",
        "The honest caveat: IB coverage is not uniform. Save My Exams' own support page says courses are built from the ground up starting with past papers, and that where only past papers exist for a course, more resources are on the way. Check the subject page for your exact course before paying, because “Save My Exams covers IB Chemistry” is not the same statement as “Save My Exams covers IB Chemistry in the depth you need”.",
      ],
    },
    {
      heading: "Is there a cheaper third option?",
      paragraphs: [
        "PastPaperPrep covers a smaller catalogue than either competitor, but it now spans 22 live banks: Cambridge IGCSE Mathematics 0580, Additional Mathematics 0606, Biology 0610, Chemistry 0620, Physics 0625, Co-ordinated Sciences 0654, Economics 0455 and Computer Science 0478, plus IB Mathematics AA and AI, Chemistry, Physics, Biology, Economics and Computer Science at HL and SL. One bank costs $6 a month or $48 a year, and every bank is $25 a month. The content is real past-paper questions with source metadata, filterable by course, topic, subtopic, year, paper, session and marks, and exportable as a printable set.",
        "Start with PastPaperPrep’s free whole-paper workspace, then use the topical bank to repair a weak skill. Paid plans add eligible access to newer bank inventory and custom worksheet export. Use the pricing page for current bank choices and allowances.",
        "Every IGCSE and IB question on PastPaperPrep has a worked explanation that can show the first step you missed. It is separate from the official mark scheme. Free revision notes cover seven courses so far (IB Maths AA and AI, IB Chemistry and Physics, and IGCSE Maths 0580, Chemistry 0620 and Physics 0625), and there is no video course, AI tutor or automatic marking. PastPaperPrep is independent of the IB; its explanations are not official IB solutions.",
      ],
    },
    {
      heading: "Which should you buy? Best for each kind of student",
      paragraphs: [
        "Try the free paths before buying. Revision Village offers a subset of course topics. Save My Exams lets a free account try notes and questions and download available past papers. PastPaperPrep’s whole-paper archives are free without signup, while its topical free selection follows the separate guest and account rules above.",
        "Then buy the missing layer: video-guided IB depth, or a broad membership with notes and model answers, or a cheap supply of real topical questions you can print. If you cannot name which of those is missing, the correct spend this month is zero.",
      ],
      bullets: [
        "Best for IB Maths only, learning from videos: Revision Village Gold for one course, $249 once until your exams.",
        "Best for three or more IB subjects on a budget: Save My Exams Essential, $96 a year for every subject.",
        "Best for three to six IB subjects, learning from videos: Revision Village Complete Learning Suite, $499 once for the subjects you take.",
        "Best for IB plus GCSE, IGCSE or A Level in one household: Save My Exams, since one membership covers every qualification.",
        "Best for one recurring weak topic, with teaching already sorted: one PastPaperPrep bank, $6 a month.",
        "Not sure you will watch the videos: start free on all three and revisit in a fortnight.",
      ],
    },
  ],
  faqs: [
    {
      question: "Is Revision Village better than Save My Exams for IB?",
      answer:
        "Revision Village is a better fit for video-led IB practice. Save My Exams is a better fit for written notes and resources across qualifications. PastPaperPrep suits free whole papers and focused real-question practice with a worked explanation on every IGCSE and IB question. Check course coverage and access before buying.",
    },
    {
      question: "Does Save My Exams cover IB and GCSE at the same time?",
      answer:
        "Yes. Save My Exams describes one membership covering GCSE, IGCSE, A Level, IB and AP, with all subjects included. That cross-qualification coverage is its main structural advantage over an IB-only platform.",
    },
    {
      question: "Which is cheaper, Revision Village or Save My Exams?",
      answer:
        "Save My Exams is cheaper for most students. Essential costs $96 a year for every subject, while Revision Village costs $249 once for one IB course or $499 for all the IB subjects you take, up to six (prices checked 21 October 2026, in US dollars). Revision Village's monthly price is $70 for one course against $40 for Save My Exams Essential.",
    },
    {
      question: "How much does Revision Village cost?",
      answer:
        "Revision Village Gold costs $70 a month for one IB course, or $249 once for Full Course access until your exams. The Complete Learning Suite, for all the IB subjects you take (up to six), costs $140 a month or $499 once. The 7-day money-back guarantee excludes purchases within two weeks of the May or November IB maths exams. Prices checked 21 October 2026, in US dollars.",
    },
    {
      question: "Is Revision Village free?",
      answer:
        "Partly. A free Revision Village account opens a subset of topics in each course, plus the mobile app and Discord community, with no card needed. The full questionbank, video solutions and prediction exams need Gold.",
    },
    {
      question: "Is Save My Exams worth it for IB?",
      answer:
        "It is worth it if you take several subjects and revise from written notes and model answers: $96 a year covers all of them. IB depth varies by subject, so check your exact course page first. For IB Maths taught by video, Revision Village is the stronger fit.",
    },
    {
      question: "Can I prepare for IB with free material only?",
      answer:
        "Yes, with more planning work. Official IB sample papers, your school's licensed materials, teacher explanations and a topical question source can cover a full revision cycle. The paid platforms mainly sell convenience, structure and video explanations, not permission to practise.",
    },
  ],
  relatedBanks: [
    { href: "/banks/ib-hl", label: "IB Mathematics AA HL question bank" },
    { href: "/banks/ib-sl", label: "IB Mathematics AA SL question bank" },
    { href: "/banks/ib-ai-hl", label: "IB Mathematics AI HL question bank" },
    { href: "/pricing", label: "See PastPaperPrep pricing" },
    { href: "/articles/pastpaperprep-vs-revision-village", label: "PastPaperPrep vs Revision Village" },
    { href: "/articles/best-ib-maths-question-banks-aa-ai", label: "Best IB Maths question banks for AA and AI" },
  ],
  sources: [
    { href: "https://www.revisionvillage.com/revision-village-gold/", label: "Revision Village Gold pricing and features" },
    { href: "https://www.revisionvillage.com/why-revision-village/", label: "Revision Village: why Revision Village" },
    { href: "https://www.savemyexams.com/learning-hub/sme-articles/save-my-exams-vs-revision-village/", label: "Save My Exams: Revision Village vs Save My Exams" },
    { href: "https://www.savemyexams.com/learning-hub/support/why-pay-for-save-my-exams/", label: "Save My Exams: Free vs Premium" },
    { href: "https://www.savemyexams.com/join/", label: "Save My Exams membership pricing" },
    { href: "https://pastpaperprep.com/pricing", label: "PastPaperPrep pricing" },
    { href: "https://pastpaperprep.com/", label: "PastPaperPrep bank overview" },
  ],
};

/* -------------------------------------------------------------------------- */
/* Article 3: Exam-Mate vs Save My Exams (IGCSE topical past papers)          */
/* -------------------------------------------------------------------------- */

const EXAM_MATE_VS_SAVE_MY_EXAMS: Article = {
  draft: false,
  slug: "exam-mate-vs-save-my-exams",
  title: "Exam-Mate vs Save My Exams: IGCSE Topical Past Papers",
  description:
    "Both sell topical IGCSE practice. Exam-Mate groups real past-paper questions online; Save My Exams writes its own questions and adds notes. How to choose.",
  eyebrow: "IGCSE topical practice comparison",
  answer:
    "They mean different things by “topical”. Exam-Mate groups real past-paper questions from Cambridge, Edexcel and IB sessions by chapter and topic with official mark schemes, but keeps the question bank on screen. Save My Exams writes its own specification-matched questions and pairs them with model answers, notes and marking tools. Choose Exam-Mate for authentic provenance across a broad catalogue. Choose Save My Exams for explanation. For a supported course, PastPaperPrep is stronger than both specifically when you want real past-paper questions filtered into a custom printable set. Its live banks span Cambridge IGCSE and A Level Maths, sciences, Economics and Computer Science, plus IB Maths, sciences, Economics, Computer Science and Business Management. It has no videos, its revision notes cover only some courses, and Exam-Mate still covers more curricula.",
  answerLink: { href: "/cambridge-igcse", label: "filtered into a custom printable set" },
  publishedAt: "2026-09-15",
  updatedAt: "2026-11-08",
  readingMinutes: 8,
  comparison: {
    caption: "Exam-Mate vs Save My Exams for IGCSE topical practice",
    headings: ["Dimension", "Exam-Mate", "Save My Exams"],
    rows: [
      {
        label: "Provenance of topical questions",
        pastPaperPrep: "Real questions lifted from past papers, grouped by topic",
        competitor: "Questions written by teachers and examiners to match the specification",
      },
      {
        label: "Official mark schemes",
        pastPaperPrep: "Each topical question includes the official mark scheme",
        competitor: "Mark schemes and model answers for its own questions; past paper mark schemes are separate",
      },
      {
        label: "Offline use",
        pastPaperPrep: "Questions are displayed online and are not downloadable",
        competitor: "Past papers and their mark schemes, and topic question papers, can be downloaded and printed",
      },
      {
        label: "Course coverage",
        pastPaperPrep: "Cambridge IGCSE, Cambridge AS and A Level, IB MYP and DP, Edexcel International GCSE and A Level",
        competitor: "GCSE, IGCSE, A Level, IB and AP across a wide subject list, including AQA and OCR",
      },
      {
        label: "Free tier",
        pastPaperPrep: "Topical and MCQ access up to 2019, one built PDF with five questions",
        competitor: "Free account with limited notes and practice plus available past-paper downloads; resources vary by course",
      },
      {
        label: "Paying for topical practice",
        pastPaperPrep: "$12 one month, $65 six months, $120 twelve months, $220 twenty-four months; Build Exam sold separately",
        competitor: "Free, Essential and Premium memberships; check current currency, term and included tools",
      },
      {
        label: "Best fit",
        pastPaperPrep: "Online topical drilling against real questions and official mark schemes",
        competitor: "Learning and then practising, with notes, model answers and marking feedback",
      },
      {
        label: "Main limitation",
        pastPaperPrep: "No download or print route for the question bank itself",
        competitor: "Topical practice is not original past-paper practice, whatever the layout suggests",
      },
    ],
  },
  sections: [
      {
      heading: "Two different things are being sold as topical practice",
      paragraphs: [
        "A search for topical past papers usually means one thing: show me the questions this exam board has already asked about this topic. Exam-Mate does that, and says so. Its topical pages group exam questions by chapter or topic, and its help pages state that every topical question includes the official mark scheme from Cambridge, IB or Edexcel.",
        "Save My Exams does something different. Its topic questions are written by its own teachers and examiners to match the specification, with model answers that show how marks are earned. Those questions are a considered imitation of the exam, not the exam itself. Its real past papers are a separate section of the site.",
        "Neither approach is dishonest, and both can be useful. They just answer different questions, and the rest of this comparison follows from that split.",
      ],
    },
      freeAccessSection([
        { href: "/past-papers/igcse-maths-0580", label: "IGCSE Maths 0580 whole papers" },
        { href: "/past-papers/igcse-additional-maths-0606", label: "IGCSE Additional Maths 0606 whole papers" },
        { href: "/banks/igcse?free=1", label: "PastPaperPrep IGCSE 0580 bank: free topic practice" },
        { href: "/banks/igcse-additional?free=1", label: "PastPaperPrep IGCSE Additional 0606 bank: free topic practice" },
        { href: "/articles/revisiondojo-vs-save-my-exams", label: "Compare RevisionDojo and Save My Exams: notes, questions and free limits" },
        { href: "/articles/best-free-igcse-past-paper-websites", label: "Compare free IGCSE paper websites across subjects" },
      ], "Compare notes and study-tool limits in the linked platform guide, or use the free IGCSE website guide for a paper archive across subjects."),
    {
      heading: "What Exam-Mate delivers for IGCSE and IB",
      paragraphs: [
        "Exam-Mate's topical service covers Cambridge IGCSE, Cambridge AS and A Level, IB MYP and DP, and Edexcel International GCSE and A Level, and lists topical material in Mathematics, Physics, Chemistry, Biology, English, Business Studies, Computer Science and Economics. Questions are filterable by chapter or topic name, question type, paper, year and season, can be practised in order or randomised, and can be saved into custom lists. You can pull up to 75 questions at random from a filtered list.",
        "The warning banner is the important detail: questions are not downloadable. Exam-Mate is built for on-screen practice, so printing a set for a desk, a tutor session or a marking exercise is not part of the workflow. If you need paper, the site's own answer is to buy its topical worksheet e-books or order printed material from its shop, which is a different purchase from the topical subscription.",
        "Pricing is modular, and it repays reading. The free tier gives topical and MCQ access up to 2019, one built PDF and five questions per PDF. Individual topical access is $12 for one month, $65 for six months, $120 for twelve months or $220 for twenty-four months. The Individual topical plan states that Online MCQ Papers Test and Build Exam are not included, while a Build Exam subscription already includes the topical service. Schools get yearly per-account pricing that falls from $50 to $25 per account across bands from 20 to 500 accounts.",
        "Its wider platform is aimed at teachers as much as students: assigning papers, tracking progress and reviewing dashboards are advertised alongside the question bank, with separate add-ons for extra PDFs and for removing branding from generated worksheets.",
      ],
    },
    {
      heading: "What Save My Exams gives you instead",
      paragraphs: [
        "Save My Exams sells structure around the question bank. Free includes selected revision notes and exam questions, plus unlimited downloads of available past papers and their official mark schemes. Essential provides unlimited core revision notes, exam questions and Mock Exams. Premium adds unlimited model answers and Target Tests, plus PDF downloads of revision notes and exam questions.",
        "For printing, its join page says past papers and their mark schemes, plus the question papers for its topic questions, can be downloaded and printed, while its own mark schemes and model answers for exam questions cannot be downloaded or edited for copyright reasons. That makes Save My Exams the friendlier of the two for a student who wants finished, printable topic question papers, even though those questions are written by Save My Exams rather than lifted from past sessions.",
        "The Free, Essential and Premium guide, checked on 14 October 2026, distinguishes core revision access from additional model-answer and feedback tools. It lists a seven-day trial for Premium, while Essential is charged at signup. For the current amount, currency and billing period, open the plans page. Older price quotes are not a current purchase recommendation.",
      ],
    },
    {
      heading: "The deciding question: provenance, paper or teaching",
      paragraphs: [
        "Ask what you actually lack, then match it to the table above. If you cannot trust your own topical filing and you want the board's own questions with official mark schemes, Exam-Mate answers that on screen. If you want topic question papers you can print and mark, Save My Exams is the better of the two. If the gap is understanding the topic at all, neither topical service fixes it, and you should be reading your notes instead of buying anything.",
        "Schools and tutors should separate the two questions of access and admin. Exam-Mate publishes per-account school pricing and advertises assignment, progress tracking and dashboards, so a department needs to compare seats rather than an individual plan. Save My Exams' public join page describes individual memberships rather than classroom administration, and its terms restrict account sharing, which matters if several teachers want one login.",
      ],
      bullets: [
        "Real past-paper questions grouped by topic, marked against official schemes: Exam-Mate.",
        "Written topic questions with model answers and a printable question paper: Save My Exams.",
        "Notes, explanations and marking feedback as well as practice: Save My Exams.",
        "Twenty-plus student accounts with dashboards: compare Exam-Mate school pricing before committing.",
      ],
    },
    {
      heading: "Where PastPaperPrep lands between them",
      paragraphs: [
        "PastPaperPrep combines two things this comparison separates: real past-paper questions and a printable custom set. Its live banks cover Cambridge IGCSE Mathematics 0580, Additional Mathematics 0606, Biology 0610, Chemistry 0620, Physics 0625, Co-ordinated Sciences 0654, Economics 0455 and Computer Science 0478, plus IB Mathematics AA and AI, Chemistry, Physics, Biology, Economics and Computer Science at HL and SL. Questions carry source details and can be filtered by course, topic, subtopic, year, paper, session and marks before you build a set.",
        "Prices are $6 per month or $48 per year for one bank, two to five banks from $10 per month or $84 per year, and six or more banks at $25 per month or $216 per year, with complete older exam years free.",
        "Exam-Mate still covers more curricula and subjects. Save My Exams has a broader written revision-notes library. PastPaperPrep has free whole papers and targeted real questions, with a worked explanation on every IGCSE and IB question. Choose it for that practice workflow, not as a replacement for every teaching or marking tool.",
      ],
    },
    {
      heading: "Verdict by student type",
      paragraphs: [
        "A self-studying IGCSE candidate who wants the board's questions on one topic and will work on screen: Exam-Mate, one month at a time, free tier first.",
        "A student who needs the topic explained and then wants question papers to print and mark: Save My Exams, and check that the specific course has the resources you expect before paying for a year.",
        "A tutor or teacher who needs a filtered, printable set from a supported IGCSE or IB bank this week: PastPaperPrep, at the one-bank price.",
        "A student who already owns papers, mark schemes and a teacher: buy none of them, and spend the money on a marking session instead.",
      ],
    },
  ],
  faqs: [
    {
      question: "Is Exam-Mate or Save My Exams better for IGCSE topical past papers?",
      answer:
        "For original past-paper questions grouped by topic with official mark schemes, Exam-Mate is the closer match. For written topic questions with model answers, notes and printable question papers, Save My Exams is better. The two serve different stages of revision.",
    },
    {
      question: "Can I download Exam-Mate topical questions?",
      answer:
        "No. Its topical past-paper page states that questions are not downloadable and they are practised on screen. Exam-Mate sells topical worksheet e-books and printed material separately if you need something on paper.",
    },
    {
      question: "Are Save My Exams topic questions real past-paper questions?",
      answer:
        "No. Its topic questions are written by its teachers and examiners to match the specification, with model answers. Its real past papers are a separate part of the site, and those papers plus their mark schemes can be downloaded and printed.",
    },
    {
      question: "What is the cheapest way to practise IGCSE topics?",
      answer:
        "Start with the free tiers: Exam-Mate's topical access up to 2019, Save My Exams' limited topic questions, PMT's free CIE papers and PastPaperPrep's free older exam years. Pay only once you know whether you need provenance, printing or teaching, because those three needs lead to three different purchases.",
    },
  ],
  relatedBanks: [
    { href: "/banks/igcse", label: "Cambridge IGCSE Mathematics 0580 question bank" },
    { href: "/banks/igcse-additional", label: "Cambridge IGCSE Additional Mathematics 0606 question bank" },
    { href: "/pricing", label: "See PastPaperPrep pricing" },
    { href: "/articles/pastpaperprep-vs-exam-mate", label: "PastPaperPrep vs Exam-Mate" },
    { href: "/articles/best-save-my-exams-alternatives-topical-past-papers", label: "Best Save My Exams alternatives for topical past papers" },
  ],
  sources: [
    { href: "https://www.exam-mate.com/topicalpastpapers", label: "Exam-Mate: topical past paper questions" },
    { href: "https://www.exam-mate.com/topicalpastpapers/pricing", label: "Exam-Mate Topical Past Papers pricing" },
    { href: "https://exam-mate.com/faq/TOPICAL%20PAST%20PAPER%20QUESTIONS", label: "Exam-Mate help centre: topical past paper questions" },
    { href: "https://www.exam-mate.com/", label: "Exam-Mate platform overview" },
    { href: "https://www.savemyexams.com/learning-hub/support/why-pay-for-save-my-exams/", label: "Save My Exams: Free vs Premium" },
    { href: "https://www.savemyexams.com/join/", label: "Save My Exams membership pricing" },
    { href: "https://pastpaperprep.com/pricing", label: "PastPaperPrep pricing" },
    { href: "https://pastpaperprep.com/", label: "PastPaperPrep bank overview" },
  ],
};

const REVISION_DOJO_VS_REVISION_VILLAGE: Article = {
  draft: false,
  slug: "revisiondojo-vs-revision-village",
  title: "RevisionDojo vs Revision Village: Which Is Better for IB Practice?",
  seoTitle: "RevisionDojo vs Revision Village for IB Practice",
  description: "Compare RevisionDojo and Revision Village for IB: free practice, marking limits, AI tools, notes, videos, course coverage and billing.",
  eyebrow: "IB revision platform comparison",
  answer: "Choose RevisionDojo for written notes, lessons and varied AI-supported study, or Revision Village for structured exam-style questions and video solutions. PastPaperPrep is a third option for free IB whole papers and topic-filtered real questions, with a worked explanation on every question. Free marking and AI tools have provider-specific quotas; sample the relevant course before paying.",
  answerLink: { href: "/#question-banks", label: "PastPaperPrep" },
  publishedAt: "2026-10-05",
  updatedAt: "2026-12-04",
  readingMinutes: 8,
  comparison: {
    caption: "RevisionDojo vs Revision Village for IB students",
    headings: ["Dimension", "RevisionDojo", "Revision Village"],
    rows: [
      { label: "Free access", pastPaperPrep: "Free account; question bank and past papers can be browsed and answered. Marking consumes energy.", competitor: "Open-study resources and a free plan with access to selected content; Gold unlocks more." },
      { label: "Feedback and AI", pastPaperPrep: "Free allowance includes 10 energy weekly, three essay markings monthly, three Teach Jojo sessions monthly, five coursework submissions daily (energy also applies), 10 question walkthroughs total and 1,000 AI-checker words total.", competitor: "Newton AI offers question help and AI feedback; access depends on course/resource and plan." },
      { label: "Learning format", pastPaperPrep: "Written topical notes, lessons, flashcards and AI tools; not a video-solution-led library.", competitor: "Questionbanks pair questions with mark schemes and step-by-step video solutions; also past-paper solutions, key concepts and bootcamps." },
      { label: "Course fit", pastPaperPrep: "IB/MYP-oriented study resources with broad course coverage; check the exact course and resource depth.", competitor: "IB Diploma courses across Maths, sciences and other subjects; verify the exact course listing." },
      { label: "Billing model", pastPaperPrep: "Lite, Pro and Ultra (4 December 2026): one-time to May 2027 or billed monthly, quarterly or semiannually; past papers start at Pro.", competitor: "Single Course Gold $70 a month or $249 once; Complete Learning Suite Gold $140 a month or $499 once (4 December 2026); compare the actual bill, not a displayed monthly equivalent" },
      { label: "Best for", pastPaperPrep: "Students wanting notes, lessons and varied AI-assisted study in one IB workspace.", competitor: "Students who benefit from video walkthroughs and a structured exam-question workflow." },
      { label: "Main limitation", pastPaperPrep: "Free marking and AI allowances are finite; a broad feature set may not suit someone seeking only paper practice.", competitor: "Gold can be a substantial commitment; a video-first library is not the same as concise written notes or a broad AI study workspace." },
    ],
  },
  sections: [
      { heading: "First, a focused option for printable topic practice", paragraphs: ["PastPaperPrep separates free whole-paper practice from its topical real-question banks. Its IB courses include Maths AA and AI, Biology, Chemistry, Physics, Economics and Computer Science at HL and SL. Every question has a worked explanation, without RevisionDojo’s AI tools or Revision Village’s videos. Custom PDF worksheets require eligible bank access and follow the plan download allowance.", "The direct choice remains RevisionDojo versus Revision Village: choose by the kind of support you need after encountering a difficult question."] },
      freeAccessSection([
        { href: "/past-papers/ib-math-aa-hl", label: "IB Maths AA HL whole papers" },
        { href: "/past-papers/ib-math-ai-hl", label: "IB Maths AI HL whole papers" },
        { href: "/banks/ib-hl?free=1", label: "IB Mathematics AA HL question bank: free topic practice" },
        { href: "/banks/ib-ai-hl?free=1", label: "IB Mathematics AI HL question bank: free topic practice" },
        { href: "/articles/revisiondojo-vs-save-my-exams", label: "Compare RevisionDojo and Save My Exams: notes, questions and free limits" },
      ], "Compare notes and study-tool limits in the linked platform guide, or use the free IGCSE website guide for a paper archive across subjects."),
    { heading: "RevisionDojo: a broad study workspace, with quotas to understand", paragraphs: ["RevisionDojo’s official free-plan help page makes a useful distinction: its question bank and past papers are free to browse and answer, while marking an answer costs energy. A free account includes 10 energy a week, three notes, three lessons and five flashcard decks weekly; three essay markings and three Teach Jojo sessions monthly; up to five coursework-grader submissions a day; and 10 question walkthroughs plus 1,000 AI-checker words in total. The latter two are lifetime totals, not recurring allowances. Coursework submissions also consume energy, so the daily ceiling is not the practical free allowance.", "That gives students room to test a mix of written notes, lessons, flashcards and AI features without paying immediately. But do not read “free to practise” as unlimited feedback: the weekly energy and finite lifetime tools matter if your study method relies on repeated marking or walkthroughs. The vendor says paid plans lift some limits, with Pro removing additional marking and walkthrough caps; check the current plan details before subscribing.", "For course fit, RevisionDojo positions itself around IB and MYP study. Its breadth is attractive if you want several resource types under one roof, but a listed course does not guarantee that every subject has the same depth or formats. Check your exact course and the specific resource you need."] },
    { heading: "Revision Village: question practice with videos at the centre", paragraphs: ["Revision Village’s strongest case is clear in its own course pages: questions are arranged by topic and difficulty, and the questionbank pairs them with mark schemes and step-by-step video solutions. It also lists worked solutions for past papers, practice exams, key-concept refreshers, prediction exams, flashcards, bootcamps and Newton AI. For a student who gets unstuck by watching an instructor explain each step, that is a meaningful distinction from RevisionDojo’s more varied notes-and-tools approach.", "Revision Village offers course and suite plans with monthly or longer time-limited access and Full Course options. Full Course is billed once and lasts through the IB Diploma exams, rather than forever. A displayed monthly equivalent is not a monthly charge. Check the selected plan’s currency, actual bill, included subjects and expiry date before checkout.", "Revision Village focuses on IB Diploma courses; its course selector lists Maths AA and AI, sciences and other subjects. Check availability at your exact level. Do not infer that every course has identical question counts or tools from the platform-wide feature list."] },
    { heading: "Which should you choose?", paragraphs: ["Pick RevisionDojo if your revision mixes reading notes, taking lessons, flashcards and occasional AI feedback, and you want to explore that workflow on a free account. Keep the free caps in view: essay marking, energy-powered feedback, walkthroughs and AI checker words do not all refresh on the same schedule.", "Pick Revision Village if video walkthroughs are the feature you will repeatedly use, and its course-specific questionbank matches your subject and level. Compare the actual monthly charge against the one-time Full Course price; do not multiply a displayed monthly equivalent as if it were a recurring bill.", "Neither is automatically the right purchase for every IB student. If you already understand the method and chiefly need more targeted, printable real-paper questions, PastPaperPrep may fit that particular gap. If you need teaching, choose the service whose explanations you prefer. If unsure, sample the free features first and avoid buying overlapping tools before you know what is missing."], bullets: ["Want notes, lessons and a mix of AI tools: start with RevisionDojo’s free plan and track the quotas.", "Want question-by-question video solutions: inspect Revision Village for your exact IB course.", "Want granular topic filtering and printable real-paper practice: consider a matching PastPaperPrep bank.", "Want unlimited feedback for free: neither platform’s published free allowances support that assumption."] },
    { heading: "A practical way to compare before paying", links: [{ href: "/articles/revisiondojo-price-is-it-worth-it", label: "RevisionDojo price: Lite, Pro and Ultra" }, { href: "/articles/pastpaperprep-vs-revision-village", label: "Revision Village pricing and billing options" }, { href: "/articles/best-revision-village-alternatives", label: "Compare Revision Village alternatives" }], paragraphs: ["Use the same topic on each service. First attempt a question without hints; then see whether you prefer RevisionDojo’s written/AI-supported approach or Revision Village’s video-and-mark-scheme walkthrough. Check whether your course’s actual free sample includes the resource you expect. Finally, open the billing option and note currency, interval and scope. Record which explanation helps you solve a second question without a hint.", "If printable real-paper practice is the missing piece, compare that workflow separately rather than expecting either learning platform to be a custom paper generator. See our Revision Village pricing guide and alternatives comparison for those narrower decisions."] },
  ],
  faqs: [
    { question: "Is RevisionDojo or Revision Village better for IB?", answer: "RevisionDojo suits students wanting notes, lessons and varied AI-supported study, with quotas on free marking and tools. Revision Village suits students who value topic-based questions with mark schemes and step-by-step videos. The better fit depends on the course and learning format you will use." },
    { question: "Can I use RevisionDojo for free?", answer: "Yes. Its help page says the question bank and past papers are free to browse and answer, while marking consumes energy. The free account has weekly and monthly limits, plus lifetime totals for question walkthroughs and AI-checker words." },
    { question: "Does Revision Village charge monthly?", answer: "It lists both monthly and one-time options. For example, Gold Single Course is shown at $70 billed monthly or $249 billed once for Full Course. Monthly-equivalent labels on one-time options are not recurring monthly charges; confirm scope and price at checkout." },
    { question: "Which has video explanations?", answer: "Revision Village advertises step-by-step video solutions for questionbank questions and worked past-paper solutions. RevisionDojo emphasizes notes, lessons and AI tools rather than a video-solution-led questionbank." },
    { question: "Where does PastPaperPrep fit?", answer: "It is a focused option for granular topic filtering and printable real-paper practice in its supported IB banks. It is not a substitute for either platform’s notes, teaching or video walkthroughs." },
  ],
  relatedBanks: [
    { href: "/#question-banks", label: "Browse PastPaperPrep question banks" },
    { href: "/articles/pastpaperprep-vs-revision-village", label: "Revision Village pricing" },
    { href: "/articles/best-revision-village-alternatives", label: "Revision Village alternatives" },
  ],
  sources: [
    { href: "https://revisiondojo.com/help-center/whats-free", label: "RevisionDojo: What do I get for free?" },
    { href: "https://www.revisiondojo.com/pricing", label: "RevisionDojo pricing" },
    { href: "https://www.revisionvillage.com/revision-village-gold", label: "Revision Village Gold pricing and features" },
    { href: "https://www.revisionvillage.com/ib-physics/sl/questionbank", label: "Revision Village IB Physics SL questionbank" },
    { href: "https://pastpaperprep.com/pricing", label: "PastPaperPrep pricing" },
  ],
};

export const COMPETITOR_VS_COMPETITOR_PAGES = [
  PMT_VS_SAVE_MY_EXAMS,
  REVISION_VILLAGE_VS_SAVE_MY_EXAMS,
  EXAM_MATE_VS_SAVE_MY_EXAMS,
  REVISION_DOJO_VS_REVISION_VILLAGE,
] satisfies readonly Article[];