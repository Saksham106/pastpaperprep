import type { Article, ArticleSection } from "@/lib/articles";

/**
 * Results-date and grade-threshold articles added 2026-12-01 (facts checked 30 November 2026).
 *
 * Cambridge November 2026 results: Cambridge "Key dates for November 2026 series (International)" PDF
 * (7 Jan 2027 AS & A Level, 14 Jan 2027 IGCSE and O Level, 26 Feb 2027 enquiries deadline, 12 Mar 2027 last
 * Access to Scripts download), the Cambridge results page (06:00 GMT, school confirms how results are given),
 * the Cambridge Handbook 2026 section 6.3 (services, 30-day turnaround, fees, grade can only stay or rise),
 * "Key dates for June 2027 series", "Key dates for November 2027 series", and "Key dates for March 2027 exam
 * series" (India and Romania). Cambridge gives no publication date for grade threshold tables.
 *
 * IB November 2026 results: read on ibo.org's Assessment FAQ in a browser on 30 November 2026: "For November exam
 * sessions, results are issued to schools on 16 December from 9.00pm GMT", released at staggered times by time zone,
 * viewed on candidates.ibo.org; re-marks (EUR) are placed only by the coordinator and have a deadline. The IB's public
 * pages give no EUR window dates or fees, so the copy names none and sends students to their coordinator.
 *
 * Grade thresholds: src/data/grade-thresholds/*.json (Cambridge threshold tables for June 2026 and November
 * 2025). Percentages are the A* option threshold divided by the option total, rounded to one decimal place.
 *
 * 0580 topics: src/data/raw/igcse.json (4,174 questions, 225 papers, 2016 to 2026), primary topic tag and
 * question marks, counted 30 November 2026. Full years 2021 to 2025 are used for share comparisons.
 */

const BANK_ACCESS: ArticleSection = {
  heading: "What is free on PastPaperPrep",
  paragraphs: [
    "Whole past papers with mark schemes are free to read, with no account. Each paper page has a timer and lets you mark your own answers.",
    "In the topic banks, older years are free to practise with the official mark scheme under each question. Newer years and PDF worksheets need a plan, from $6 a month for one bank.",
  ],
  links: [
    { href: "/past-papers/igcse", label: "Free IGCSE past papers" },
    { href: "/cambridge-igcse", label: "All IGCSE question banks" },
  ],
};

const CAMBRIDGE_KEY_DATES_NOV_2026 = { href: "https://www.cambridgeinternational.org/Images/746006-key-dates-for-november-2026-series-international-.pdf", label: "Cambridge: Key dates for November 2026 series (International)" };
const CAMBRIDGE_RESULTS = { href: "https://www.cambridgeinternational.org/exam-administration/results/", label: "Cambridge International: Results" };
const CAMBRIDGE_HANDBOOK = { href: "https://www.cambridgeinternational.org/Images/746922-cambridge-handbook-2026.pdf", label: "Cambridge Handbook 2026 (section 6: results, enquiries about results)" };
const CAMBRIDGE_KEY_DATES_JUNE_2027 = { href: "https://www.cambridgeinternational.org/Images/766680-key-dates-for-june-2027-series-international-.pdf", label: "Cambridge: Key dates for June 2027 series (International)" };
const CAMBRIDGE_KEY_DATES_NOV_2027 = { href: "https://www.cambridgeinternational.org/Images/766681-key-dates-for-november-2027-series-international-.pdf", label: "Cambridge: Key dates for November 2027 series (International)" };
const CAMBRIDGE_KEY_DATES_MARCH_2027 = { href: "https://www.cambridgeinternational.org/Images/183437-key-dates-for-march-series.pdf", label: "Cambridge: Key dates for March 2027 exam series" };
const CAMBRIDGE_EAR = { href: "https://www.cambridgeinternational.org/exam-administration/cambridge-exams-officers-guide/phase-6-results-and-certificates/enquiries-about-results/", label: "Cambridge: Enquiries about results" };
const CAMBRIDGE_AFTER_RESULTS = { href: "https://www.cambridgeinternational.org/Images/761471-guidance-and-services-after-results-release-factsheet.pdf", label: "Cambridge: Guidance and services after results release" };
const CAMBRIDGE_THRESHOLDS_JUNE_2026_MATHS = { href: "https://www.cambridgeinternational.org/Images/762852-mathematics-without-coursework-0580-june-2026-grade-threshold-table.pdf", label: "Cambridge: Mathematics 0580 June 2026 grade threshold table" };

const CAMBRIDGE_NOV_2026_RESULTS: Article = {
  draft: false,
  slug: "cambridge-november-2026-results-date",
  title: "Cambridge November 2026 Results Date (IGCSE and A Level): 7 and 14 January 2027",
  seoTitle: "Cambridge November 2026 Results Date: IGCSE and A Level",
  description: "Cambridge November 2026 results come out on 7 January 2027 for AS and A Level and 14 January for IGCSE and O Level. Times, remarks deadline and resit dates.",
  eyebrow: "Cambridge November 2026 series",
  answer: "Cambridge releases November 2026 results for AS and A Level on 7 January 2027 and for IGCSE and O Level on 14 January 2027, both at 06:00 GMT. Your school gives you your results, usually through its exams officer. If a mark looks wrong, your school has until 26 February 2027 to submit an enquiry about results.",
  answerLink: { href: "/grade-thresholds/igcse-maths-0580", label: "See recent IGCSE grade thresholds" },
  publishedAt: "2026-12-01",
  updatedAt: "2026-12-01",
  readingMinutes: 6,
  comparison: {
    caption: "Key dates after the November 2026 series (Cambridge, checked 30 November 2026)",
    headings: ["Step", "Date", "Notes"],
    rows: [
      { label: "AS and A Level results", pastPaperPrep: "7 January 2027, 06:00 GMT", competitor: "Released to schools on Direct" },
      { label: "IGCSE and O Level results", pastPaperPrep: "14 January 2027, 06:00 GMT", competitor: "Released to schools on Direct" },
      { label: "Printed results despatch", pastPaperPrep: "Late January to early February 2027", competitor: "Statements of results sent to schools" },
      { label: "Enquiries about results deadline", pastPaperPrep: "26 February 2027", competitor: "Schools only, through Direct" },
      { label: "Last day to download scripts (free)", pastPaperPrep: "12 March 2027", competitor: "Access to Scripts, for schools" },
      { label: "Certificates", pastPaperPrep: "March 2027", competitor: "Sent to schools" },
    ],
  },
  sections: [
    {
      heading: "When are November 2026 results released?",
      paragraphs: [
        "Cambridge publishes two dates for the series. AS and A Level results are released on 7 January 2027. IGCSE and O Level results follow a week later, on 14 January 2027. Both release at 06:00 GMT.",
        "That time is the same everywhere, so convert it to where you are. In January that is 11:30 am in India, 11:00 am in Pakistan, 10:00 am in the UAE, 7:00 am in Nigeria and 2:00 pm in Singapore, Malaysia and Hong Kong. Your school may give you results later in the day, depending on how it hands them out.",
        "Cambridge has no separate January series. The January date is simply when the exams you sat in October and November are marked and graded.",
      ],
    },
    {
      heading: "How you get your results",
      paragraphs: [
        "Results go to your school first, on Cambridge's Direct system. Cambridge says it is the school's job to give candidates their results, and that your school confirms how: you may collect them in person, or log in to a secure results website with a password.",
        "Printed statements of results arrive at the school later, with the despatch Cambridge expects in late January to early February 2027. Certificates are sent in March. Private candidates get their results through the centre they entered with.",
        "If you can't see your result on the day, ask your exams officer rather than waiting.",
      ],
    },
    {
      heading: "When do the November 2026 grade thresholds appear?",
      paragraphs: [
        "Cambridge's results page lists grade threshold tables for each qualification but gives no publication date for the November 2026 tables. Treat them as arriving some time after results day, not with it.",
        "Thresholds are set per paper and per entry option after marking, so your final grade comes from your total on the option you sat. We add new Cambridge tables to our thresholds pages for the IGCSE subjects we cover, and the most recent series there is June 2026.",
      ],
      links: [
        { href: "/grade-thresholds/igcse-maths-0580", label: "IGCSE Maths 0580 grade thresholds" },
        { href: "/articles/igcse-grade-thresholds-how-many-marks-for-an-a-star", label: "How many marks for an A* in IGCSE" },
        { href: "/articles/cambridge-a-level-grade-boundaries", label: "A Level grade boundaries explained" },
      ],
    },
    {
      heading: "If a result looks wrong: enquiries about results",
      paragraphs: [
        "Start by asking your school. Only the school can submit an enquiry, through Direct, for each candidate and syllabus, and the deadline for the November 2026 series is 26 February 2027. Cambridge says it can't accept requests after that because it starts disposing of scripts shortly afterwards.",
        "There are four services for written papers. Service 1 is a clerical re-check: all parts marked, marks added up correctly. Service 2 is a review of marking, checking the mark scheme was applied correctly, and it includes the re-check. Versions 1S and 2S also send a copy of the script. Review of marking is not available for multiple-choice papers.",
        "Cambridge normally tells the school the outcome within 30 days. Each enquiry carries a fee, but it is not charged if the syllabus grade changes. Be aware that a review can move marks up or down. Cambridge's rule is that your syllabus grade then stays the same or goes up, while the percentage uniform mark can go either way.",
        "Schools can also use the free Access to Scripts service to look at scripts before deciding. Cambridge's last download date for the November series is 12 March 2027.",
      ],
    },
    {
      heading: "What to do next: resit dates",
      paragraphs: [
        "Your school enters you for any resit, so ask it early. These are the Cambridge dates published so far (checked 30 November 2026):",
      ],
      bullets: [
        "March 2027, India and Romania only: exams 3 February to 4 March 2027, retake entries from the November 2026 series due 22 January 2027, results 13 May 2027.",
        "June 2027: final entries 21 February 2027, late entries 17 April, exams 26 April to 11 June, results 28 July (AS and A Level) and 17 August (IGCSE and O Level).",
        "November 2027: final entries for first-time entries 16 August 2027, results in early to mid January 2028.",
      ],
    },
    {
      heading: "Practise while you wait",
      paragraphs: [
        "Waiting for results is a good time to find out how a paper would have gone. Sit a whole past paper under time, mark it with the official scheme, and compare your total with the thresholds for that series. Our free paper pages have a timer and self-marking, and the thresholds pages show the A* mark for each subject we cover.",
      ],
      links: [
        { href: "/past-papers/igcse", label: "Free IGCSE past papers" },
        { href: "/past-papers/a-level", label: "Free A Level past papers" },
      ],
    },
    BANK_ACCESS,
  ],
  faqs: [
    { question: "When are Cambridge November 2026 results released?", answer: "AS and A Level results come out on 7 January 2027 and IGCSE and O Level results on 14 January 2027, both at 06:00 GMT, according to Cambridge's key dates." },
    { question: "What time do Cambridge results come out?", answer: "06:00 GMT on release day. That is 11:30 am in India, 10:00 am in the UAE and 2:00 pm in Singapore. Your school decides when you see them." },
    { question: "Can I check my Cambridge results myself?", answer: "Not directly with Cambridge. Results go to your school, which tells you how you will receive them, for example in person or through a password-protected results website." },
    { question: "What is the deadline to ask for a remark of November 2026 papers?", answer: "26 February 2027. Only your school can submit the enquiry for you, and the school must ask Cambridge before that date." },
    { question: "Can my grade go down after a remark?", answer: "Your marks can go up or down, but Cambridge says your syllabus grade stays the same or goes up after an enquiry about results." },
    { question: "Are grade thresholds published on results day?", answer: "Cambridge doesn't give a date for the November 2026 tables. It lists grade threshold tables for each qualification on its results page, so check there and on our thresholds pages." },
  ],
  relatedBanks: [
    { href: "/cambridge-igcse", label: "Cambridge IGCSE question banks" },
    { href: "/cambridge-a-level", label: "Cambridge A Level question banks" },
    { href: "/articles/igcse-grade-thresholds-how-many-marks-for-an-a-star", label: "How many marks for an A* in IGCSE" },
    { href: "/articles/cambridge-a-level-grade-boundaries", label: "A Level grade boundaries 2026" },
  ],
  sources: [CAMBRIDGE_KEY_DATES_NOV_2026, CAMBRIDGE_RESULTS, CAMBRIDGE_HANDBOOK, CAMBRIDGE_EAR, CAMBRIDGE_AFTER_RESULTS, CAMBRIDGE_KEY_DATES_JUNE_2027, CAMBRIDGE_KEY_DATES_NOV_2027, CAMBRIDGE_KEY_DATES_MARCH_2027],
};

const IB_NOV_2026_RESULTS: Article = {
  draft: false,
  slug: "ib-november-2026-results-date",
  title: "IB November 2026 Results Date: 16 December, How to Check and What Comes Next",
  seoTitle: "IB November 2026 Results Date and How to Check",
  description: "The IB releases November 2026 session results to schools on 16 December 2026. How to log in, enquiry upon results deadlines, and retaking in May 2027.",
  eyebrow: "IB Diploma November 2026 session",
  answer: "The IB says it issues November session results to schools on 16 December, from 9.00pm GMT, released in stages by time zone. You then see them on the IB candidate results website with a personal code and PIN from your school coordinator, once the school opens access. If you want a re-mark, your coordinator can apply for an enquiry upon results.",
  answerLink: { href: "/ib", label: "Practise IB past paper questions" },
  publishedAt: "2026-12-01",
  updatedAt: "2026-12-01",
  readingMinutes: 5,
  comparison: {
    caption: "IB November 2026 session: results and what comes next (ibo.org, checked 30 November 2026)",
    headings: ["Step", "Date", "Who does it"],
    rows: [
      { label: "Results issued to schools", pastPaperPrep: "16 December 2026, from 9.00pm GMT", competitor: "IB, staggered by time zone" },
      { label: "Results on the candidate website", pastPaperPrep: "candidates.ibo.org, with a personal code and PIN", competitor: "School opens access" },
      { label: "Re-mark (enquiry upon results)", pastPaperPrep: "After results, before the IB's deadline", competitor: "Coordinator only" },
      { label: "Next exam session", pastPaperPrep: "May 2027", competitor: "Through an IB World School" },
    ],
  },
  sections: [
    {
      heading: "What is the IB November 2026 results date?",
      paragraphs: [
        "16 December 2026. The IB's Assessment FAQ says results for the November session are issued to schools on 16 December from 9.00pm GMT, released at staggered times by time zone. Some older guides still say early January; the IB's own FAQ now gives 16 December.",
        "9.00pm GMT is already 17 December in much of Asia and Oceania, and schools decide when to open student access, so confirm your own time with your programme coordinator instead of relying on a forum post.",
      ],
    },
    {
      heading: "How to see your results",
      paragraphs: [
        "You view results on the IB candidate results website, candidates.ibo.org. You log in with a personal code and a PIN, and both come from your school's DP coordinator.",
        "The school gets the results first through the IB's coordinator system, and the school decides when to switch on student access. If you can't log in straight away, ask your coordinator before assuming something is wrong.",
      ],
    },
    {
      heading: "If you want a re-mark: enquiry upon results",
      paragraphs: [
        "All enquiries upon results go through your school, so talk to your coordinator. There are three categories. Category 1 is a re-mark of all your externally assessed components for a subject. Category 2 is copies of your externally assessed work. Category 3 is a re-moderation of your school's sample for an internally assessed component.",
        "The IB only accepts these requests from your coordinator, never from you or your parents, and it reports the outcome to the coordinator. There is a deadline and a fee, and the IB won't advise which category suits you, so talk to your coordinator soon after results if a grade is close to a boundary.",
        "If a re-mark changes your grade, the new grade appears on the candidate website once the enquiry is finished.",
      ],
    },
    {
      heading: "Retaking in May 2027",
      paragraphs: [
        "If you want to improve a subject, the next session is May 2027. Retakes go through an IB World School, and a school doesn't have to accept retake candidates, so talk to your coordinator now. Ask now what your school's registration cut-off for May is.",
        "Before you decide, look at which subject lost you the most points and whether a re-mark could change it.",
      ],
      links: [
        { href: "/articles/improve-ib-grades-past-paper-practice", label: "How to improve IB grades with past papers" },
      ],
    },
    {
      heading: "Using the time before results",
      paragraphs: [
        "If you're sitting May 2027, start with real questions from your subject, sorted by topic, then move to whole papers. PastPaperPrep's IB banks have the official mark scheme on every question, and free whole papers have a timer and self-marking.",
      ],
      links: [
        { href: "/ib", label: "IB question banks" },
        { href: "/past-papers/ib", label: "Free IB past papers" },
        { href: "/pricing", label: "Plans from $6 a month" },
      ],
    },
  ],
  faqs: [
    { question: "When are IB November 2026 results released?", answer: "The IB's Assessment FAQ says November session results are issued to schools on 16 December, from 9.00pm GMT, released by time zone. Confirm the exact time with your coordinator." },
    { question: "How do I check my IB results?", answer: "Log in at candidates.ibo.org with a personal code and PIN from your school's coordinator. The school decides when to open access." },
    { question: "Can I ask for a re-mark of an IB exam?", answer: "Yes, but only through your school's DP coordinator, who places an enquiry upon results for you. The IB doesn't accept requests from students or parents directly." },
    { question: "Is there a deadline for an IB re-mark?", answer: "Yes. The IB sets a deadline and charges a fee, so ask your coordinator about both as soon as results are out." },
    { question: "Can I retake the IB in May 2027?", answer: "Usually yes, through an IB World School, but a school can decline retake candidates. Ask your coordinator about registration deadlines now." },
  ],
  relatedBanks: [
    { href: "/ib", label: "IB Diploma question banks" },
    { href: "/pricing", label: "PastPaperPrep plans" },
    { href: "/articles/improve-ib-grades-past-paper-practice", label: "Improve IB grades with past papers" },
  ],
  sources: [
    { href: "https://www.ibo.org/programmes/diploma-programme/assessment-and-exams/getting-results/assessment-faq/", label: "IB: Assessment FAQ (results release)" },
    { href: "https://www.ibo.org/programmes/diploma-programme/assessment-and-exams/getting-results/", label: "IB: Getting results" },
    
  ],
};

const IGCSE_A_STAR_MARKS: Article = {
  draft: false,
  slug: "igcse-grade-thresholds-how-many-marks-for-an-a-star",
  title: "How Many Marks for an A* in IGCSE? Grade Thresholds 2026",
  description: "What an A* took in June 2026 across IGCSE Maths, Additional Maths, Biology, Chemistry, Physics, Co-ordinated Sciences and Economics, as marks and percentages.",
  eyebrow: "Cambridge IGCSE grade thresholds",
  answer: "In June 2026, an Extended IGCSE A* took between about 70% and 89% of the available marks, depending on subject and option: 162 to 177 out of 200 in Maths 0580, 138 to 141 out of 160 in Additional Maths 0606, and 156 to 175 out of 200 in the three sciences. Cambridge sets the number after each series, so use it as a guide, not a fixed target.",
  answerLink: { href: "/grade-thresholds/igcse-maths-0580", label: "See IGCSE Maths 0580 thresholds" },
  publishedAt: "2026-12-01",
  updatedAt: "2026-12-01",
  readingMinutes: 6,
  comparison: {
    caption: "June 2026 A* thresholds by subject (Cambridge grade threshold tables; range across the entry options)",
    headings: ["Subject", "A* threshold (June 2026)", "As a percentage"],
    rows: [
      { label: "Mathematics 0580 (Extended)", pastPaperPrep: "162 to 177 of 200 (November 2025: 169 to 177)", competitor: "81.0% to 88.5%" },
      { label: "Additional Mathematics 0606", pastPaperPrep: "138 to 141 of 160 (November 2025: 135 to 138)", competitor: "86.2% to 88.1%" },
      { label: "Biology 0610 (Extended)", pastPaperPrep: "165 to 171 of 200 (November 2025: 162 to 164)", competitor: "82.5% to 85.5%" },
      { label: "Chemistry 0620 (Extended)", pastPaperPrep: "168 to 175 of 200 (November 2025: 153 to 163)", competitor: "84.0% to 87.5%" },
      { label: "Physics 0625 (Extended)", pastPaperPrep: "156 to 165 of 200 (November 2025: 145 to 151)", competitor: "78.0% to 82.5%" },
      { label: "Co-ordinated Sciences 0654 (A*A*)", pastPaperPrep: "167 to 174 of 240 (November 2025: 169 to 180)", competitor: "69.6% to 72.5%" },
      { label: "Economics 0455", pastPaperPrep: "115 to 122 of 150 (November 2025: 122 to 126)", competitor: "76.7% to 81.3%" },
    ],
  },
  sections: [
    {
      heading: "The short answer, subject by subject",
      paragraphs: [
        "These are the A* thresholds from Cambridge's June 2026 tables for the subjects we cover. Each subject has several entry options, one for each combination of papers and variants, and Cambridge sets a separate threshold for each. The table shows the lowest and highest across options. Percentages are the A* mark divided by the option total.",
        "All seven are A* to G syllabuses. Cambridge also offers separate 9 to 1 versions of some subjects; this article does not cover those.",
      ],
      links: [
        { href: "/grade-thresholds/igcse-maths-0580", label: "Maths 0580 thresholds" },
        { href: "/grade-thresholds/igcse-additional-maths-0606", label: "Additional Maths 0606 thresholds" },
        { href: "/grade-thresholds/igcse-biology-0610", label: "Biology 0610 thresholds" },
        { href: "/grade-thresholds/igcse-chemistry-0620", label: "Chemistry 0620 thresholds" },
        { href: "/grade-thresholds/igcse-physics-0625", label: "Physics 0625 thresholds" },
        { href: "/grade-thresholds/igcse-coordinated-sciences-0654", label: "Co-ordinated Sciences 0654 thresholds" },
        { href: "/grade-thresholds/igcse-economics-0455", label: "Economics 0455 thresholds" },
      ],
    },
    {
      heading: "Maths 0580 and Additional Maths 0606",
      paragraphs: [
        "Extended Maths is Paper 2 plus Paper 4, 200 marks in total. In June 2026 the A* was 162 for papers 21 and 41, and 177 for both 22 and 42 and 23 and 43. That is 81.0% for the first combination and 88.5% for the others. Core Maths (Papers 1 and 3, 160 marks) can't earn an A*; its top grade is C, which took 82 or 83 marks.",
        "Additional Maths is 160 marks across two papers. The June 2026 A* was 141 for papers 11 and 21, and 138 for 12 and 22 and for 13 and 23.",
      ],
    },
    {
      heading: "Biology, Chemistry and Physics",
      paragraphs: [
        "The Extended sciences are scaled to 200 marks across Papers 2, 4 and either 5 or 6 (the options differ in the practical paper taken). June 2026 A* ranges: Biology 165 to 171, Chemistry 168 to 175, Physics 156 to 165.",
        "As percentages that is 82.5% to 85.5% for Biology, 84.0% to 87.5% for Chemistry and 78.0% to 82.5% for Physics. Core candidates sit Papers 1, 3 and 5 or 6 and can't get above a C, which took 105 to 116 marks of 200 depending on subject and option.",
        "Co-ordinated Sciences is graded as a double award, so its top grade is A*A*, out of 240 marks. June 2026 needed 167 to 174, which is about 70% to 72.5%. The percentage is lower than in the single sciences, but the totals are not directly comparable, so don't read it as an easier A*.",
      ],
    },
    {
      heading: "Economics 0455",
      paragraphs: [
        "Economics has no Core and Extended split. It is two papers worth 150 marks. June 2026 A* was 118 for papers 11 and 21, 115 for 12 and 22, and 122 for 13 and 23. That is 76.7% to 81.3%, the lowest percentage among the single-subject A*s here.",
      ],
    },
    {
      heading: "Component thresholds versus option totals",
      paragraphs: [
        "Cambridge publishes two tables. The component table gives each paper's maximum mark and a minimum for each grade, but no A* column. The option table gives the total for each combination of papers, and that is where the A* lives.",
        "Your grade comes from your total across the whole option, not paper by paper. A strong Paper 4 can make up for a weak Paper 2. The component numbers are useful for seeing how each paper was pitched, not for working out your grade.",
      ],
    },
    {
      heading: "Why the A* mark moves between series",
      paragraphs: [
        "Thresholds are decided after marking, once Cambridge sees how a paper performed. A harder paper gets a lower A*, and an easier one a higher A*. Examples from our data: Chemistry 22 and 42 with 52 needed 153 of 200 in November 2025 and 168 in June 2026. Physics for the same papers rose from 145 to 160. Economics 12 and 22 went the other way, from 126 in November 2025 to 115 in June 2026.",
        "So an A* is not a fixed percentage. For a realistic target, look at several recent series for your subject and aim above the highest.",
      ],
    },
    {
      heading: "Using thresholds when you mark a practice paper",
      paragraphs: [
        "Thresholds only make sense for a full option, so do them on whole papers, not on topic questions. Sit both papers of your option under time, mark with the official scheme, add the totals, and compare with the thresholds table for your papers.",
        "Don't rely on one series. If you scored 170 of 200 in Extended Maths, compare against the last four or five series and see where you land. The percentage columns above are a quick check: if you are consistently above the top of the range, you are in A* territory.",
        "Topic practice is for finding which marks you are losing. Once the weak topics are fixed, go back to whole papers and compare.",
      ],
      links: [
        { href: "/past-papers/igcse", label: "Free IGCSE whole papers" },
        { href: "/banks/igcse", label: "Maths 0580 questions by topic" },
      ],
    },
    BANK_ACCESS,
  ],
  faqs: [
    { question: "How many marks do you need for an A* in IGCSE Maths?", answer: "In June 2026 it was 162 of 200 for papers 21 and 41, and 177 for papers 22 and 42 or 23 and 43, which is 81.0% to 88.5%." },
    { question: "What percentage is an A* in IGCSE?", answer: "There's no fixed percentage. In June 2026 the Extended A* ranged from about 70% in Co-ordinated Sciences to 89% in Maths, depending on subject and option." },
    { question: "Can you get an A* in Core IGCSE?", answer: "No. In Maths, Biology, Chemistry, Physics and Co-ordinated Sciences, Core papers are capped at grade C. You need Extended to reach A* or A*A*." },
    { question: "Do grade thresholds change every year?", answer: "They change every series. Chemistry papers 22, 42 and 52 needed 153 of 200 for an A* in November 2025 and 168 in June 2026." },
    { question: "Where do I find the full threshold tables?", answer: "Cambridge publishes a table for each subject and series. Our thresholds pages show the tables for the seven IGCSE subjects above." },
  ],
  relatedBanks: [
    { href: "/cambridge-igcse", label: "Cambridge IGCSE question banks" },
    { href: "/banks/igcse", label: "IGCSE Maths 0580 by topic" },
    { href: "/banks/igcse-additional", label: "Additional Maths 0606 by topic" },
    { href: "/articles/cambridge-a-level-grade-boundaries", label: "A Level grade boundaries 2026" },
  ],
  sources: [
    CAMBRIDGE_THRESHOLDS_JUNE_2026_MATHS,
    { href: "https://www.cambridgeinternational.org/Images/762853-additional-mathematics-0606-june-2026-grade-threshold-table.pdf", label: "Cambridge: Additional Mathematics 0606 June 2026 grade threshold table" },
    { href: "https://www.cambridgeinternational.org/Images/762855-biology-0610-june-2026-grade-threshold-table.pdf", label: "Cambridge: Biology 0610 June 2026 grade threshold table" },
    { href: "https://www.cambridgeinternational.org/Images/762856-chemistry-0620-june-2026-grade-threshold-table.pdf", label: "Cambridge: Chemistry 0620 June 2026 grade threshold table" },
    { href: "https://www.cambridgeinternational.org/Images/762857-physics-0625-june-2026-grade-threshold-table.pdf", label: "Cambridge: Physics 0625 June 2026 grade threshold table" },
    { href: "https://www.cambridgeinternational.org/Images/762860-co-ordinated-sciences-double-award-0654-june-2026-grade-threshold-table.pdf", label: "Cambridge: Co-ordinated Sciences 0654 June 2026 grade threshold table" },
    { href: "https://www.cambridgeinternational.org/Images/762817-economics-0455-june-2026-grade-threshold-table.pdf", label: "Cambridge: Economics 0455 June 2026 grade threshold table" },
  ],
};

const MATHS_0580_TOPICS: Article = {
  draft: false,
  slug: "igcse-maths-0580-most-tested-topics",
  title: "IGCSE Maths 0580: Which Topics Carry the Most Marks?",
  description: "Marks by topic across 4,174 real IGCSE Maths 0580 questions from 2016 to 2026, split into Core and Extended, with what to drill first.",
  eyebrow: "Cambridge IGCSE Mathematics 0580",
  answer: "Algebra and graphs carries the most marks in IGCSE Maths 0580: about 31% of Extended marks and 22% of Core marks in the 2021 to 2025 papers in our bank. Number is next at 18% in Extended and 32% in Core, so it leads Core. For Extended, drill Algebra and graphs, then Number, Trigonometry and Mensuration.",
  answerLink: { href: "/banks/igcse?topic=Algebra%20and%20graphs", label: "Practise Algebra and graphs" },
  publishedAt: "2026-12-01",
  updatedAt: "2026-12-01",
  readingMinutes: 6,
  comparison: {
    caption: "Share of marks by topic, 2021 to 2025 papers in our bank (marks in a typical sitting)",
    headings: ["Topic", "Extended (Papers 2 and 4, 200 marks)", "Core (Papers 1 and 3, 160 marks)"],
    rows: [
      { label: "Algebra and graphs", pastPaperPrep: "31.0%, about 62 marks", competitor: "22.3%, about 36 marks" },
      { label: "Number", pastPaperPrep: "18.1%, about 36 marks", competitor: "32.1%, about 51 marks" },
      { label: "Trigonometry", pastPaperPrep: "10.3%, about 21 marks", competitor: "5.9%, about 9 marks" },
      { label: "Mensuration", pastPaperPrep: "9.9%, about 20 marks", competitor: "8.2%, about 13 marks" },
      { label: "Statistics", pastPaperPrep: "8.6%, about 17 marks", competitor: "10.0%, about 16 marks" },
      { label: "Geometry", pastPaperPrep: "7.0%, about 14 marks", competitor: "10.2%, about 16 marks" },
      { label: "Transformations and vectors", pastPaperPrep: "6.7%, about 13 marks", competitor: "6.6%, about 11 marks" },
      { label: "Probability", pastPaperPrep: "4.6%, about 9 marks", competitor: "3.0%, about 5 marks" },
      { label: "Coordinate geometry", pastPaperPrep: "3.9%, about 8 marks", competitor: "1.7%, about 3 marks" },
    ],
  },
  sections: [
    {
      heading: "What we counted",
      paragraphs: [
        "The dataset is 4,174 questions from 225 IGCSE Maths 0580 papers, 2016 to 2026, worth 20,934 marks in total. Every question has one primary topic tag and its mark total. We counted on 30 November 2026, and used the topic labels the bank shows.",
        "For the comparison above we used the five full years 2021 to 2025, 140 papers, 70 Core and 70 Extended, so each year has the same number of papers. Questions that cross topics are counted once, under their primary tag. These are our tags, not an official Cambridge weighting.",
      ],
    },
    {
      heading: "Extended: Algebra and graphs is almost a third of the marks",
      paragraphs: [
        "Across 2021 to 2025, Extended papers gave 31.0% of marks to Algebra and graphs, about 62 of the 200 marks in a Paper 2 and Paper 4 sitting. That share has been steady: it sat between 29% and 35% in every year from 2016 to 2026 in our bank.",
        "Within it, algebraic manipulation is about half the marks, followed by equations and inequalities (17%) and calculus (14%), going by each question's first subtopic tag. Number comes second at 18.1%, with fractions, decimals and percentages (20% of those marks), bounds and estimation (16%) and ratio and proportion (14%) the biggest parts.",
        "Trigonometry and Mensuration come next at about 10% each. Trigonometry has grown: it took about 6% of Extended marks in 2016 and 10% to 13% in most years since 2022.",
      ],
      links: [
        { href: "/banks/igcse?topic=Algebra%20and%20graphs", label: "Algebra and graphs questions" },
        { href: "/banks/igcse?topic=Number", label: "Number questions" },
        { href: "/banks/igcse?topic=Trigonometry", label: "Trigonometry questions" },
        { href: "/banks/igcse?topic=Mensuration", label: "Mensuration questions" },
      ],
    },
    {
      heading: "Core: Number leads, then Algebra",
      paragraphs: [
        "On Core papers Number carries 32.1% of marks, about 51 of 160, and Algebra and graphs 22.3%. Together they are over half the paper. Geometry and Statistics follow at about 10% each, and Coordinate geometry is only 1.7%, around three marks a sitting.",
        "Within Core Number, fractions, decimals and percentages are 29% of the marks, then ratio, proportion and rates (19%) and number properties (18%).",
      ],
      links: [
        { href: "/banks/igcse?topic=Geometry", label: "Geometry questions" },
        { href: "/banks/igcse?topic=Statistics", label: "Statistics questions" },
      ],
    },
    {
      heading: "Number has the most questions but not the most marks",
      paragraphs: [
        "Across all years, Number has 1,319 questions, 31.6% of the 4,174 in the bank, but only 22.3% of the marks. Its questions average 3.5 marks, against about 6 for Algebra and graphs, Mensuration, Statistics and Trigonometry. Number is lots of short questions, and Algebra is fewer, longer ones where a slip costs method marks as well.",
        "So when you drill Number, you're practising fast accuracy. When you drill Algebra, you're practising multi-step working. They need different kinds of practice.",
      ],
    },
    {
      heading: "What to drill first",
      paragraphs: [
        "If you sit Extended, start with Algebra and graphs because it is the biggest block and the most stable. Then do Number, Trigonometry and Mensuration. These four topics are about 70% of the marks.",
        "If you sit Core, start with Number and Algebra and graphs, then Geometry and Statistics. Those four are about 75% of Core marks.",
        "The smallest topics, Probability and Coordinate geometry, are 8% to 9% of Extended marks between them. They are worth fixing last, but they are narrow, so a few focused sessions can win marks quickly. Always check your own paper's mark total on the day: the share can shift by several points from year to year.",
      ],
      links: [
        { href: "/banks/igcse", label: "Practise all 0580 topics" },
        { href: "/articles/igcse-maths-0580-past-papers-by-topic", label: "How to practise 0580 by topic" },
        { href: "/past-papers/igcse-maths-0580", label: "Free 0580 whole papers" },
      ],
    },
    BANK_ACCESS,
  ],
  faqs: [
    { question: "Which topic is most tested in IGCSE Maths 0580?", answer: "Algebra and graphs on Extended (31% of marks in 2021 to 2025 in our bank) and Number on Core (32%)." },
    { question: "How many marks is Algebra worth in the 0580 Extended papers?", answer: "About 62 of the 200 marks across Papers 2 and 4, on average over 2021 to 2025, based on our topic tags." },
    { question: "Is Trigonometry getting more important in IGCSE Maths?", answer: "In our bank it rose from about 6% of Extended marks in 2016 to 10% to 13% in most years from 2022 to 2026." },
    { question: "Are these official topic weightings?", answer: "No. They are counted from the questions in our bank using our own topic tags, one primary topic per question." },
    { question: "Which topics should Core students revise first?", answer: "Number and Algebra and graphs, which together make up over half of Core marks, then Geometry and Statistics." },
  ],
  relatedBanks: [
    { href: "/banks/igcse", label: "IGCSE Maths 0580 by topic" },
    { href: "/syllabus/igcse", label: "0580 course guide" },
    { href: "/articles/igcse-maths-0580-past-papers-by-topic", label: "IGCSE Maths 0580 past papers by topic" },
    { href: "/articles/igcse-grade-thresholds-how-many-marks-for-an-a-star", label: "How many marks for an A* in IGCSE" },
  ],
  sources: [
    { href: "https://www.cambridgeinternational.org/programmes-and-qualifications/cambridge-igcse-mathematics-0580/", label: "Cambridge International: IGCSE Mathematics 0580" },
  ],
};

export const RESULTS_THRESHOLDS_GUIDES: readonly Article[] = [
  CAMBRIDGE_NOV_2026_RESULTS,
  IB_NOV_2026_RESULTS,
  IGCSE_A_STAR_MARKS,
  MATHS_0580_TOPICS,
];
