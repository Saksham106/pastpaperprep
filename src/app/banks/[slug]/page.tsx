import { fullPaperHrefs } from "@/lib/paper-question-links";
import type { Metadata } from "next";
import Link from "next/link";
import { IntentPrefetchLink } from "@/components/IntentPrefetchLink";
import { notFound } from "next/navigation";
import { BankQuestionExplorer } from "@/components/BankQuestionExplorer";
import { BankSeoContent } from "@/components/BankSeoContent";
import { Testimonial } from "@/components/Testimonial";
import { bankTestimonial } from "@/lib/testimonials";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { JsonLd } from "@/components/JsonLd";
import { loadBankExplorer } from "@/lib/bank-explorer";
import { getAvailableBanks, getBank, type BankSlug } from "@/lib/banks";
import { getCatalogBank, getCatalogBanksForDisplay } from "@/lib/catalog";
import { resolveSubject } from "@/lib/past-paper-pages";
import { subjectSlugForBank } from "@/lib/past-paper-catalog";
import { fitTitle, pageTitle, subjectSearchName } from "@/lib/past-paper-seo";
import { getLandingManifest, topicFilterHref, topicPath } from "@/lib/search-landing";
import { socialPreview, syllabusSubjectJsonLd } from "@/lib/seo";
import { hasPublishedExplanations } from "@/lib/explanations";
import { bankLastUpdated } from "@/lib/updates";
import { bankFacts } from "@/lib/quick-facts";
import { QuickFacts } from "@/components/QuickFacts";
import { notesCardForBank, notesLinksForBank } from "@/lib/course-notes/group-lessons";
import { freeQuestionYears, hasFreeTier } from "@/lib/access";
import { buildPaperLoginPath, buildPaperPath } from "@/lib/worksheet-build-links";
import { predictedSubjectForBank } from "@/lib/predicted-papers/catalog";

export const dynamicParams = false;
export function generateStaticParams() { return getAvailableBanks().map(({ slug }) => ({ slug })); }

/** Topic practice and the full-paper library target different searches: "topical" here, whole papers under /past-papers. */
function topicalCopy(slug: BankSlug, fallbackName: string) {
  const catalog = getCatalogBank(slug);
  const name = catalog ? subjectSearchName(catalog) : fallbackName;
  // CBSE students search "previous year questions" / "PYQ" "chapter wise" with the "marking scheme", never
  // "topical past papers" (Bing India and Google autocomplete, 2026-11-28).
  if (catalog?.qualification === "CBSE") return {
    name,
    heading: `${name}: previous year questions by chapter`,
    title: fitTitle(`${name} Previous Year Questions Chapter-wise`, `${name} PYQ Chapter-wise`),
    description: `${name} previous year questions (PYQ) chapter-wise: real ${catalog.years.replace("-", "–")} board questions with the marking scheme, by chapter, year and marks.`,
  };
  return {
    name,
    heading: `${name}: questions by topic`,
    // IB students search "question bank"; IGCSE and A Level students search "topical past papers".
    title: catalog?.qualification === "IB Diploma"
      ? fitTitle(`${name} Question Bank: Topical Past Papers`, `${name} Topical Past Papers`)
      : fitTitle(`${name} Topical Past Paper Questions`, `${name} Topical Past Papers`),
    description: hasPublishedExplanations(slug)
      ? `${name} topical past-paper questions by topic, year, paper and marks. Official answers plus selected worked explanations where published.`
      : `${name} topical past-paper questions: real exams sorted by topic, year, paper and marks, with official answers.`,
  };
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const bank = getBank((await params).slug);
  if (!bank) return {};
  const path = `/banks/${bank.slug}`;
  const { title, description } = topicalCopy(bank.slug, bank.shortName);
  const preview = socialPreview(getCatalogBank(bank.slug)?.qualification);
  return {
    title: pageTitle(title),
    description,
    alternates: { canonical: path },
    openGraph: {
      title: `${title} | PastPaperPrep`,
      description,
      url: path,
      type: "website",
      ...preview,
    },
    twitter: { card: "summary_large_image", title, description, images: [preview.images[0].url] },
  };
}

export default async function BankPage({ params }: { params: Promise<{ slug: string }> }) {
  const slug = (await params).slug as BankSlug;
  const bank = getBank(slug);
  if (!bank) notFound();
  const explorer = await loadBankExplorer(slug);
  if (!explorer) notFound();
  const topical = topicalCopy(slug, bank.shortName);
  const updated = bankLastUpdated(slug);
  const fullPapers = await resolveSubject(subjectSlugForBank(slug));
  const predicted = predictedSubjectForBank(slug);
  const catalogBank = getCatalogBanksForDisplay().find((entry) => entry.slug === slug);
  const bankQuote = bankTestimonial(slug);
  const manifest = catalogBank ? await getLandingManifest(slug) : undefined;
  // Every syllabus topic, linking to its landing page where one exists and to the filtered bank otherwise.
  const landingTopics = new Map((manifest?.topics ?? []).map((topic) => [topic.label, topic]));
  const indexTopics = manifest ? (manifest.syllabusTopics.length ? manifest.syllabusTopics : manifest.topics) : [];
  const topicLinks = indexTopics.map((topic) => {
    const landing = landingTopics.get(topic.label);
    return { label: topic.label, href: landing ? topicPath(slug, landing) : topicFilterHref(slug, topic.label), count: topic.count };
  });
  const facts = catalogBank && manifest ? bankFacts({
    bankName: subjectSearchName(catalogBank),
    total: catalogBank.questionCount,
    papers: catalogBank.paperCount,
    years: catalogBank.years,
    topics: manifest.syllabusTopics.length ? manifest.syllabusTopics : manifest.topics,
    freeYears: hasFreeTier(slug) ? freeQuestionYears(slug) : undefined,
    explanations: hasPublishedExplanations(slug),
  }) : [];

  return (
    <>
      <JsonLd data={{
        "@context": "https://schema.org",
        "@graph": [
          {
            "@type": "CollectionPage",
            "@id": `https://pastpaperprep.com/banks/${bank.slug}#page`,
            url: `https://pastpaperprep.com/banks/${bank.slug}`,
            name: topical.title,
            description: topical.description,
            ...(updated ? { dateModified: updated } : {}),
            isPartOf: { "@id": "https://pastpaperprep.com/#website" },
            educationalLevel: bank.qualification,
            about: syllabusSubjectJsonLd(bank.title),
          },
          {
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: "PastPaperPrep", item: "https://pastpaperprep.com/" },
              { "@type": "ListItem", position: 2, name: bank.shortName, item: `https://pastpaperprep.com/banks/${bank.slug}` },
            ],
          },
        ],
      }} />
      <section className={`bank-hero ${bank.accent}`}>
        <div className="shell">
          <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: bank.shortName }]} />
          <p className="eyebrow">{bank.qualification}</p>
          <h1>{topical.heading}</h1>
          <div className="bank-hero-meta">
            <p className="bank-hero-stats"><span><strong>{bank.questionCount.toLocaleString()}</strong> questions</span><span><strong>{bank.paperCount}</strong> papers</span><span><strong>{bank.years}</strong></span></p>
            <div className="bank-hero-actions">
              {fullPapers ? <Link className="button secondary" href={`/past-papers/${subjectSlugForBank(slug)}`}>Full past papers</Link> : null}
              {predicted ? <Link className="button secondary" href={`/predicted-papers/${predicted.slug}`}>Predicted papers</Link> : null}
              {/* The <head> session hint shows one of these before paint; signed-out visitors skip the builder's sign-in redirect. */}
              <IntentPrefetchLink className="button secondary bank-hero-build" data-signed-in-only href={buildPaperPath(slug)}>Build a paper</IntentPrefetchLink>
              <IntentPrefetchLink className="button secondary bank-hero-build" data-signed-out-only href={buildPaperLoginPath(slug)}>Build a paper</IntentPrefetchLink>
            </div>
          </div>
          {bankQuote && <Testimonial testimonial={bankQuote} variant="inline" signedOutOnly />}
        </div>
      </section>
      <div className="shell">
        <BankQuestionExplorer slug={slug} explorer={explorer} fullPaperHrefs={fullPapers ? fullPaperHrefs(fullPapers.papers) : undefined} notesLinks={notesLinksForBank(slug)} notesCard={notesCardForBank(slug)} />
        <BankSeoContent bank={bank} topicLinks={topicLinks} topicHeading={catalogBank ? `${subjectSearchName(catalogBank)} ${catalogBank.qualification === "CBSE" ? "previous year questions by chapter" : "questions by topic"}` : undefined} />
        <QuickFacts id="bank-facts-heading" title={`${bank.shortName}: quick facts`} facts={facts} />
      </div>
    </>
  );
}
