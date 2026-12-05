import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { BankQuestionExplorer } from "@/components/BankQuestionExplorer";
import { SearchDetail } from "@/components/SearchLanding";
import { loadBankExplorer } from "@/lib/bank-explorer";
import { getCatalogBank, getCatalogBanksForDisplay } from "@/lib/catalog";
import { socialPreview } from "@/lib/seo";
import { fitTitle, pageTitle, subjectSearchName } from "@/lib/past-paper-seo";
import { notesCardForBank, notesLinksForBank } from "@/lib/course-notes/group-lessons";
import { topicPageFrequency } from "@/lib/topic-frequency-data";
import {
  bankSearchName,
  getLandingManifest,
  landingDetailStats,
  retiredTopicHref,
  topicPath,
} from "@/lib/search-landing";
// Unbuilt topics render on request so links to retired topic pages redirect instead of 404ing.
export const dynamicParams = true;
export async function generateStaticParams() {
  const out: Array<{ slug: string; topicSlug: string }> = [];
  for (const bank of getCatalogBanksForDisplay())
    for (const topic of (await getLandingManifest(bank.slug)).topics)
      out.push({ slug: bank.slug, topicSlug: topic.slug });
  return out;
}
export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string; topicSlug: string }>;
}): Promise<Metadata> {
  const { slug, topicSlug } = await params;
  const bank = getCatalogBank(slug);
  const topic = bank
    ? (await getLandingManifest(bank.slug)).topics.find(
        (item) => item.slug === topicSlug,
      )
    : undefined;
  // CBSE students search "class 12 physics current electricity pyq" / "previous year questions" with the marking scheme.
  const cbse = bank?.qualification === "CBSE";
  const years = bank?.years.replace("-", "–") ?? "";
  return bank && topic && cbse
    ? {
        title: pageTitle(fitTitle(
          `${subjectSearchName(bank)} ${topic.label} Previous Year Questions`,
          `${subjectSearchName(bank)} ${topic.label} PYQ`,
          `${topic.label} PYQ | ${subjectSearchName(bank)}`,
          `${shortTopicLabel(topic.label)} PYQ | ${subjectSearchName(bank)}`,
          `${shortTopicLabel(topic.label)} PYQ`,
        )),
        description: [
          `${topic.count.toLocaleString()} ${subjectSearchName(bank)} ${topic.label} previous year questions (PYQ) from ${years} board papers, with the marking scheme. 2023 questions are free.`,
          `${topic.count.toLocaleString()} ${subjectSearchName(bank)} ${topic.label} previous year questions (PYQ), ${years}, with the marking scheme.`,
          `${topic.label} previous year questions (PYQ), ${years}, with the marking scheme.`,
        ].find((d) => d.length <= 160) ?? `${topic.label} previous year questions with the marking scheme.`,
        alternates: { canonical: topicPath(bank.slug, topic) },
        openGraph: { url: topicPath(bank.slug, topic), type: "website", ...socialPreview(bank.qualification) },
      }
    : bank && topic
    ? {
        // Course first: students search "IGCSE Maths 0580 algebra questions", not the topic alone.
        title: pageTitle(fitTitle(
          `${subjectSearchName(bank)} ${topic.label} Past Paper Questions`,
          `${subjectSearchName(bank)} ${topic.label} Questions`,
          `${topic.label} Questions | ${subjectSearchName(bank)}`,
          `${topic.label} | ${subjectSearchName(bank)}`,
          `${shortTopicLabel(topic.label)} Questions | ${subjectSearchName(bank)}`,
          `${shortTopicLabel(topic.label)} | ${subjectSearchName(bank)}`,
          shortTopicLabel(topic.label),
        )),
        description: [
          `Practise ${topic.count.toLocaleString()} ${bankSearchName(bank)} ${topic.label} past-paper questions from ${bank.years}. Start with the free questions, check answers, and build a worksheet.`,
          `Practise ${topic.count.toLocaleString()} ${bankSearchName(bank)} ${topic.label} past-paper questions from ${bank.years}, with answers and worksheets.`,
          `${topic.count.toLocaleString()} ${topic.label} past-paper questions from ${bank.years}, with answers and worksheets.`,
        ].find((d) => d.length <= 160) ?? `${topic.label} past-paper questions, with answers and worksheets.`,
        alternates: { canonical: topicPath(bank.slug, topic) },
        openGraph: { url: topicPath(bank.slug, topic), type: "website", ...socialPreview(bank.qualification) },
      }
    : {};
}
export default async function TopicPage({
  params,
}: {
  params: Promise<{ slug: string; topicSlug: string }>;
}) {
  const { slug, topicSlug } = await params;
  const bank = getCatalogBank(slug);
  if (
    !bank ||
    !getCatalogBanksForDisplay().some((entry) => entry.slug === slug)
  )
    notFound();
  const manifest = await getLandingManifest(bank.slug);
  const topic = manifest.topics.find((item) => item.slug === topicSlug);
  if (!topic) permanentRedirect(retiredTopicHref(manifest, topicSlug));
  const routePreset = { topic: topic.label };
  const explorer = await loadBankExplorer(bank.slug, routePreset);
  if (!explorer) notFound();
  const frequency = await topicPageFrequency(bank.slug, topic.label, subjectSearchName(bank));
  return (
    <SearchDetail
      bank={bank}
      eyebrow={`${bankSearchName(bank)} · ${bank.qualification === "CBSE" ? "Chapter-wise PYQ" : "Topic practice"}`}
      title={bank.qualification === "CBSE" ? `${topic.label} previous year questions` : `${topic.label} past paper questions`}
      kind="topic"
      label={topic.label}
      canonicalPath={topicPath(bank.slug, topic)}
      stats={landingDetailStats(bank.slug, explorer.routeMatches, "topic")}
      frequency={frequency}
      related={manifest.topics
        .filter((item) => item.slug !== topic.slug)
        .map((item) => ({ label: item.label, href: topicPath(bank.slug, item), count: item.count }))}
    >
      <BankQuestionExplorer slug={bank.slug} explorer={explorer} routePreset={routePreset} notesLinks={notesLinksForBank(bank.slug)} notesCard={notesCardForBank(bank.slug)} />
    </SearchDetail>
  );
}

/** Title-tag form of a long topic label: drop "Unit 1:" prefixes, a trailing "(A Level)" and the part before a colon or dash. */
function shortTopicLabel(label: string): string {
  const bare = label.replace(/^Unit \d+:\s*/i, "").replace(/\s*\([^)]*\)\s*$/, "");
  const split = /: | [–—-] /.exec(bare);
  return split ? bare.slice(split.index + split[0].length) : bare;
}
