import { Fragment, type ReactNode } from "react";
import Link from "next/link";
import { PAGE_NAVIGATION } from "@/components/PageTransition";
import { ArrowRight, BookOpenText, ChartBar, Clock, FileText, LockKey, Target } from "@phosphor-icons/react/dist/ssr";
import type { CatalogBank, Qualification } from "@/lib/catalog";
import { getCatalogBanksForDisplay } from "@/lib/catalog";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { CourseIcon, courseToneForBank } from "@/components/CourseIcon";
import { JsonLd } from "@/components/JsonLd";
import { assessmentGuideFor } from "@/lib/assessment-guides";
import type { AssessmentPaper } from "@/lib/assessment-guides";
import { topicLandingCopy } from "@/lib/search-landing-topic-content";
import { Testimonial } from "@/components/Testimonial";
import { topicTestimonial } from "@/lib/testimonials";
import { BankWorkedExample } from "@/components/BankWorkedExample";
import { notesHrefForBank } from "@/lib/course-notes/visibility";
import { topicNotesHrefForBank } from "@/lib/course-notes/group-lessons";
import { getGradeThresholds } from "@/lib/grade-thresholds";
import { subjectSlugForBank } from "@/lib/past-paper-catalog";
import { qualificationInfo, qualifiedBankTitle } from "@/lib/qualifications";
import { aLevelSuccessors, igcsePredecessors, IGCSE_TO_A_LEVEL_ARTICLE, takenAlongside } from "@/lib/next-step-banks";
import { articlesForBank, articlesForExam } from "@/lib/article-links";
import { IB_COURSEWORK_GUIDES } from "@/lib/article-clusters/ib-coursework-2026-12";

const COURSEWORK_LABELS: Record<string, string> = {
  "ib-extended-essay-guide-2027": "Extended Essay",
  "ib-math-ia-topics-and-criteria": "Math IA",
  "tok-essay-and-exhibition-2027": "TOK essay and exhibition",
  "ib-science-ia-biology-chemistry-physics": "science IA",
};
import { bankLastUpdated, lastUpdated } from "@/lib/updates";
import { paperFacts, topicFacts } from "@/lib/quick-facts";
import { hasPublishedExplanations } from "@/lib/explanations";
import { QuickFacts } from "@/components/QuickFacts";
import { bandWords, paperHeading, type FrequencyBand, type PaperBand } from "@/lib/topic-frequency";

export type TopicPageFrequency = { rows: PaperBand[]; window: string; fact: string | null };
const BAND_CELL: Record<FrequencyBand, string> = { every: "Every paper", almost: "Almost every", most: "Most", some: "Some", rarely: "Rarely" };
export type SyllabusFrequency = { papers: Pick<PaperBand, "paper" | "route">[]; rows: { topic: string; bands: (FrequencyBand | null)[] }[]; window: string };
import { subjectSearchName } from "@/lib/past-paper-seo";
import { syllabusSubjectJsonLd } from "@/lib/seo";
import {
  courseOverview,
  officialQualificationSource,
  paperPath,
  topicFilterHref,
  topicPath,
  type DetailStats,
  type LandingManifest,
} from "@/lib/search-landing";

const SITE_URL = "https://pastpaperprep.com";

function assessmentGroups(papers: AssessmentPaper[]) {
  const routes = new Map<string, AssessmentPaper[]>();
  for (const paper of papers) {
    const key = paper.route ?? "All candidates";
    routes.set(key, [...(routes.get(key) ?? []), paper]);
  }

  const order = ["Core", "Extended", "Both routes", "All candidates"];
  // Maths has no practical paper; only send students "below" when a practical option exists.
  const practical = routes.has("Both routes") ? ", then choose one practical-skills paper below" : "";
  return [...routes.entries()]
    .sort(([a], [b]) => order.indexOf(a) - order.indexOf(b))
    .map(([route, routePapers]) => ({
      route,
      title: route === "Core" ? "Core route" : route === "Extended" ? "Extended route" : route === "Both routes" ? "Practical option · choose one" : "All candidates",
      note: route === "Core"
        ? `Core students take these two papers${practical}.`
        : route === "Extended"
          ? `Extended students take these two papers${practical}.`
          : route === "Both routes"
            ? "Core and Extended students take either Paper 5 or Paper 6, not both."
            : undefined,
      papers: routePapers,
    }));
}

export function QualificationHub({ qualification, title, intro, notesHref, chemistryNotesHref, physicsNotesHref, biologyNotesHref, economicsNotesHref, computerScienceNotesHref, businessManagementNotesHref, psychologyNotesHref, essNotesHref, historyNotesHref, mathsAiNotesHref, igcseChemistryNotesHref, igcseBiologyNotesHref, igcseAdditionalMathsNotesHref, igcseCoordinatedSciencesNotesHref, igcseComputerScienceNotesHref, igcseEconomicsNotesHref }: { qualification: Qualification; title: string; intro: string; notesHref?: string; igcseChemistryNotesHref?: string; igcseBiologyNotesHref?: string; igcseAdditionalMathsNotesHref?: string; igcseCoordinatedSciencesNotesHref?: string; igcseComputerScienceNotesHref?: string; igcseEconomicsNotesHref?: string; chemistryNotesHref?: string; physicsNotesHref?: string; biologyNotesHref?: string; economicsNotesHref?: string; computerScienceNotesHref?: string; businessManagementNotesHref?: string; psychologyNotesHref?: string; essNotesHref?: string; historyNotesHref?: string; mathsAiNotesHref?: string }) {
  const banks = getCatalogBanksForDisplay().filter((bank) => bank.qualification === qualification);
  const path = qualificationInfo(qualification).hubPath;
  const updated = lastUpdated(banks.flatMap((bank) => [`/banks/${bank.slug}`, `/past-papers/${subjectSlugForBank(bank.slug)}`]));
  const boardGuides = articlesForExam(qualification === "IB Diploma" ? "IB Diploma" : qualification);
  const igcseRoutes = qualification === "Cambridge A Level" ? banks.flatMap((to) => {
    // Co-ordinated Sciences and Additional Maths are side routes; name them only where they are the sole route (0606 → 9231).
    const all = igcsePredecessors(to.slug);
    const main = all.filter((bank) => bank.slug !== "igcse-coordinated-sciences-0654" && bank.slug !== "igcse-additional");
    const from = (main.length ? main : all).map((bank) => bank.shortName);
    return from.length ? [{ to, from: from.join(" or ") }] : [];
  }) : [];
  return (
    <div className="search-hub shell public-editorial">
      <JsonLd data={{ "@context": "https://schema.org", "@type": "CollectionPage", name: title, url: `${SITE_URL}${path}`, ...(updated ? { dateModified: updated } : {}), mainEntity: { "@type": "ItemList", itemListElement: banks.map((bank, index) => ({ "@type": "ListItem", position: index + 1, name: bank.title, url: `${SITE_URL}/syllabus/${bank.slug}` })) } }} />
      <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: title }]} />
      <header className="landing-hero landing-hero-hub">
        <div><p className="eyebrow">Qualification hub</p><h1>{title}</h1></div>
        <div className="landing-hero-aside"><p>{intro}</p><strong>{banks.length}</strong><span>question banks</span></div>
      </header>
      <div className="search-bank-grid">
        {banks.map((bank) => <BankLandingCard key={bank.slug} bank={bank} />)}
      </div>
      {boardGuides.length > 0 && <nav className="bank-seo-links" aria-labelledby="board-guides-heading"><h2 id="board-guides-heading">{qualificationInfo(qualification).shortLabel} revision guides</h2>{boardGuides.map((guide) => <Link transitionTypes={PAGE_NAVIGATION} key={guide.href} href={guide.href}>{guide.title}</Link>)}</nav>}
      {qualification === "IB Diploma" ? (
        <section className="landing-method" aria-labelledby="ib-resources-heading">
          <div><Target aria-hidden="true" /><h2 id="ib-resources-heading">More IB study resources</h2></div>
          {notesHref ? <p><Link transitionTypes={PAGE_NAVIGATION} href={notesHref}>Notes: IB Maths AA course notes</Link> with worked examples and checks for every topic.</p> : null}
          {mathsAiNotesHref ? <p><Link transitionTypes={PAGE_NAVIGATION} href={mathsAiNotesHref}>Notes: IB Maths AI course notes</Link> with worked examples and checks for every topic.</p> : null}
          {chemistryNotesHref ? <p><Link transitionTypes={PAGE_NAVIGATION} href={chemistryNotesHref}>Notes: IB Chemistry course notes</Link> with worked examples and checks for every topic.</p> : null}
          {physicsNotesHref ? <p><Link transitionTypes={PAGE_NAVIGATION} href={physicsNotesHref}>Notes: IB Physics course notes</Link> with worked examples and checks for every topic.</p> : null}
          {biologyNotesHref ? <p><Link transitionTypes={PAGE_NAVIGATION} href={biologyNotesHref}>Notes: IB Biology course notes</Link> with worked examples and checks for every topic.</p> : null}
          {economicsNotesHref ? <p><Link transitionTypes={PAGE_NAVIGATION} href={economicsNotesHref}>Notes: IB Economics course notes</Link> with diagrams, worked answers and checks for every topic.</p> : null}
          {computerScienceNotesHref ? <p><Link transitionTypes={PAGE_NAVIGATION} href={computerScienceNotesHref}>Notes: IB Computer Science course notes</Link> with code in Python and Java, traced examples and checks for every topic.</p> : null}
          {businessManagementNotesHref ? <p><Link transitionTypes={PAGE_NAVIGATION} href={businessManagementNotesHref}>Notes: IB Business Management course notes</Link> with worked calculations, exam-style answers and checks for every topic.</p> : null}
          {psychologyNotesHref ? <p><Link transitionTypes={PAGE_NAVIGATION} href={psychologyNotesHref}>Notes: IB Psychology course notes</Link> with studies, research methods and model answers for every paper.</p> : null}
          {essNotesHref ? <p><Link transitionTypes={PAGE_NAVIGATION} href={essNotesHref}>Notes: IB ESS course notes</Link> with systems diagrams, worked calculations, real case studies and evaluation practice, SL and HL.</p> : null}
          {historyNotesHref ? <p><Link transitionTypes={PAGE_NAVIGATION} href={historyNotesHref}>Notes: IB History course notes</Link> with timelines, source skills and essay plans, grouped by paper so you see only your options.</p> : null}
          <p>Coursework and points: the <Link transitionTypes={PAGE_NAVIGATION} href="/grade-calculator">IB points calculator</Link>, and guides to the {IB_COURSEWORK_GUIDES.map((guide, index) => <Fragment key={guide.slug}>{index ? (index === IB_COURSEWORK_GUIDES.length - 1 ? " and " : ", ") : ""}<Link transitionTypes={PAGE_NAVIGATION} href={`/articles/${guide.slug}`}>{COURSEWORK_LABELS[guide.slug] ?? guide.title}</Link></Fragment>)}.</p>
          <p>Comparing revision platforms? Read <Link transitionTypes={PAGE_NAVIGATION} href="/articles/revisiondojo-vs-save-my-exams">RevisionDojo vs Save My Exams</Link> or our <Link transitionTypes={PAGE_NAVIGATION} href="/articles/best-revision-village-alternatives">Revision Village alternatives</Link> guide alongside the official course resources.</p>
        </section>
      ) : qualification === "CBSE" ? (
        <section className="landing-method" aria-labelledby="cbse-resources-heading">
          <div><Target aria-hidden="true" /><h2 id="cbse-resources-heading">Practise chapter by chapter</h2></div>
          <p>Each bank sorts real CBSE board questions by chapter, with the marking scheme for every question. Class 10 Maths has a tab for Standard and for Basic.</p>
        </section>
      ) : qualification === "Cambridge A Level" ? (
        <section className="landing-method" aria-labelledby="a-level-resources-heading">
          <div><Target aria-hidden="true" /><h2 id="a-level-resources-heading">Practise the papers you will sit</h2></div>
          <p>Each bank is split by paper, the way Cambridge sets them, so Pure 1 practice shows only Pure 1 questions. Questions from 2020 and 2021 are free to practise, and every <Link transitionTypes={PAGE_NAVIGATION} href="/past-papers/a-level">full A Level past paper and mark scheme</Link> is free to read.</p>
          <p>Coming from IGCSE? {igcseRoutes.map((route, index) => <span key={route.to.slug}>{index > 0 ? ", " : null}{route.from} leads to <Link transitionTypes={PAGE_NAVIGATION} href={`/syllabus/${route.to.slug}`}>{qualifiedBankTitle(route.to)}</Link></span>)}. Read <Link transitionTypes={PAGE_NAVIGATION} href={IGCSE_TO_A_LEVEL_ARTICLE}>what changes from IGCSE to A Level</Link>, <Link transitionTypes={PAGE_NAVIGATION} href="/articles/a-level-maths-9709-paper-routes">which 9709 Maths papers to sit</Link> and <Link transitionTypes={PAGE_NAVIGATION} href="/articles/a-level-physics-9702-paper-2-vs-paper-4">9702 Physics Paper 2 vs Paper 4</Link>.</p>
        </section>
      ) : (
        <section className="landing-method" aria-labelledby="igcse-resources-heading">
          <div><Target aria-hidden="true" /><h2 id="igcse-resources-heading">Choose a free past-paper archive</h2></div>
          {notesHref ? <p><Link transitionTypes={PAGE_NAVIGATION} href={notesHref}>Notes: IGCSE Maths 0580 course notes</Link> with worked examples and checks for every topic.</p> : null}
          {igcseAdditionalMathsNotesHref ? <p><Link transitionTypes={PAGE_NAVIGATION} href={igcseAdditionalMathsNotesHref}>Notes: IGCSE Additional Maths 0606 course notes</Link> with worked examples and checks for every topic.</p> : null}
          {physicsNotesHref ? <p><Link transitionTypes={PAGE_NAVIGATION} href={physicsNotesHref}>Notes: IGCSE Physics 0625 course notes</Link> with worked examples and checks for every topic.</p> : null}
          {igcseChemistryNotesHref ? <p><Link transitionTypes={PAGE_NAVIGATION} href={igcseChemistryNotesHref}>Notes: IGCSE Chemistry 0620 course notes</Link> with worked examples, equations and checks for every topic.</p> : null}
          {igcseBiologyNotesHref ? <p><Link transitionTypes={PAGE_NAVIGATION} href={igcseBiologyNotesHref}>Notes: IGCSE Biology 0610 course notes</Link> with diagrams, worked examples and checks for every topic.</p> : null}
          {igcseCoordinatedSciencesNotesHref ? <p><Link transitionTypes={PAGE_NAVIGATION} href={igcseCoordinatedSciencesNotesHref}>Notes: IGCSE Co-ordinated Sciences 0654 course notes</Link> covering biology, chemistry and physics for the double award.</p> : null}
          {igcseComputerScienceNotesHref ? <p><Link transitionTypes={PAGE_NAVIGATION} href={igcseComputerScienceNotesHref}>Notes: IGCSE Computer Science 0478 course notes</Link> with pseudocode, trace tables, worked examples and checks for every topic.</p> : null}
          {igcseEconomicsNotesHref ? <p><Link transitionTypes={PAGE_NAVIGATION} href={igcseEconomicsNotesHref}>Notes: IGCSE Economics 0455 course notes</Link> with diagrams, worked calculations and exam-style answers for every topic.</p> : null}
          <p>Need complete papers rather than a topic set? Compare the <Link transitionTypes={PAGE_NAVIGATION} href="/articles/best-free-igcse-past-paper-websites">best free IGCSE past-paper websites</Link> by exam board, subject and access.</p>
        </section>
      )}
    </div>
  );
}

export function BankLandingCard({ bank }: { bank: CatalogBank }) {
  const tone = courseToneForBank(bank);
  return (
    <article className={`search-bank-card course-tone-${tone}`} data-subject-tone={tone}>
      <span className="search-bank-watermark" aria-hidden="true"><CourseIcon tone={tone} marker={false} /></span>
      <div className="search-bank-card-head"><CourseIcon tone={tone} /><p className="eyebrow">{bank.subject}</p></div>
      <h2><Link transitionTypes={PAGE_NAVIGATION} href={`/syllabus/${bank.slug}`}>{bank.title}</Link></h2>
      <p>{bank.questionCount.toLocaleString()} archive questions · {bank.paperCount} indexed papers</p>
      <Link transitionTypes={PAGE_NAVIGATION} className="text-button" href={`/syllabus/${bank.slug}`}>Open the course guide <ArrowRight weight="bold" /></Link>
    </article>
  );
}

function ArchiveStats({ bank, manifest }: { bank: CatalogBank; manifest: LandingManifest }) {
  return <aside className="landing-hero-aside archive-stats" aria-label="Archive coverage">
    <div><strong>{manifest.questionCount.toLocaleString()}</strong><span>questions</span></div>
    <div><strong>{manifest.paperCount.toLocaleString()}</strong><span>archive papers</span></div>
    <div><strong>{manifest.years}</strong><span>coverage</span></div>
    <Link transitionTypes={PAGE_NAVIGATION} className="button primary" href={`/banks/${bank.slug}?free=0`}>Open the question bank <ArrowRight weight="bold" /></Link>
    <small><LockKey weight="bold" /> Public metadata; paid questions stay locked.</small>
  </aside>;
}

export function SyllabusLanding({ bank, manifest, fullPapersHref, aaNotes = [], frequency }: { bank: CatalogBank; manifest: LandingManifest; fullPapersHref?: string; aaNotes?: { name: string; topic: string; href: string; label: string }[]; frequency?: SyllabusFrequency | null }) {
  const notesHref = notesHrefForBank(bank.slug);
  const subjectSlug = subjectSlugForBank(bank.slug);
  const canonicalPath = `/syllabus/${bank.slug}`;
  const updated = bankLastUpdated(bank.slug); // machine-readable only (dateModified); no visible stamp
  const hubPath = qualificationInfo(bank.qualification).hubPath;
  const successors = aLevelSuccessors(bank.slug);
  // Further Maths 9231 is taken with Maths 9709, not instead of it.
  const alongside = successors.filter((next) => takenAlongside(next.slug, successors));
  const nextSteps = successors.filter((next) => !alongside.includes(next));
  const guides = articlesForBank(bank.slug);
  const guide = assessmentGuideFor(bank);
  const groupedPapers = assessmentGroups(guide.papers);
  const maxTopicCount = Math.max(1, ...manifest.syllabusTopics.map((topic) => topic.count));
  const tone = courseToneForBank(bank);
  const landingSlugs = new Set(manifest.topics.map((topic) => topic.slug));
  return (
    <div className={`search-landing shell public-editorial course-tone-${tone}`} data-subject-tone={tone}>
      <JsonLd data={{ "@context": "https://schema.org", "@graph": [
        { "@type": "CollectionPage", name: `${bank.title} syllabus and past-paper practice guide`, description: `A plain-English guide to ${bank.shortName}, its assessment structure, archive topic map, and focused past-paper practice.`, url: `${SITE_URL}${canonicalPath}`, ...(updated ? { dateModified: updated } : {}), isPartOf: { "@type": "CollectionPage", url: `${SITE_URL}${hubPath}` }, educationalLevel: bank.qualification, about: syllabusSubjectJsonLd(bank.title) },
        { "@type": "BreadcrumbList", itemListElement: [
          { "@type": "ListItem", position: 1, name: "PastPaperPrep", item: `${SITE_URL}/` },
          { "@type": "ListItem", position: 2, name: bank.qualification, item: `${SITE_URL}${hubPath}` },
          { "@type": "ListItem", position: 3, name: bank.shortName, item: `${SITE_URL}${canonicalPath}` },
        ] },
      ] }} />
      <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: bank.qualification, href: hubPath }, { label: bank.shortName }]} />
      <header className="landing-hero">
        <div className="landing-hero-copy"><p className="eyebrow">Syllabus and practice guide</p><h1>{bank.qualification === "CBSE" ? `CBSE ${bank.title} syllabus, chapters and previous year questions` : `${bank.qualification === "Cambridge IGCSE" ? `Cambridge IGCSE ${bank.title}` : bank.qualification === "Cambridge A Level" ? `Cambridge A Level ${bank.title}` : bank.title} syllabus, topics, and past-paper practice`}</h1><p className="lead">A clear map of what the course covers, how it is assessed, and where real archive practice fits.</p></div>
        <ArchiveStats bank={bank} manifest={manifest} />
      </header>

      <section className="landing-copy">
        <div className="landing-summary"><div><p className="eyebrow">The short version</p><h2>What this course is really asking you to do.</h2></div><p>{courseOverview(bank)}</p></div>

        <section className="assessment-section" aria-labelledby="assessment-heading">
          <header><div><p className="eyebrow">Assessment at a glance</p><h2 id="assessment-heading">Papers, timing, and what they test</h2></div><span>{guide.version}</span></header>
          <p className="assessment-summary">{guide.summary}</p>
          <div className="assessment-groups">
            {groupedPapers.map((group, groupIndex) => {
              const headingId = `assessment-group-${groupIndex}`;
              return <section className="assessment-group" aria-labelledby={headingId} key={group.route}>
                <header><div><h3 id={headingId}>{group.title}</h3>{group.note && <p>{group.note}</p>}</div><span>{group.papers.length} {group.papers.length === 1 ? "component" : "components"}</span></header>
                <div className="assessment-grid">
                  {group.papers.map((paper) => <article className="assessment-card" key={`${paper.name}-${paper.route ?? "all"}`}>
                    <div className="assessment-card-title"><FileText aria-hidden="true" /><div><strong>{paper.name}</strong></div></div>
                    <p>{paper.format}</p>
                    <dl>
                      {paper.duration && <div><dt><Clock aria-hidden="true" /> Time</dt><dd>{paper.duration}</dd></div>}
                      {paper.marks && <div><dt>Marks</dt><dd>{paper.marks}</dd></div>}
                      {paper.weighting && <div><dt>Weight</dt><dd>{paper.weighting}</dd></div>}
                    </dl>
                  </article>)}
                </div>
              </section>;
            })}
          </div>
          {guide.caveat && <p className="landing-caveat">{guide.caveat}</p>}
        </section>

        {frequency ? <section className="topic-visual" aria-labelledby="topic-map-heading">
          <header><div><p className="eyebrow">Topic frequency</p><h2 id="topic-map-heading">How often each topic comes up</h2></div><p>{frequency.window} Past patterns, not a prediction.</p></header>
          <div className="topic-often-table"><table>
            <thead><tr><th scope="col">Topic</th>{frequency.papers.map((paper) => <th key={paper.paper} scope="col">{paperHeading(paper)}</th>)}</tr></thead>
            <tbody>{frequency.rows.map((row) => {
              const topic = manifest.syllabusTopics.find((item) => item.label === row.topic);
              const href = topic && landingSlugs.has(topic.slug) ? topicPath(bank.slug, topic) : topicFilterHref(bank.slug, row.topic);
              return <tr key={row.topic}><th scope="row"><Link transitionTypes={PAGE_NAVIGATION} href={href}>{row.topic}</Link></th>{row.bands.map((band, index) => <td key={frequency.papers[index].paper} data-band={band ?? undefined}>{band ? BAND_CELL[band] : "–"}</td>)}</tr>;
            })}</tbody>
          </table></div>
        </section> : <section className="topic-visual" aria-labelledby="topic-map-heading">
          <header><div><p className="eyebrow">Historical topic frequency</p><h2 id="topic-map-heading">How often topics appear in the archive</h2></div><p>Bar length compares topic-tag counts across the covered years. The longest bar is the most frequently tagged topic in this archive.</p></header>
          <div className="topic-bars">
            {manifest.syllabusTopics.map((topic) => <Link transitionTypes={PAGE_NAVIGATION} key={topic.slug} href={landingSlugs.has(topic.slug) ? topicPath(bank.slug, topic) : topicFilterHref(bank.slug, topic.label)} className="topic-bar-row">
              <span className="topic-bar-label">{topic.label}</span>
              <span className="topic-bar-track" aria-hidden="true"><i style={{ width: `${Math.max(3, (topic.count / maxTopicCount) * 100)}%` }} /></span>
              <strong>{topic.count.toLocaleString()}</strong>
            </Link>)}
          </div>
          <p className="landing-caveat">This is observed historical frequency: the strongest archive-backed estimate of relative topic prevalence, not an official syllabus weighting or a guarantee of what appears next. A question can carry more than one topic label, so counts can overlap.</p>
        </section>}

        {manifest.papers.length > 0 && <section className="paper-practice" aria-labelledby="paper-practice-heading">
          <header><div><p className="eyebrow">Paper practice</p><h2 id="paper-practice-heading">Move from a topic to exam conditions</h2></div><p>Each page explains the archive slice, then opens the same bank explorer with the exact paper filter applied.</p></header>
          <div className="paper-link-grid">{manifest.papers.map((paper) => <Link transitionTypes={PAGE_NAVIGATION} key={paper.slug} href={paperPath(bank.slug, paper)}><FileText aria-hidden="true" /><span><strong>{paper.label}</strong><small>{paper.count.toLocaleString()} archived questions</small></span><ArrowRight weight="bold" /></Link>)}</div>
        </section>}

        {/* Banks without paper pages (CBSE) have no full papers on the site either: end on a timed mixed set. */}
        <section className="landing-method"><div><Target aria-hidden="true" /><h2>Use the map without overthinking it</h2></div><ol><li>Repair one narrow topic.</li><li>Remove the label and mix methods.</li><li>{manifest.papers.length > 0 ? "Finish with the correct paper under timed conditions." : "Finish with a timed mixed set across the whole syllabus."}</li></ol></section>
        {aaNotes.length > 0 && <section className="paper-practice" aria-labelledby="syllabus-notes-heading">
          <header><div><p className="eyebrow">Revision notes</p><h2 id="syllabus-notes-heading">Learn each subtopic first</h2></div></header>
          <div className="paper-link-grid">{aaNotes.map((note) => <Link transitionTypes={PAGE_NAVIGATION} key={note.href + note.name} href={note.href}><BookOpenText aria-hidden="true" /><span><strong>{note.name}</strong><small>{note.label}</small></span><ArrowRight weight="bold" /></Link>)}</div>
        </section>}
        <nav className="bank-seo-links" aria-label={`${bank.shortName} revision resources`}>
          {fullPapersHref ? <Link transitionTypes={PAGE_NAVIGATION} href={fullPapersHref}>Free full papers and mark schemes</Link> : null}
          {notesHref ? <Link transitionTypes={PAGE_NAVIGATION} href={notesHref}>Revision notes</Link> : null}
          {getGradeThresholds(subjectSlug) ? <Link transitionTypes={PAGE_NAVIGATION} href={`/grade-thresholds/${subjectSlug}`}>Grade thresholds</Link> : null}
          {bank.qualification === "IB Diploma"
            ? <Link transitionTypes={PAGE_NAVIGATION} href="/articles/revisiondojo-vs-save-my-exams">RevisionDojo vs Save My Exams</Link>
            : bank.qualification === "Cambridge A Level" ? <Link transitionTypes={PAGE_NAVIGATION} href={IGCSE_TO_A_LEVEL_ARTICLE}>Moving up from IGCSE</Link>
            : <Link transitionTypes={PAGE_NAVIGATION} href="/articles/best-free-igcse-past-paper-websites">Compare free IGCSE archives</Link>}
        </nav>
        {guides.length > 0 && <nav className="bank-seo-links" aria-label={`${bank.shortName} guides`}>{guides.map((guide) => <Link transitionTypes={PAGE_NAVIGATION} key={guide.href} href={guide.href}>{guide.title}</Link>)}</nav>}
        {nextSteps.length > 0 && <p className="access-footnote">Next step after {bank.shortName}: {nextSteps.map((next, index) => <span key={next.slug}>{index > 0 ? (index === nextSteps.length - 1 ? " or " : ", ") : null}<Link transitionTypes={PAGE_NAVIGATION} href={`/syllabus/${next.slug}`}>{qualifiedBankTitle(next)}</Link></span>)}{alongside.map((extra) => <span key={extra.slug}>, with <Link transitionTypes={PAGE_NAVIGATION} href={`/syllabus/${extra.slug}`}>{qualifiedBankTitle(extra)}</Link> taken alongside it</span>)}. See <Link transitionTypes={PAGE_NAVIGATION} href={IGCSE_TO_A_LEVEL_ARTICLE}>what changes at A Level</Link>.</p>}
        <p className="official-source"><a href={officialQualificationSource(bank)} target="_blank" rel="noreferrer">Read the official {bank.qualification} course source <ArrowRight weight="bold" /></a></p>
      </section>
    </div>
  );
}

export function SearchDetail({ bank, eyebrow, title, kind, label, canonicalPath, stats, related, frequency, children }: { bank: CatalogBank; eyebrow: string; title: string; kind: "topic" | "paper"; label: string; canonicalPath: string; stats: DetailStats; related: Array<{ label: string; href: string; count: number }>; frequency?: TopicPageFrequency | null; children: ReactNode }) {
  const noteHref = kind === "topic" ? topicNotesHrefForBank(bank.slug, slugifyLabel(label)) : undefined;
  const tone = courseToneForBank(bank);
  const locked = stats.total - stats.free;
  const bankName = subjectSearchName(bank);
  const explanations = hasPublishedExplanations(bank.slug);
  const facts = kind === "topic"
    ? topicFacts({ bankName, topic: label, total: stats.total, free: stats.free, bankTotal: bank.questionCount, years: bank.years, papers: stats.breakdown, explanations, recent: frequency?.fact })
    : paperFacts({ bankName, paper: label, total: stats.total, free: stats.free, years: bank.years, topics: stats.breakdown, explanations });
  const topicQuote = topicTestimonial(bank.slug);
  return (
    <div className={`search-landing search-detail shell public-editorial course-tone-${tone}`} data-subject-tone={tone}>
      <JsonLd data={{ "@context": "https://schema.org", "@type": "CollectionPage", name: title, url: `${SITE_URL}${canonicalPath}`, isPartOf: { "@id": `${SITE_URL}/banks/${bank.slug}#page` } }} />
      <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: bank.shortName, href: `/banks/${bank.slug}` }, { label }]} />
      <header className="search-detail-header">
        <div><p className="eyebrow">{eyebrow}</p><h1>{title}</h1><p className="lead">{kind === "topic" ? topicLandingCopy(slugifyLabel(label), label) : `Every archived ${bank.shortName} ${label} question in one place. Practise them by topic, then sit a full paper under timed conditions.`}</p></div>
        <aside className="detail-signal"><ChartBar aria-hidden="true" /><strong>{stats.total.toLocaleString()}</strong><span>{bank.qualification === "CBSE" ? "previous year questions" : "past-paper questions"} · {bank.years}</span><small>{stats.free.toLocaleString()} free to practise now{locked > 0 ? ` · ${locked.toLocaleString()} more with a plan` : ""}</small></aside>
      </header>
      {stats.breakdown.length ? <p className="detail-breakdown"><strong>{kind === "topic" ? "Appears in" : "Most-tested topics"}</strong>{stats.breakdown.map((item) => <span key={item.label}>{item.label} <small>{item.count.toLocaleString()}</small></span>)}</p> : null}
      {children}
      {frequency ? <section className="topic-often" aria-labelledby="topic-often-heading">
        <h2 id="topic-often-heading">How often {label} comes up</h2>
        <ul>{frequency.rows.map((row) => <li key={row.paper}><strong>{paperHeading(row)}</strong>: {bandWords(row.band)}{row.band !== "rarely" && row.marks ? `, usually about ${row.marks} ${row.marks === 1 ? "mark" : "marks"}` : ""}</li>)}</ul>
        <p>{frequency.window}</p>
      </section> : null}
      <QuickFacts id="detail-facts-heading" title={`${label}: quick facts`} facts={facts} />
      {kind === "topic" ? <BankWorkedExample bankSlug={bank.slug} topic={label} /> : null}
      {noteHref ? <p className="access-footnote">Revise first: <Link transitionTypes={PAGE_NAVIGATION} href={noteHref}>{label} revision notes</Link>.</p> : null}
      {kind === "topic" && topicQuote && <Testimonial testimonial={topicQuote} variant="inline" signedOutOnly />}
      {bank.slug === "igcse-chemistry-0620" && kind === "topic" && label === "Stoichiometry" && <p className="access-footnote">Need more revision context? Read our <Link transitionTypes={PAGE_NAVIGATION} href="/articles/best-igcse-chemistry-0620-question-banks">IGCSE Chemistry 0620 question-bank guide</Link>.</p>}
      {related.length ? <nav className="detail-related" aria-label={`More ${bank.shortName} practice`}><h2>More {bank.shortName} {kind === "topic" ? "topics" : "papers"}</h2><div className="paper-link-grid">{related.map((item) => <Link transitionTypes={PAGE_NAVIGATION} key={item.href} href={item.href}>{kind === "topic" ? <Target aria-hidden="true" /> : <FileText aria-hidden="true" />}<span><strong>{item.label}</strong><small>{item.count.toLocaleString()} questions</small></span><ArrowRight weight="bold" /></Link>)}</div><Link transitionTypes={PAGE_NAVIGATION} className="text-button" href={`/syllabus/${bank.slug}`}>Read the {bank.shortName} syllabus guide <ArrowRight weight="bold" /></Link></nav> : null}
    </div>
  );
}

const slugifyLabel = (label: string) => label.toLocaleLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
