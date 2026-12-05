import type { Metadata } from "next";
import Link from "next/link";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { JsonLd } from "@/components/JsonLd";
import { EmbedSnippet } from "@/components/grade-calculator/EmbedSnippet";
import { GradeCalculator, type CalculatorSubjectLink } from "@/components/grade-calculator/GradeCalculator";
import { getCatalogBank } from "@/lib/catalog";
import { BONUS_MATRIX, CORE_GRADES } from "@/lib/grade-calculator/ib";
import { IB_POINTS_EMBED_SNIPPET } from "@/lib/grade-calculator/embed-html";
import { GRADE_THRESHOLDS } from "@/lib/grade-thresholds";
import { bankForSubjectSlug } from "@/lib/past-paper-catalog";
import { subjectSearchName } from "@/lib/past-paper-seo";
import { resolveSubject } from "@/lib/past-paper-pages";
import { socialPreview } from "@/lib/seo";
import { IB_COURSEWORK_GUIDES } from "@/lib/article-clusters/ib-coursework-2026-12";

const SITE_URL = "https://pastpaperprep.com";
const PATH = "/grade-calculator";
const UPDATED = "2026-12-04";
const IB_PASSING_CRITERIA = "https://www.ibo.org/about-the-ib/what-it-means-to-be-an-ib-student/recognizing-student-achievement/about-assessment/dp-passing-criteria/";

export const metadata: Metadata = {
  title: { absolute: "IB Grade Calculator & IGCSE Grade Calculator (Free)" },
  description: "Free IB points calculator (subjects, EE and TOK bonus, pass rules) and an IGCSE grade calculator that turns raw marks into a grade with Cambridge thresholds.",
  alternates: { canonical: PATH },
  openGraph: { url: PATH, type: "website", ...socialPreview() },
};

const FAQS = [
  {
    question: "How are IB Diploma points calculated?",
    answer: "Each of your six subjects is graded 1 to 7, for up to 42 points. The Extended Essay and Theory of Knowledge grades (A to E) combine into up to 3 bonus points, so the maximum is 45. You need at least 24 points and must also meet the other award rules.",
  },
  {
    question: "Can I pass the IB Diploma with 24 points?",
    answer: "Yes, if you also meet every other rule: no grade 1, no more than two 2s, no more than three grades of 3 or below, at least 12 HL points and 9 SL points (5 with two SL subjects), no E in the EE or TOK, and CAS complete.",
  },
  {
    question: "How many bonus points do the EE and TOK give?",
    answer: "Between 0 and 3. Two A grades, or an A with a B, give 3. A B with a C gives 2, two Cs give 1, and two Ds, or a C with a D, give 0. An E in either one is a failing condition, whatever your total.",
  },
  {
    question: "How does the IGCSE calculator work out my grade?",
    answer: "Pick your subject, exam series and the papers you sat, then enter your mark on each paper. Where Cambridge weights the papers (the sciences and Economics), the calculator weights them the same way, adds them up and compares the total with that series' published thresholds.",
  },
  {
    question: "Why do IGCSE grade thresholds change every series?",
    answer: "Cambridge sets thresholds after marking, paper by paper, so that a grade means the same standard even when a paper turns out harder or easier. Use the table for the series whose papers you practised, or the latest one for a rough guide.",
  },
  {
    question: "Can I add this calculator to my school website?",
    answer: "Yes. Copy the embed code on this page. It is free, has no ads or tracking, and includes a link back here.",
  },
] as const;

export default async function GradeCalculatorPage() {
  const subjects: CalculatorSubjectLink[] = await Promise.all(GRADE_THRESHOLDS.map(async ({ subjectSlug }) => {
    const bankSlug = bankForSubjectSlug(subjectSlug);
    const bank = bankSlug ? getCatalogBank(bankSlug) : undefined;
    const papers = await resolveSubject(subjectSlug);
    return { slug: subjectSlug, name: bank ? subjectSearchName(bank) : subjectSlug, practiceHref: papers ? `/past-papers/${subjectSlug}` : undefined };
  }));
  return (
    <div className="public-surface">
      <article className="article-page shell grade-calc-page">
        <JsonLd data={[
          { "@context": "https://schema.org", "@type": "WebApplication", name: "IB and IGCSE grade calculator", url: `${SITE_URL}${PATH}`, applicationCategory: "EducationalApplication", operatingSystem: "Any", isAccessibleForFree: true, offers: { "@type": "Offer", price: "0", priceCurrency: "USD" }, dateModified: UPDATED, publisher: { "@id": `${SITE_URL}/#organization` } },
          { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: FAQS.map(({ question, answer }) => ({ "@type": "Question", name: question, acceptedAnswer: { "@type": "Answer", text: answer } })) },
          { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [{ "@type": "ListItem", position: 1, name: "Home", item: SITE_URL }, { "@type": "ListItem", position: 2, name: "Grade calculator", item: `${SITE_URL}${PATH}` }] },
        ]} />
        <header className="article-header">
          <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Grade calculator" }]} />
          <p className="eyebrow">Free tool</p>
          <h1>IB and IGCSE grade calculator</h1>
          <p className="article-description">Add up your IB Diploma points with the EE and TOK bonus, or turn your IGCSE paper marks into a grade using Cambridge&apos;s official thresholds.</p>
        </header>

        <GradeCalculator subjects={subjects} />

        <div className="article-body">
          <section className="article-section" id="ib-points">
            <h2>How IB Diploma points add up</h2>
            <p>Six subjects, each graded 1 to 7, give up to 42 points. Your Extended Essay and Theory of Knowledge grades combine into up to 3 bonus points, for a maximum of 45. The table shows the bonus for each pair of grades.</p>
            <div className="threshold-table-wrap">
              <table className="threshold-table">
                <caption className="sr-only">Bonus points by Extended Essay and TOK grade</caption>
                <thead><tr><th scope="col">EE \ TOK</th>{CORE_GRADES.map((grade) => <th scope="col" key={grade}>{grade}</th>)}</tr></thead>
                <tbody>{CORE_GRADES.map((ee) => (
                  <tr key={ee}><th scope="row">{ee}</th>{CORE_GRADES.map((tok) => <td key={tok}>{BONUS_MATRIX[ee][tok] ?? "Fail"}</td>)}</tr>
                ))}</tbody>
              </table>
            </div>
            <h3>The rules besides 24 points</h3>
            <p>A total of 24 is necessary but not enough. The diploma is not awarded if any of these happen:</p>
            <ul>
              <li>fewer than three or more than four subjects at HL;</li>
              <li>a grade 1 in any subject;</li>
              <li>three or more grade 2s;</li>
              <li>four or more grades of 3 or below;</li>
              <li>fewer than 12 points across HL subjects (with four HL subjects, the best three count);</li>
              <li>fewer than 9 points across SL subjects, or fewer than 5 if you take two SL subjects;</li>
              <li>an E in the Extended Essay or TOK, or an N (no grade) anywhere;</li>
              <li>CAS not completed, or a finding of academic misconduct.</li>
            </ul>
            <p>These are the conditions on the IB&apos;s <a href={IB_PASSING_CRITERIA} rel="noreferrer">Diploma Programme passing criteria</a> page (updated 19 February 2026). The calculator checks every rule except N grades and misconduct, which it cannot know.</p>
          </section>

          <section className="article-section" id="igcse-grades">
            <h2>How IGCSE grades come from raw marks</h2>
            <p>Cambridge publishes a grade threshold table after every series. It lists the marks needed for each grade on each paper and for each option, meaning the combination of papers a candidate sat.</p>
            <p>In Biology, Chemistry, Physics, Co-ordinated Sciences and Economics, the papers are weighted before they are added. For example, in Biology, Paper 2 (40 marks) counts for 30%, Paper 4 (80 marks) for 50% and the practical paper (40 marks) for 20% of a total out of 200. Maths and Additional Maths papers are simply added up.</p>
            <p>The calculator reads the same tables our <Link href="/grade-thresholds/igcse-maths-0580">grade threshold pages</Link> show. We checked its weights against Cambridge&apos;s own figures: rebuilding each option&apos;s A and C thresholds from the paper thresholds gives the published number to within a mark.</p>
            <ul>
              {subjects.map((subject) => <li key={subject.slug}><Link href={`/grade-thresholds/${subject.slug}`}>{subject.name} grade thresholds</Link></li>)}
            </ul>
          </section>

          <section className="article-section" id="embed">
            <h2>Add the IB points calculator to your site</h2>
            <p>Teachers, coordinators and student blogs can paste this code into any page. It is free, with no ads, cookies or tracking.</p>
            <EmbedSnippet code={IB_POINTS_EMBED_SNIPPET} />
          </section>

          <section className="article-section" id="coursework">
            <h2>IB coursework guides</h2>
            <p>The Extended Essay and TOK decide your bonus points. These guides cover how each piece is marked and how to plan it.</p>
            <ul>{IB_COURSEWORK_GUIDES.map((article) => <li key={article.slug}><Link href={`/articles/${article.slug}`}>{article.title}</Link></li>)}</ul>
          </section>
        </div>

        <section className="article-faq" aria-labelledby="grade-calc-faq">
          <h2 id="grade-calc-faq">Questions</h2>
          {FAQS.map(({ question, answer }) => <section key={question}><h3>{question}</h3><p>{answer}</p></section>)}
        </section>
      </article>
    </div>
  );
}
