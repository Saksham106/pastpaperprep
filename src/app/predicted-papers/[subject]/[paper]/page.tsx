// KaTeX styles for the paper's maths (PaperText); imported here so build scripts can load PaperText without CSS.
import "katex/dist/katex.min.css";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { JsonLd } from "@/components/JsonLd";
import { PaidPaper } from "@/components/predicted-papers/PaidPaper";
import { PaperAttempt } from "@/components/predicted-papers/PaperAttempt";
import styles from "@/components/predicted-papers/predicted-papers.module.css";
import { breadcrumbJsonLd, pageTitle } from "@/lib/past-paper-seo";
import { disclaimer, durationLabel, frontCover, getManifestSubject, getPaperEntry, getSubject, listedSubjects } from "@/lib/predicted-papers/catalog";
import { loadFreePaper } from "@/lib/predicted-papers/free-papers";

export const dynamicParams = false;
export const generateStaticParams = () =>
  listedSubjects().flatMap((s) => getManifestSubject(s.slug)!.papers.filter((p) => p.published).map((p) => ({ subject: s.slug, paper: p.slug })));

type Props = { params: Promise<{ subject: string; paper: string }> };

async function lookup(params: Props["params"]) {
  const { subject: subjectSlug, paper: slug } = await params;
  const subject = getSubject(subjectSlug);
  const entry = getPaperEntry(subjectSlug, slug);
  return subject && entry?.published ? { subject, entry } : undefined;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const found = await lookup(params);
  if (!found) return {};
  const { subject, entry } = found;
  const title = `${subject.name} Predicted Paper ${entry.paper} Set ${entry.set} (2027)`;
  const description = `${entry.free ? "Free " : ""}${subject.name} Paper ${entry.paper} predicted paper for ${subject.session}: ${entry.questions} questions, ${entry.maxMarks} marks, ${durationLabel(entry.durationMinutes)}, ${entry.calculator ? "calculator" : "non-calculator"}. Timer, mark scheme and worked solutions.`;
  const path = `/predicted-papers/${subject.slug}/${entry.slug}`;
  return { title: pageTitle(title), description, alternates: { canonical: path }, openGraph: { type: "article", url: path, title, description } };
}

export default async function PredictedPaperPage({ params }: Props) {
  const found = await lookup(params);
  if (!found) notFound();
  const { subject, entry } = found;
  const subjectPath = `/predicted-papers/${subject.slug}`;
  const free = entry.free ? loadFreePaper(subject.slug, entry.slug) : undefined;
  if (entry.free && !free) notFound();
  const cover = frontCover(subject.slug, entry.calculator);
  return (
    <main className={styles.page}>
      <JsonLd data={breadcrumbJsonLd([{ name: "Predicted papers", path: "/predicted-papers" }, { name: subject.name, path: subjectPath }, { name: `Paper ${entry.paper} Set ${entry.set}`, path: `${subjectPath}/${entry.slug}` }])} />
      <Breadcrumbs items={[{ label: "Predicted papers", href: "/predicted-papers" }, { label: subject.name, href: subjectPath }, { label: `Paper ${entry.paper} Set ${entry.set}` }]} />
      <h1 className={styles.title}>{subject.name} predicted Paper {entry.paper} · Set {entry.set}</h1>
      <p className={styles.meta}>{subject.session} practice · {entry.calculator ? "Calculator" : "Non-calculator"} · {durationLabel(entry.durationMinutes)} · {entry.maxMarks} marks · {entry.questions} questions</p>
      <section className={styles.cover} aria-labelledby="instructions">
        <h2 id="instructions">Instructions</h2>
        <ul>{cover.instructions.map((line) => <li key={line}>{line}</li>)}</ul>
        {cover.formulaSheet && <p><a href={cover.formulaSheet.href} target="_blank" rel="noopener noreferrer">{cover.formulaSheet.label}</a> (Cambridge, PDF)</p>}
      </section>
      {free ? (
        <PaperAttempt subject={subject.slug} slug={entry.slug} bankSlug={subject.bankSlug} sha={entry.sha256} free paper={free} />
      ) : (
        <>
          <section className={styles.section} aria-labelledby="covers">
            <h2 id="covers">What this paper covers</h2>
            <ul className={styles.usual}>{entry.topics.map((t) => <li key={t.topic}>{t.topic}<span>{t.marks} marks</span></li>)}</ul>
          </section>
          <PaidPaper subject={subject.slug} slug={entry.slug} bankSlug={subject.bankSlug} subjectName={subject.name} />
          <p><Link href={`${subjectPath}/${subject.freePaper}`}>Try the free paper</Link></p>
        </>
      )}
      <p className={styles.disclaimer}>{disclaimer(subject)}</p>
    </main>
  );
}
