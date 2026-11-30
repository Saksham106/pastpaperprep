import Link from "next/link";
import { articlesForBank } from "@/lib/article-links";
import type { Bank } from "@/lib/banks";
import { BankWorkedExample } from "@/components/BankWorkedExample";
import { hasFreeTier } from "@/lib/access";

/** Each CBSE bank's own chapter-wise guide (src/lib/article-clusters/cbse-guides-2026-11.ts). */
const CBSE_GUIDE: Record<string, { href: string; label: string }> = {
  "cbse-10-maths": { href: "/articles/cbse-class-10-maths-previous-year-questions-chapter-wise", label: "Class 10 Maths PYQ chapter-wise guide" },
  "cbse-10-science": { href: "/articles/cbse-class-10-science-previous-year-questions-chapter-wise", label: "Class 10 Science PYQ chapter-wise guide" },
  "cbse-12-physics": { href: "/articles/cbse-class-12-physics-previous-year-questions-chapter-wise", label: "Class 12 Physics PYQ chapter-wise guide" },
  "cbse-12-chemistry": { href: "/articles/cbse-class-12-chemistry-previous-year-questions-chapter-wise", label: "Class 12 Chemistry PYQ chapter-wise guide" },
  "cbse-12-maths": { href: "/articles/cbse-class-12-maths-previous-year-questions-chapter-wise", label: "Class 12 Maths PYQ chapter-wise guide" },
  "cbse-12-biology": { href: "/articles/cbse-class-12-biology-previous-year-questions-chapter-wise", label: "Class 12 Biology PYQ chapter-wise guide" },
  "cbse-12-economics": { href: "/articles/cbse-class-12-economics-previous-year-questions-chapter-wise", label: "Class 12 Economics PYQ chapter-wise guide" },
  "cbse-12-accountancy": { href: "/articles/cbse-class-12-accountancy-previous-year-questions-chapter-wise", label: "Class 12 Accountancy PYQ chapter-wise guide" },
};

function guideFor(bank: Bank) {
  if (CBSE_GUIDE[bank.slug]) return CBSE_GUIDE[bank.slug];
  if (bank.slug === "igcse") {
    return {
      href: "/articles/igcse-maths-0580-past-papers-by-topic",
      label: "IGCSE 0580 revision guide",
    };
  }

  if (bank.slug === "igcse-additional" || bank.slug === "a-level-maths-9709" || bank.slug === "a-level-physics-9702" || bank.slug === "a-level-chemistry-9701" || bank.slug === "a-level-biology-9700" || bank.slug === "a-level-economics-9708" || bank.slug === "a-level-computer-science-9618" || bank.slug === "a-level-further-maths-9231") {
    return {
      href: "/articles/how-to-use-maths-past-papers-effectively",
      label: "Past paper revision method",
    };
  }

  if (bank.slug === "ib-chemistry-hl" || bank.slug === "ib-chemistry-sl") {
    return {
      href: "/articles",
      label: "Revision guides",
    };
  }

  if (bank.slug === "ib-physics-hl" || bank.slug === "ib-physics-sl") {
    return {
      href: "/articles",
      label: "IB Physics revision guides",
    };
  }

  if (bank.slug === "ib-biology-hl" || bank.slug === "ib-biology-sl") {
    return {
      href: "/articles/ib-biology-past-papers-by-topic",
      label: "IB Biology revision guide",
    };
  }

  if (bank.slug === "ib-computer-science-hl" || bank.slug === "ib-computer-science-sl") {
    return {
      href: "/articles",
      label: "Revision guides",
    };
  }

  return {
    href: "/articles/ib-math-past-papers-by-topic",
    label: "IB Maths past papers by topic guide",
  };
}

function examStyleLinkFor(bank: Bank) {
  if (bank.slug === "ib-sl") return { href: "/banks/ib-sl/exam-style/probability-distributions", label: "IB Math AA SL probability-distribution practice" };
  if (bank.slug === "igcse") return { href: "/banks/igcse/exam-style", label: "IGCSE 0580 exam-style practice" };
  if (bank.slug === "igcse-additional") return { href: "/banks/igcse-additional/exam-style", label: "IGCSE 0606 differentiation practice" };
  return null;
}

export function BankSeoContent({ bank, topicLinks = [], topicHeading }: { bank: Bank; topicLinks?: Array<{ label: string; href: string; count?: number }>; topicHeading?: string }) {
  const guide = guideFor(bank);
  const examStyleLink = examStyleLinkFor(bank);
  const isScience = bank.slug === "ib-chemistry-hl" || bank.slug === "ib-chemistry-sl" || bank.slug === "ib-physics-hl" || bank.slug === "ib-physics-sl" || bank.slug === "ib-biology-hl" || bank.slug === "ib-biology-sl" || bank.slug === "ib-computer-science-hl" || bank.slug === "ib-computer-science-sl";
  // CBSE students say "previous year questions" and "chapter", not "past papers" and "topic".
  const isCbse = bank.slug.startsWith("cbse-");
  const unit = isCbse ? "chapter" : "topic";
  const coverage = isCbse
    ? `Practise ${bank.questionCount.toLocaleString()} real CBSE board questions: previous year questions (PYQ) from ${bank.paperCount} question papers (${bank.years}), each with the marking scheme. These are real board questions, not AI-generated substitutes. Start with one chapter, then switch to a mixed set.`
    : `Practise ${bank.questionCount.toLocaleString()} authentic past-paper questions from ${bank.paperCount} archived papers (${bank.years}). These are past-paper questions, not AI-generated exam-style substitutes. Start with a topic, then switch to mixed or timed practice.`;
  const isIbMathAaHl = bank.slug === "ib-hl";

  return (
    <>
    <section className="bank-seo-content" aria-labelledby="bank-guide-heading">
      <div>
        <p className="eyebrow">{isIbMathAaHl ? "IB Mathematics AA HL · focused practice" : "Revision method"}</p>
        <h2 id="bank-guide-heading">{isIbMathAaHl ? "Build a printable IB Maths AA HL practice set" : `How to use the ${bank.shortName} question bank`}</h2>
        <p>{isIbMathAaHl ? "PastPaperPrep lets you practise authentic AA HL past-paper questions and turn selected questions into a printable practice set. Choose a topic, select questions, then export a worksheet with available answers." : coverage}</p>
        {isIbMathAaHl ? <p>{coverage}</p> : null}
      </div>
      {isIbMathAaHl ? (
        <ol>
          <li><strong>Choose a topic.</strong> Filter the IB Maths AA HL bank by the topic you want to practise.</li>
          <li><strong>Select questions, then build a worksheet.</strong> Choose questions from the results and use the worksheet controls to assemble your set.</li>
          <li><strong>Export your practice set.</strong> PDF export requires eligible access to this bank and follows your plan’s download allowance. Guests can view up to 20 matching free questions; a free account unlocks the rest of the free selection. Recent paid questions and worksheet/PDF tools require eligible bank access.</li>
        </ol>
      ) : (
        <ol>
          <li><strong>Choose a {unit}.</strong> {isCbse ? "Work through every board question on one chapter, the way you'd revise it for the exam." : "Focus your practice on a real past-paper topic rather than a generated exam-style substitute."}</li>
          <li><strong>Work through the available questions and answers.</strong> Use the matching {isCbse ? "marking scheme" : "mark scheme"} to check your reasoning and identify a precise gap.</li>
          <li><strong>Export when eligible.</strong> {hasFreeTier(bank.slug)
            ? "Guests can view up to 20 matching free questions; a free account can access the remaining free selection. PDF export is subject to eligible bank access and the account’s download allowance."
            : "Questions, mark schemes and PDF export are part of this bank’s plan. PDF export follows the account’s download allowance."}</li>
        </ol>
      )}
      {topicLinks.length ? (
        <nav className="bank-seo-links bank-topic-index" aria-label={`${bank.shortName} ${unit}s`}>
          {topicHeading ? <h2>{topicHeading}</h2> : null}
          {topicLinks.map((topic) => <span key={topic.href}><Link href={topic.href}>{topic.label} questions</Link>{topic.count ? <small>{topic.count.toLocaleString("en-US")}</small> : null}</span>)}
        </nav>
      ) : null}
      <div className="bank-seo-links">
        <Link href={guide.href}>{guide.label}</Link>
        {examStyleLink ? <Link href={examStyleLink.href}>{examStyleLink.label}</Link> : null}
        {!isScience && !isCbse ? (
          <Link href="/articles/how-to-use-maths-past-papers-effectively">How to use past papers effectively</Link>
        ) : null}
        {articlesForBank(bank.slug).filter((article) => article.href !== guide.href && article.href !== "/articles/how-to-use-maths-past-papers-effectively").map((article) => <Link key={article.href} href={article.href}>{article.title}</Link>)}
      </div>
    </section>
    <BankWorkedExample bankSlug={bank.slug} />
    </>
  );
}
