import type { BankSlug } from "@/lib/catalog";
import { subjectSlugForBank } from "@/lib/past-paper-catalog";

/** Public changelog for /updates. Newest first; write for students, not for the codebase. */
export type UpdateTag = "New bank" | "New papers" | "Feature" | "Improvement";
export type UpdateTone = "math" | "chemistry" | "physics" | "biology" | "economics" | "coordinated" | "computer-science";

/** A plain link, or one subject with several level links ("Biology  HL · SL"). */
export type UpdateLink = { label: string; href: string } | { label: string; options: readonly { label: string; href: string }[] };

export type Update = {
  date: string; // YYYY-MM-DD
  tag: UpdateTag;
  title: string;
  body: string;
  tone?: UpdateTone;
  links?: readonly UpdateLink[];
  /** An in-page action for the dashboard card, for features without a page of their own. */
  action?: "pepper";
  /** One short line for the dashboard card; the body is too long there. Features get a card only when they have one. */
  teaser?: string;
};

export const COMING_SOON: readonly string[] = [
  "Course notes for more subjects",
];

const pair = (label: string, slug: string, suffix = "") => ({ label, options: [{ label: "HL", href: `${slug}-hl${suffix}` }, { label: "SL", href: `${slug}-sl${suffix}` }] });
const ib2026 = (label: string, slug: string) => pair(label, `/past-papers/${slug}`, "/2026");
const ibBank = (label: string, slug: string) => pair(label, `/banks/${slug}`);
const CHATGPT_APP = "https://chatgpt.com/plugins/plugin_asdk_app_6abec4a63a288191937b45f8a7adca79";
const bank = (label: string, slug: string) => ({ label, href: `/banks/${slug}` });

export const UPDATES: readonly Update[] = [
  { date: "2026-12-09", tag: "Feature", tone: "computer-science", title: "IB Computer Science course notes", body: "100 lessons covering the whole new IB Computer Science course at SL and HL: code in Python and Java with every program traced step by step, HL content marked, and each lesson linked to practice questions.", teaser: "100 lessons, code in Python and Java.", links: [{ label: "Read the notes", href: "/revision-notes/ib-computer-science" }] },
  { date: "2026-12-08", tag: "Feature", tone: "economics", title: "IB Economics course notes", body: "65 lessons covering the whole IB Economics course at SL and HL: every guide diagram drawn step by step, worked answers for Papers 1–3, HL content marked, and each lesson linked to practice questions.", teaser: "65 lessons, every diagram drawn step by step.", links: [{ label: "Read the notes", href: "/revision-notes/ib-economics" }] },
  { date: "2026-12-05", tag: "Feature", title: "Exam passes", body: "Pay once for the months left until your exams: from $5 a month for one bank to $22 for every bank, never more than a year of the annual plan. Pick any session from May/June 2027 to May/June 2029; passes never renew. Passes replace Lifetime, and anyone with Lifetime keeps it.", teaser: "Pay once, keep access until your exams end.", links: [{ label: "See exam passes", href: "/pricing?plan=pass" }] },
  { date: "2026-12-05", tag: "Feature", title: "Mark your own answers", body: "After you reveal an answer, tap Yes, Partly or No, and when Pepper marks your working the score is saved too. A new To retry filter brings back the questions you got wrong, your Progress page shows the topics to work on, and every four weeks of streak earns a freeze for a missed week.", teaser: "Mark yourself, then retry what you got wrong.", links: [{ label: "My progress", href: "/progress" }] },
  { date: "2026-12-05", tag: "Feature", title: "How often each topic comes up", body: "Pick a topic in a question bank to see how often it has appeared in the last 12 papers and roughly how many marks it is worth. Topic and syllabus pages show the same, paper by paper." },
  { date: "2026-12-05", tag: "Feature", title: "Free grade calculator", body: "Add up your IB Diploma points out of 45, including the EE and TOK bonus, or turn your IGCSE paper marks into a grade with Cambridge's thresholds for 7 subjects.", teaser: "IB points and IGCSE grades from your marks.", links: [{ label: "Grade calculator", href: "/grade-calculator" }] },
  { date: "2026-12-05", tag: "Improvement", title: "Pepper finds the question you mean", body: "Name a question, like \"2024 May paper 2 Q3 TZ1\" or \"0625/42/M/J/24 Q5\", and Pepper pulls it up and answers from its mark scheme. Ask about \"this question\" and it uses the one on your screen." },
  { date: "2026-12-05", tag: "Improvement", tone: "coordinated", title: "Explanations for the newest papers", body: "467 worked explanations: every Co-ordinated Sciences 0654 question from 2026, plus Computer Science 0478 Feb/March 2021 Paper 22.", links: [bank("Co-ordinated Sciences 0654", "igcse-coordinated-sciences-0654"), bank("Computer Science 0478", "igcse-computer-science-0478")] },
  { date: "2026-12-05", tag: "Improvement", title: "6 new guides", body: "Planning guides for the IB Extended Essay, Maths IA, TOK essay and exhibition, and Science IA, plus how to build an IB or IGCSE mock exam from past papers.", links: [{ label: "Guides", href: "/articles" }] },
  { date: "2026-12-04", tag: "Feature", tone: "biology", title: "IB Biology course notes", body: "88 lessons covering the whole IB Biology course at SL and HL, with HL content marked and each lesson linked to practice questions.", teaser: "88 lessons, each linked to practice questions.", links: [{ label: "Read the notes", href: "/revision-notes/ib-biology" }] },
  { date: "2026-12-04", tag: "New papers", tone: "coordinated", title: "Co-ordinated Sciences 2026 papers", body: "All 24 Co-ordinated Sciences 0654 papers from Feb/March and May/June 2026: 463 new questions by topic, plus the full papers. Computer Science 0478 also gains Feb/March 2021 Paper 22.", links: [{ label: "Practise 0654 by topic", href: "/banks/igcse-coordinated-sciences-0654" }, { label: "0654 2026 papers", href: "/past-papers/igcse-coordinated-sciences-0654/2026" }] },
  { date: "2026-12-02", tag: "Feature", title: "Track your practice", body: "Pick up where you left off from the dashboard, see what you've practised on your Progress page, keep a weekly streak, and filter to questions you haven't tried yet.", teaser: "Continue where you left off, with a weekly streak.", links: [{ label: "My progress", href: "/progress" }] },
  { date: "2026-12-02", tag: "Improvement", title: "IB Business Management explanations", body: "All 478 IB Business Management questions now have worked explanations, at HL and SL.", links: [ibBank("Business Management", "ib-business-management")] },
  { date: "2026-12-02", tag: "Improvement", title: "Steadier bank pages", body: "Bank pages show the first question sooner and no longer jump around as images load or when you come back to them." },
  { date: "2026-12-01", tag: "Feature", title: "Revise a topic from its questions", body: "Bank filters and revealed answers now link to the course notes lesson for that topic, where one exists.", links: [{ label: "Course notes", href: "/revision-notes" }] },
  { date: "2026-11-30", tag: "Improvement", title: "Search inside topic filters", body: "A search box in the Filters panel on every bank page finds topics, subtopics and years as you type." },
  { date: "2026-11-29", tag: "New bank", title: "CBSE Class 12 Economics and Accountancy", body: "3,799 more CBSE board questions from 2023 to 2026: 1,438 for Economics, by Macroeconomics and Indian Economic Development, and 2,361 for Accountancy, by Financial Statements and Computerised Accounting. 2023 is free.", links: [bank("Class 12 Economics", "cbse-12-economics"), bank("Class 12 Accountancy", "cbse-12-accountancy")] },
  { date: "2026-11-28", tag: "New bank", title: "CBSE Class 10 and Class 12", body: "13,562 CBSE board questions from 2023 to 2026 (main, compartment and Class 10’s 2026 second exam), sorted by chapter: Class 10 Maths (Standard and Basic) and Science, and Class 12 Physics, Chemistry, Maths and Biology. 2023 is free.", links: [bank("Class 10 Maths", "cbse-10-maths"), bank("Class 10 Science", "cbse-10-science"), bank("Class 12 Physics", "cbse-12-physics"), bank("Class 12 Chemistry", "cbse-12-chemistry"), bank("Class 12 Maths", "cbse-12-maths"), bank("Class 12 Biology", "cbse-12-biology")] },
  { date: "2026-11-25", tag: "Feature", title: "Ask Pepper", body: "A study helper on every page. Pepper marks your working from a photo, gives hints and finds questions on any topic.", teaser: "Hints and marking on any question.", action: "pepper" },
  { date: "2026-11-24", tag: "New bank", title: "IB Business Management HL and SL", body: "260 HL and 218 SL questions from 2020 to 2026, sorted by topic, with the case study shown alongside Paper 1 and Paper 3 questions. 2020 and 2021 are free.", links: [ibBank("Practise by topic", "ib-business-management")] },
  { date: "2026-11-22", tag: "New papers", title: "Full Computer Science and Further Maths papers", body: "266 more free A Level papers: 98 for Computer Science 9618 and 168 for Further Maths 9231, each with its mark scheme.", links: [{ label: "Computer Science 9618", href: "/past-papers/a-level-computer-science-9618" }, { label: "Further Maths 9231", href: "/past-papers/a-level-further-maths-9231" }] },
  { date: "2026-11-22", tag: "New bank", title: "A Level Computer Science 9618 and Further Maths 9231", body: "750 Computer Science questions from 2021 and 813 Further Maths questions from 2020, up to 2026, sorted by paper and topic. Computer Science 2021–2022 and Further Maths 2020–2021 are free.", links: [bank("Computer Science 9618", "a-level-computer-science-9618"), bank("Further Maths 9231", "a-level-further-maths-9231")] },
  { date: "2026-11-21", tag: "Improvement", title: "11 more A Level guides", body: "Past papers by topic for 9709, 9702, 9701 and 9700, 9708 topical MCQs, June 2026 grade boundaries, formula sheets, 9709 Mechanics vs Statistics, and comparisons of A Level revision sites, Save My Exams alternatives and ZNotes.", links: [{ label: "Best A Level revision sites", href: "/articles/best-cambridge-a-level-past-paper-websites" }, { label: "Guides", href: "/articles" }] },
  { date: "2026-11-20", tag: "Improvement", title: "5 A Level revision guides", body: "New guides on which 9709 Maths papers to sit, Pure 1 topics, 9702 Physics Paper 2 vs Paper 4, 9708 Economics essays, and moving up from IGCSE.", links: [{ label: "Moving up from IGCSE", href: "/articles/igcse-to-a-level-guide" }, { label: "Guides", href: "/articles" }] },
  { date: "2026-11-20", tag: "New papers", title: "Free A Level past papers", body: "911 Cambridge A Level papers from 2020 to 2026, each with its mark scheme, free to read without an account.", links: [{ label: "A Level past papers", href: "/past-papers/a-level" }] },
  { date: "2026-11-20", tag: "New bank", title: "A Level Biology 9700 and Economics 9708", body: "2,680 Biology and 3,207 Economics questions from 2020 to 2026, sorted by paper and topic. 2020 and 2021 are free.", links: [bank("Biology 9700", "a-level-biology-9700"), bank("Economics 9708", "a-level-economics-9708")] },
  { date: "2026-11-19", tag: "New bank", title: "A Level Physics 9702 and Chemistry 9701", body: "2,627 Physics and 2,220 Chemistry questions from 2020 to 2026, with each paper on its own tab. 2020 and 2021 are free.", links: [bank("Physics 9702", "a-level-physics-9702"), bank("Chemistry 9701", "a-level-chemistry-9701")] },
  { date: "2026-11-18", tag: "New bank", tone: "math", title: "Cambridge A Level Maths 9709", body: "2,118 questions from 2020 to 2026 with a tab for each paper, Pure 1 to Stats 2. Pure 1–3 questions have worked explanations, and 2020 and 2021 are free.", links: [bank("Practise by topic", "a-level-maths-9709"), { label: "A Level banks", href: "/cambridge-a-level" }] },
  { date: "2026-11-13", tag: "Feature", tone: "physics", title: "IGCSE Physics 0625 course notes", body: "62 lessons covering the whole 0625 syllabus, with Extended content marked and each lesson linked to practice questions.", links: [{ label: "Read the notes", href: "/revision-notes/igcse-physics-0625" }] },
  { date: "2026-11-11", tag: "Improvement", title: "Lessons linked from more bank topics", body: "Topics on the IB Chemistry, Physics and Maths AI bank pages now link to the lesson that teaches them.", links: [ibBank("Chemistry", "ib-chemistry"), ibBank("Physics", "ib-physics"), ibBank("Maths AI", "ib-ai")] },
  { date: "2026-11-11", tag: "Improvement", title: "Faster notes and worksheets", body: "Course notes are lighter to load, worksheets open faster, and Build a paper no longer crashes on iPhone.", links: [{ label: "Build a paper", href: "/worksheets/build" }] },
  { date: "2026-11-10", tag: "Feature", tone: "math", title: "IB Maths AI course notes", body: "78 lessons for Maths AI at SL and HL, with calculator steps for statistics and links to practice questions.", teaser: "78 lessons, each linked to practice questions.", links: [{ label: "Read the notes", href: "/revision-notes/ib-math-ai" }] },
  { date: "2026-11-08", tag: "Feature", tone: "physics", title: "IB Physics course notes", body: "68 lessons covering the whole IB Physics course, each linked to practice questions on its topic.", teaser: "68 lessons, each linked to practice questions.", links: [{ label: "Read the notes", href: "/revision-notes/ib-physics" }] },
  { date: "2026-11-08", tag: "Feature", tone: "chemistry", title: "IB Chemistry course notes", body: "71 lessons covering the whole IB Chemistry course, each linked to practice questions on its topic.", teaser: "71 lessons, each linked to practice questions.", links: [{ label: "Read the notes", href: "/revision-notes/ib-chemistry" }] },
  { date: "2026-11-08", tag: "Feature", title: "A page for teachers", body: "Everything teachers can share for free, plus a button to copy a link to any worked answer on a paper page.", links: [{ label: "For teachers", href: "/teachers" }] },
  { date: "2026-11-08", tag: "Improvement", title: "8 new revision guides", body: "New guides including Additional Maths, Computer Science and IB Economics, and 27 older guides brought up to date.", links: [{ label: "Guides", href: "/articles" }] },
  { date: "2026-11-07", tag: "Improvement", title: "Worked answers on free papers", body: "Free past-paper pages now show their worked answers right on the page.", links: [{ label: "Full past papers", href: "/past-papers" }] },
  { date: "2026-11-05", tag: "Feature", tone: "math", title: "IGCSE Maths 0580 course notes", body: "72 lessons covering the whole 0580 syllabus, each linked to practice questions on its topic.", teaser: "72 lessons, each linked to practice questions.", links: [{ label: "Read the notes", href: "/revision-notes/igcse-maths-0580" }] },
  { date: "2026-11-04", tag: "Feature", tone: "math", title: "IB Maths AA course notes", body: "83 lessons for Maths AA at SL and HL, with worked examples, command terms and a cheat sheet for each topic.", teaser: "83 lessons with worked examples.", links: [{ label: "Read the notes", href: "/revision-notes/ib-math-aa" }, { label: "All notes", href: "/revision-notes" }] },
  { date: "2026-10-30", tag: "Improvement", title: "Topic filters stay on topic", body: "Picking topics on a bank page or in Build a paper now gives questions mainly about those topics, not ones that only touch them.", links: [{ label: "Build a paper", href: "/worksheets/build" }] },
  { date: "2026-10-28", tag: "Improvement", title: "Every question now explained", body: "The last 1,490 worked explanations are in, so every question in every bank now has one.", links: [ibBank("Chemistry", "ib-chemistry"), ibBank("Biology", "ib-biology"), bank("Additional Maths 0606", "igcse-additional")] },
  { date: "2026-10-28", tag: "Improvement", tone: "chemistry", title: "Cut-off IB mark schemes repaired", body: "Sideways IB Chemistry mark schemes from 2017–2019 now show in full, with fixes to some IB Physics and Additional Maths questions too.", links: [ibBank("Chemistry", "ib-chemistry")] },
  { date: "2026-10-27", tag: "Improvement", title: "Older years explained", body: "4,961 worked explanations for 2016–2019 papers across the IGCSE sciences, Maths, Additional Maths and the IB sciences.", links: [bank("Biology 0610", "igcse-biology-0610"), bank("Chemistry 0620", "igcse-chemistry-0620"), bank("Physics 0625", "igcse-physics-0625"), bank("Maths 0580", "igcse")] },
  { date: "2026-10-27", tag: "New papers", tone: "economics", title: "IB Economics exam-style booklets", body: "10 PDF booklets of notes and exam practice on microeconomics, policy and inequality.", links: [{ label: "IB Economics", href: "/banks/ib-economics/exam-style" }] },
  { date: "2026-10-26", tag: "Improvement", title: "3,706 more explanations", body: "Worked explanations for 2019–2022 papers in Co-ordinated Sciences, Economics, Biology, Chemistry, Physics and IB Chemistry.", links: [bank("Co-ordinated Sciences 0654", "igcse-coordinated-sciences-0654"), bank("Economics 0455", "igcse-economics-0455"), ibBank("Chemistry", "ib-chemistry")] },
  { date: "2026-10-26", tag: "Improvement", tone: "coordinated", title: "Misprinted answer key corrected", body: "Cambridge's published key for Co-ordinated Sciences Nov 2020 Paper 23 had questions 8–14 wrong. Those answers are now correct.", links: [bank("Co-ordinated Sciences 0654", "igcse-coordinated-sciences-0654")] },
  { date: "2026-10-25", tag: "Feature", title: "More free years", body: "About 9,850 more free questions: IGCSE sciences, Economics and Computer Science up to 2021, IB sciences 2016–2020 and IB Computer Science 2019–2020.", links: [{ label: "Pricing", href: "/pricing" }] },
  { date: "2026-10-25", tag: "Improvement", title: "IB Computer Science and Co-ordinated Sciences explanations", body: "2,428 worked explanations, including IB Computer Science 2019–2023, Co-ordinated Sciences 2023–2024, and Maths and Additional Maths 2020.", links: [ibBank("Computer Science", "ib-computer-science"), bank("Co-ordinated Sciences 0654", "igcse-coordinated-sciences-0654"), bank("Maths 0580", "igcse")] },
  { date: "2026-10-24", tag: "Feature", title: "Questions and full papers linked", body: "A Full paper button on each question opens the paper at that question, and every paper page links to practice on its topics.", links: [{ label: "Full past papers", href: "/past-papers" }] },
  { date: "2026-10-24", tag: "Improvement", title: "Chemistry 2022 and Maths 2021 explanations", body: "2,130 worked explanations for Chemistry 0620 2022, Maths 0580 2021, Additional Maths 0606 2021 and Co-ordinated Sciences 0654 2021.", links: [bank("Chemistry 0620", "igcse-chemistry-0620"), bank("Maths 0580", "igcse"), bank("Additional Maths 0606", "igcse-additional"), bank("Co-ordinated Sciences 0654", "igcse-coordinated-sciences-0654")] },
  { date: "2026-10-23", tag: "Improvement", title: "2023 explanations for four IGCSE banks", body: "2,402 worked explanations for the 2023 papers in Biology 0610, Chemistry 0620, Physics 0625 and Economics 0455.", links: [bank("Biology 0610", "igcse-biology-0610"), bank("Chemistry 0620", "igcse-chemistry-0620"), bank("Physics 0625", "igcse-physics-0625"), bank("Economics 0455", "igcse-economics-0455")] },
  { date: "2026-10-23", tag: "Improvement", title: "2022 explanations for Biology, Physics and Economics", body: "1,696 worked explanations for the 2022 papers in Biology 0610, Physics 0625 and Economics 0455.", links: [bank("Biology 0610", "igcse-biology-0610"), bank("Physics 0625", "igcse-physics-0625"), bank("Economics 0455", "igcse-economics-0455")] },
  { date: "2026-10-23", tag: "Improvement", tone: "economics", title: "Economics mark scheme fixed", body: "Questions 2 to 4 of Economics 0455 June 2022 Paper 2 now show the right mark-scheme rows.", links: [bank("Economics 0455", "igcse-economics-0455")] },
  { date: "2026-10-22", tag: "Improvement", title: "Smoother checkout", body: "Backing out of checkout no longer locks you out for 10 minutes, and the page keeps you posted while payment finishes.", links: [{ label: "Pricing", href: "/pricing" }] },
  { date: "2026-10-22", tag: "Improvement", title: "Free sample years explained", body: "Every free question now has a worked explanation in Maths 0580 (2016–2018), and in Biology 0610, Chemistry 0620, Physics 0625 and Economics 0455 (2021).", links: [bank("Maths 0580", "igcse"), bank("Biology 0610", "igcse-biology-0610"), bank("Chemistry 0620", "igcse-chemistry-0620"), bank("Physics 0625", "igcse-physics-0625"), bank("Economics 0455", "igcse-economics-0455")] },
  { date: "2026-10-22", tag: "Improvement", title: "Economics 2024 and IB Physics SL 2019 explanations", body: "Worked explanations for all 245 Economics 0455 questions from 2024 and 148 IB Physics SL questions from 2019.", links: [bank("Economics 0455", "igcse-economics-0455"), bank("Physics SL", "ib-physics-sl")] },
  { date: "2026-10-21", tag: "Improvement", title: "IB Chemistry, Biology and Economics 2021–2023", body: "2,115 worked explanations for IB Chemistry, Biology and Economics questions from 2021 to 2023, at HL and SL.", links: [ibBank("Chemistry", "ib-chemistry"), ibBank("Biology", "ib-biology"), ibBank("Economics", "ib-economics")] },
  { date: "2026-10-21", tag: "Improvement", title: "IB mark schemes repaired", body: "Missing mark-scheme lines are back in nine IB Economics questions and one IB Chemistry question, and 20 IB Chemistry HL questions from 2019 have returned.", links: [ibBank("Economics", "ib-economics"), ibBank("Chemistry", "ib-chemistry")] },
  { date: "2026-10-21", tag: "Improvement", tone: "math", title: "Additional Maths 2022 and 2023 explanations", body: "Worked explanations for all 306 Additional Maths 0606 questions from 2022 and 2023.", links: [bank("Additional Maths 0606", "igcse-additional")] },
  { date: "2026-10-20", tag: "Improvement", tone: "computer-science", title: "IB Computer Science explanations", body: "488 IB Computer Science questions from 2024 to 2026 now have worked explanations, at HL and SL.", links: [ibBank("Computer Science", "ib-computer-science")] },
  { date: "2026-10-20", tag: "Improvement", tone: "physics", title: "IB Physics SL 2021–2023 explanations", body: "Worked explanations for 407 IB Physics SL questions from 2021 to 2023.", links: [bank("Physics SL", "ib-physics-sl")] },
  { date: "2026-10-20", tag: "New bank", tone: "computer-science", title: "IB Computer Science HL and SL", body: "506 HL and 391 SL questions from 2019 to 2026, sorted by topic and matched to the new syllabus where they fit.", links: [ibBank("Practise by topic", "ib-computer-science")] },
  { date: "2026-10-20", tag: "New bank", tone: "computer-science", title: "IGCSE Computer Science 0478", body: "847 questions from 105 papers (2019–2026), sorted by topic, each with a worked explanation that shows code properly.", links: [{ label: "Practise by topic", href: "/banks/igcse-computer-science-0478" }, { label: "Full past papers", href: "/past-papers/igcse-computer-science-0478" }] },
  { date: "2026-10-20", tag: "Improvement", title: "Chemistry and Physics 2024 explanations", body: "All 704 Chemistry 0620 and 764 Physics 0625 questions from 2024 now have worked explanations.", links: [bank("Chemistry 0620", "igcse-chemistry-0620"), bank("Physics 0625", "igcse-physics-0625")] },
  { date: "2026-10-20", tag: "Improvement", title: "Smoother PDF downloads", body: "Downloading the same worksheet again is free, big exports ask first, and you choose where the answers go after pressing Download.", links: [{ label: "My worksheets", href: "/worksheets" }] },
  { date: "2026-10-19", tag: "Feature", tone: "computer-science", title: "Computer Science in ChatGPT", body: "The PastPaperPrep app in ChatGPT now covers IGCSE Computer Science too.", links: [{ label: "PastPaperPrep in ChatGPT", href: CHATGPT_APP }] },
  { date: "2026-10-19", tag: "Improvement", title: "More Maths and Biology explanations", body: "Worked explanations for Maths 0580 2022 and 2023, Biology 0610 2024 and Additional Maths 0606 2024.", links: [bank("Maths 0580", "igcse"), bank("Biology 0610", "igcse-biology-0610"), bank("Additional Maths 0606", "igcse-additional")] },
  { date: "2026-10-19", tag: "Improvement", title: "IB 2024 explanations", body: "1,020 more worked explanations for IB sciences and Economics, mostly from 2024.", links: [ibBank("Biology", "ib-biology"), ibBank("Chemistry", "ib-chemistry"), ibBank("Physics", "ib-physics"), ibBank("Economics", "ib-economics")] },
  { date: "2026-10-19", tag: "Improvement", title: "Figures shown with IB questions", body: "When several IB questions share a figure, each of them now shows it." },
  { date: "2026-10-18", tag: "Improvement", title: "Explanations for 2024 and 2025", body: "Worked explanations for Biology 0610 2025, Maths 0580 2024, the IB sciences 2020 free year, and Chemistry and Physics 2025.", links: [bank("Biology 0610", "igcse-biology-0610"), bank("Maths 0580", "igcse"), bank("Physics 0625", "igcse-physics-0625")] },
  { date: "2026-10-17", tag: "Improvement", title: "290 mark schemes repaired", body: "Cut-off mark schemes in Co-ordinated Sciences, Chemistry and Physics now show in full.", links: [bank("Co-ordinated Sciences 0654", "igcse-coordinated-sciences-0654"), bank("Chemistry 0620", "igcse-chemistry-0620"), bank("Physics 0625", "igcse-physics-0625")] },
  { date: "2026-10-17", tag: "Improvement", title: "1,458 more explanations", body: "Worked explanations added across Co-ordinated Sciences, Economics, Biology, Chemistry, Additional Maths and Physics.", links: [bank("Economics 0455", "igcse-economics-0455"), bank("Co-ordinated Sciences 0654", "igcse-coordinated-sciences-0654")] },
  { date: "2026-10-16", tag: "Improvement", title: "3,081 more explanations", body: "Most 2026 papers now have worked explanations, plus more for the IB and IGCSE sciences." },
  { date: "2026-10-16", tag: "Feature", tone: "chemistry", title: "Periodic Table button", body: "Open the Periodic Table beside any Chemistry or Co-ordinated Sciences question.", links: [bank("Chemistry 0620", "igcse-chemistry-0620"), bank("Co-ordinated Sciences 0654", "igcse-coordinated-sciences-0654")] },
  { date: "2026-10-16", tag: "Improvement", title: "Blank pages removed", body: "1,065 blank-page images no longer appear in the science banks." },
  { date: "2026-10-16", tag: "Improvement", title: "Fewer download limits", body: "Members are much less likely to hit a daily limit when exporting PDFs.", links: [{ label: "My worksheets", href: "/worksheets" }] },
  { date: "2026-10-16", tag: "Improvement", title: "Cleaner PDF worksheets", body: "A clearer title block, bigger question numbers, sensible file names and a “1 mark” label where it applies." },
  { date: "2026-10-16", tag: "Improvement", title: "Marks match the printed papers", body: "Question totals in Physics, Chemistry, Co-ordinated Sciences and Biology now match the printed papers." },
  { date: "2026-10-15", tag: "New papers", title: "IB May 2026 papers", body: "Official May 2026 papers for Biology, Chemistry, Physics, Economics and Maths AI — 942 new questions.", links: [ib2026("Biology", "ib-biology"), ib2026("Chemistry", "ib-chemistry"), ib2026("Physics", "ib-physics"), ib2026("Economics", "ib-economics"), ib2026("Maths AI", "ib-math-ai")] },
  { date: "2026-10-15", tag: "Feature", title: "Build a paper on one screen", body: "Pick topics and years, watch the paper build live, then save or download it in place.", links: [{ label: "Build a paper", href: "/worksheets/build" }] },
  { date: "2026-10-15", tag: "Improvement", title: "2,125 explanations for the latest years", body: "Worked explanations for Maths 0580 2025–26, Additional Maths, IB Chemistry, Economics, Biology, Physics SL and Physics 0625.", links: [bank("Maths 0580", "igcse"), bank("Additional Maths 0606", "igcse-additional")] },
  { date: "2026-10-15", tag: "Feature", title: "PastPaperPrep in ChatGPT", body: "Ask ChatGPT for past-paper questions on a topic and get practice cards that link back to the full set here.", links: [{ label: "PastPaperPrep in ChatGPT", href: CHATGPT_APP }] },
  { date: "2026-10-15", tag: "New papers", tone: "math", title: "More exam-style practice", body: "New sets on Indices and Advanced Trigonometry for Maths 0580, Sets and Probability for AA SL, and four Functions booklets for AA HL.", links: [{ label: "Maths 0580", href: "/banks/igcse/exam-style" }, { label: "AA SL", href: "/banks/ib-sl/exam-style" }, { label: "AA HL", href: "/banks/ib-hl/exam-style" }] },
  { date: "2026-10-14", tag: "New papers", title: "More 2026 IGCSE papers", body: "Biology 0610 May/June, Economics 0455, Maths 0580 Core and Additional Maths 0606 Feb/March.", links: [{ label: "Biology 0610", href: "/past-papers/igcse-biology-0610/2026" }, { label: "Economics 0455", href: "/past-papers/igcse-economics-0455/2026" }, { label: "Maths 0580", href: "/past-papers/igcse-maths-0580/2026" }, { label: "Additional Maths 0606", href: "/past-papers/igcse-additional-maths-0606/2026" }] },
  { date: "2026-10-14", tag: "New papers", tone: "math", title: "IB Maths AA May 2026", body: "The official May 2026 Maths AA papers are in.", links: [ib2026("Maths AA", "ib-math-aa")] },
  { date: "2026-10-14", tag: "Improvement", title: "Cut-off questions repaired", body: "273 clipped Additional Maths answers, 20 Biology questions and 13 Economics questions now show in full.", links: [bank("Additional Maths 0606", "igcse-additional"), bank("Biology 0610", "igcse-biology-0610"), bank("Economics 0455", "igcse-economics-0455")] },
  { date: "2026-10-14", tag: "Feature", title: "Smarter search", body: "One search box understands paper codes, topics and subjects, with a switch between topic practice and full papers.", links: [{ label: "Try it", href: "/" }] },
  { date: "2026-10-14", tag: "Improvement", title: "Clearer answers", body: "Multiple-choice answers show as a letter, and mark schemes appear at their natural size." },
  { date: "2026-10-13", tag: "Feature", title: "Free full past papers", body: "Whole past papers for every bank, free — read them here, use a timer and mark your own work on supported papers.", links: [{ label: "Full past papers", href: "/past-papers" }] },
  { date: "2026-10-13", tag: "Feature", title: "Report a problem", body: "Spot a wrong mark or a cut-off image? Flag it from the question card and we'll fix it." },
  { date: "2026-10-12", tag: "Feature", title: "Worked explanations", body: "An Explanation button with step-by-step solutions, starting with 2,088 IB Maths questions and 1,875 IB Physics HL questions.", links: [ibBank("Maths AA", "ib"), bank("Physics HL", "ib-physics-hl")] },
  { date: "2026-10-12", tag: "Improvement", title: "Easier sign-in", body: "Continue with Google, or type the code from your email instead of clicking a link.", links: [{ label: "Log in", href: "/login" }] },
  { date: "2026-10-11", tag: "Improvement", title: "A new homepage", body: "A quick-start picker, pastel subject cards, smoother page changes and a simpler phone menu.", links: [{ label: "Home", href: "/" }] },
  { date: "2026-10-10", tag: "Improvement", title: "Refreshed bank pages", body: "Save PDF straight from a bank page, and find saved sets faster in My worksheets.", links: [{ label: "My worksheets", href: "/worksheets" }] },
  { date: "2026-10-10", tag: "Improvement", title: "Clearer pricing", body: "Plans explain themselves, and the free plan has its own card.", links: [{ label: "Pricing", href: "/pricing" }] },
  { date: "2026-10-09", tag: "Improvement", title: "Exam-size printing", body: "Multi-page questions now print at exam size on A4 without being cut off." },
  { date: "2026-10-08", tag: "Feature", tone: "math", title: "Exam-style worksheets by course", body: "Eleven exam-style worksheets for AA SL, Maths 0580 and Additional Maths 0606, ready to open and print.", links: [{ label: "Maths 0580", href: "/banks/igcse/exam-style" }, { label: "Additional Maths 0606", href: "/banks/igcse-additional/exam-style" }, { label: "AA SL", href: "/banks/ib-sl/exam-style" }] },
  { date: "2026-10-07", tag: "Feature", title: "Lifetime All Access", body: "Pay once for All Access with no renewals.", links: [{ label: "Pricing", href: "/pricing" }] },
  { date: "2026-10-05", tag: "Improvement", tone: "math", title: "Maths filters follow the syllabus", body: "Maths 0580 and Additional Maths 0606 filter by syllabus section, and missing questions such as surds are back.", links: [bank("Maths 0580", "igcse"), bank("Additional Maths 0606", "igcse-additional")] },
  { date: "2026-10-02", tag: "Improvement", title: "Missing mark schemes restored", body: "Brought back 2,007 Maths answers and 2,180 IGCSE science written answers." },
  { date: "2026-09-30", tag: "Improvement", title: "Syllabus filters for six banks", body: "Six IGCSE banks now filter by their syllabus topics.", links: [{ label: "IGCSE banks", href: "/cambridge-igcse" }] },
  { date: "2026-09-29", tag: "Feature", title: "Choose where answers go", body: "Put answers after each question or at the end of your PDF.", links: [{ label: "My worksheets", href: "/worksheets" }] },
  { date: "2026-09-28", tag: "Feature", title: "Generate a practice paper", body: "Pick topics and years, choose a question count or exact marks, and preview the paper before saving.", links: [{ label: "Build a paper", href: "/worksheets/build" }] },
  { date: "2026-09-28", tag: "Feature", title: "Referral rewards", body: "Share your link. Eligible referrals can earn bill credits after review." },
  { date: "2026-09-28", tag: "Improvement", title: "Focus view for exam-style PDFs", body: "Exam-style PDFs open in a distraction-free page view." },
  { date: "2026-09-27", tag: "Improvement", title: "Science filters restored", body: "Missing questions are back in the Biology, Physics, Chemistry and Co-ordinated Sciences filters, including 2026 Physics." },
  { date: "2026-09-26", tag: "Feature", title: "Dark mode", body: "Switch to a dark theme from the menu." },
  { date: "2026-09-26", tag: "Feature", title: "Manage your plan", body: "See what you own, switch plans and remove banks from your Account page.", links: [{ label: "My account", href: "/account" }] },
  { date: "2026-09-25", tag: "Feature", title: "Add a single bank", body: "Members can add one more bank later without changing their plan.", links: [{ label: "Pricing", href: "/pricing" }] },
  { date: "2026-09-25", tag: "Feature", title: "Share question sets", body: "Send a friend the exact set of questions you picked." },
  { date: "2026-09-25", tag: "New papers", tone: "math", title: "More AA HL practice", body: "Exam-style practice for AA HL on proof by induction, binomial and counting.", links: [{ label: "AA HL", href: "/banks/ib-hl/exam-style" }] },
  { date: "2026-09-24", tag: "Feature", title: "Save and edit worksheets", body: "Save worksheets to your library, reopen them and edit them later.", links: [{ label: "My worksheets", href: "/worksheets" }] },
  { date: "2026-09-24", tag: "New papers", tone: "math", title: "Maths 0580 Core papers", body: "Core papers from 2021 to 2025, with Core and Extended filters on the same page.", links: [bank("Maths 0580", "igcse")] },
  { date: "2026-09-23", tag: "Feature", tone: "math", title: "Exam-style practice (beta)", body: "AA SL Trigonometry with five practice sets and worked solutions.", links: [{ label: "AA SL", href: "/banks/ib-sl/exam-style" }] },
  { date: "2026-09-23", tag: "Improvement", tone: "chemistry", title: "Better Chemistry filters", body: "Chemistry 0620 topic filters corrected.", links: [bank("Chemistry 0620", "igcse-chemistry-0620")] },
  { date: "2026-09-22", tag: "Improvement", title: "Filters follow the syllabus", body: "IB Maths AA, IB Biology and IGCSE Biology filters rebuilt from their syllabuses with student-friendly names.", links: [bank("Biology 0610", "igcse-biology-0610"), ibBank("IB Biology", "ib-biology")] },
  { date: "2026-09-21", tag: "New papers", title: "IB sciences back to 2016", body: "IB Chemistry, Physics and Biology now cover papers from 2016.", links: [ibBank("Chemistry", "ib-chemistry"), ibBank("Physics", "ib-physics"), ibBank("Biology", "ib-biology")] },
  { date: "2026-09-20", tag: "New papers", title: "Biology and Economics expanded", body: "Biology 0610 now covers 2019–2026 and Economics 0455 covers 2019–2025.", links: [bank("Biology 0610", "igcse-biology-0610"), bank("Economics 0455", "igcse-economics-0455")] },
  { date: "2026-09-20", tag: "Improvement", title: "Sign-in links that work", body: "Email security scanners no longer use up your sign-in link before you click it.", links: [{ label: "Log in", href: "/login" }] },
  { date: "2026-09-15", tag: "New bank", tone: "coordinated", title: "Co-ordinated Sciences 0654", body: "A new IGCSE bank for Co-ordinated Sciences, sorted by topic.", links: [bank("Co-ordinated Sciences 0654", "igcse-coordinated-sciences-0654")] },
  { date: "2026-09-15", tag: "Improvement", title: "Redesigned site", body: "A new homepage, easier bank browsing and a more consistent look." },
  { date: "2026-09-14", tag: "New bank", title: "Chemistry 0620 and Physics 0625", body: "Two new IGCSE science banks, sorted by topic.", links: [bank("Chemistry 0620", "igcse-chemistry-0620"), bank("Physics 0625", "igcse-physics-0625")] },
  { date: "2026-09-13", tag: "New bank", title: "Biology 0610 and Economics 0455", body: "Two new IGCSE banks, sorted by topic.", links: [bank("Biology 0610", "igcse-biology-0610"), bank("Economics 0455", "igcse-economics-0455")] },
  { date: "2026-09-12", tag: "Feature", title: "Pick your banks", body: "Choose exactly which banks you want, with a bundle for two.", links: [{ label: "Pricing", href: "/pricing" }] },
  { date: "2026-09-11", tag: "New bank", tone: "economics", title: "IB Economics", body: "New IB Economics banks for HL and SL, from 2021 onwards.", links: [ibBank("Economics", "ib-economics")] },
  { date: "2026-09-08", tag: "New bank", title: "IB Chemistry, Physics and Biology", body: "Three new IB science banks at HL and SL.", links: [ibBank("Chemistry", "ib-chemistry"), ibBank("Physics", "ib-physics"), ibBank("Biology", "ib-biology")] },
  { date: "2026-08-31", tag: "Improvement", tone: "math", title: "Sharper Maths topics", body: "Maths 0580, Additional Maths 0606 and IB Maths AA and AI questions were re-checked and tagged to more accurate topics.", links: [bank("Maths 0580", "igcse"), bank("Additional Maths 0606", "igcse-additional")] },
];

type Href = { href: string };
/** Drops links to banks that aren't live and to the past-paper library while it's off. */
export function linkResolver({ pastPapers, liveBanks }: { pastPapers: boolean; liveBanks: ReadonlySet<string> }) {
  // Exam-style collections are their own static pages, live whether or not a bank of that name is.
  const live = ({ href }: Href) => href.startsWith("/past-papers") ? pastPapers : href.startsWith("/banks/") && !href.endsWith("/exam-style") ? liveBanks.has(href.split("/")[2]) : true;
  return (links: readonly UpdateLink[] = []): UpdateLink[] => links.flatMap((link): UpdateLink[] => {
    if (!("options" in link)) return live(link) ? [link] : [];
    const options = link.options.filter(live);
    return options.length ? [{ ...link, options }] : [];
  });
}

/** Stable anchor for an entry, e.g. "2026-10-15-ib-may-2026-papers". */
export const updateId = ({ date, title }: Pick<Update, "date" | "title">) => `${date}-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`;

export type UpdateNews = { date: string; tag: UpdateTag; title: string; body: string; href: string };
const NEWS_MAX_AGE_DAYS = 30;

/** The newest headline updates (new banks, papers and features, not fixes) from the last month, for the homepage and dashboard.
 *  Empty once everything is over a month old, so those places never advertise stale news. */
export function recentNews(count: number, now = new Date()): UpdateNews[] {
  const cutoff = now.getTime() - NEWS_MAX_AGE_DAYS * 86_400_000;
  const shipped = (update: Update) => { const at = new Date(`${update.date}T00:00:00Z`).getTime(); return at >= cutoff && at <= now.getTime(); };
  return UPDATES
    .filter((update) => update.tag !== "Improvement" && shipped(update))
    .slice(0, count)
    .map((update) => ({ date: update.date, tag: update.tag, title: update.title, body: update.body, href: `/updates#${updateId(update)}` }));
}

const linkHrefs = (update: Update) => (update.links ?? []).flatMap((link) => "href" in link ? [link.href] : link.options.map((option) => option.href));

/**
 * The date content last changed, read from the public changelog so "Updated" lines are never a build stamp.
 * With paths, only updates linking to one of them (or a page beneath it) count.
 */
export function lastUpdated(paths?: readonly string[]): string | undefined {
  const matches = (href: string) => paths!.some((path) => href === path || href.startsWith(`${path}/`) || href.startsWith(`${path}?`));
  return UPDATES.filter((update) => !paths || linkHrefs(update).some(matches)).map(({ date }) => date).sort().at(-1);
}

/** "20 Oct 2026": unambiguous for readers in every country. */
export const formatUpdateDate = (date: string) => new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** Last change to a bank's topic questions or its full-paper library. */
export const bankLastUpdated = (bankSlug: BankSlug) => lastUpdated([`/banks/${bankSlug}`, `/past-papers/${subjectSlugForBank(bankSlug)}`]);
