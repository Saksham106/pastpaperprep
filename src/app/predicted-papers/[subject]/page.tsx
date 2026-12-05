import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { JsonLd } from "@/components/JsonLd";
import styles from "@/components/predicted-papers/predicted-papers.module.css";
import { breadcrumbJsonLd, pageTitle } from "@/lib/past-paper-seo";
import { disclaimer, durationLabel, getManifestSubject, getSubject, listedSubjects, type ManifestPaper } from "@/lib/predicted-papers/catalog";

export const dynamicParams = false;
export const generateStaticParams = () => listedSubjects().map((s) => ({ subject: s.slug }));

type Props = { params: Promise<{ subject: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const subject = getSubject((await params).subject);
  if (!subject) return {};
  const title = `${subject.name} Predicted Papers 2027`;
  const description = `${subject.name} predicted papers for ${subject.session}: full papers in the real exam's style with mark schemes and worked solutions. Free paper, no sign-up.`;
  const path = `/predicted-papers/${subject.slug}`;
  return { title: pageTitle(title), description, alternates: { canonical: path }, openGraph: { type: "website", url: path, title, description } };
}

function SetCard({ subject, paper }: { subject: string; paper: ManifestPaper }) {
  const href = `/predicted-papers/${subject}/${paper.slug}`;
  return (
    <li className={styles.card}>
      <h3>Set {paper.set}</h3>
      <span className={`${styles.pill} ${paper.free ? styles.free : paper.published ? styles.plan : styles.soon}`}>{paper.free ? "Free" : paper.published ? "With your plan" : "Coming soon"}</span>
      <p>{paper.questions} questions · mark scheme · worked solutions</p>
      {paper.published && <div className={styles.cardActions}><Link className={`button ${paper.free ? "primary" : "secondary"}`} href={href}>{paper.free ? "Sit it free" : "Open"}</Link></div>}
    </li>
  );
}

export default async function SubjectPage({ params }: Props) {
  const subject = getSubject((await params).subject);
  const manifest = subject && getManifestSubject(subject.slug);
  if (!subject || !manifest) notFound();
  const numbers = [...new Set(manifest.papers.map((p) => p.paper))].sort((a, b) => a - b);
  const path = `/predicted-papers/${subject.slug}`;
  return (
    <main className={styles.page}>
      <JsonLd data={breadcrumbJsonLd([{ name: "Predicted papers", path: "/predicted-papers" }, { name: subject.name, path }])} />
      <Breadcrumbs items={[{ label: "Predicted papers", href: "/predicted-papers" }, { label: subject.name }]} />
      <h1 className={styles.title}>{subject.name} predicted papers 2027</h1>
      <p className={styles.intro}>Full papers for {subject.session}, written in the real paper&apos;s style and weighted by how often each topic comes up. Mark schemes and worked solutions for every question.</p>
      <p className={styles.startFree}><Link className="button primary" href={`${path}/${subject.freePaper}`}>Start the free paper</Link></p>
      {numbers.map((n) => {
        const papers = manifest.papers.filter((p) => p.paper === n);
        const first = papers[0];
        const usual = manifest.usual[String(n)];
        return (
          <section key={n} className={styles.section} aria-labelledby={`paper-${n}`}>
            <h2 id={`paper-${n}`}>Paper {n} · {first.calculator ? "Calculator" : "Non-calculator"}</h2>
            <p>{durationLabel(first.durationMinutes)} · {first.maxMarks} marks</p>
            <ul className={styles.cards}>{papers.map((p) => <SetCard key={p.slug} subject={subject.slug} paper={p} />)}</ul>
            {usual && usual.topics.length > 0 && (
              <>
                <h3>What Paper {n} usually tests</h3>
                <ul className={styles.usual}>
                  {usual.topics.map((t) => <li key={t.topic}>{t.topic}<span>{t.papers === usual.papers ? "every paper" : `${t.papers} of ${usual.papers}`} · ~{t.marks} marks</span></li>)}
                </ul>
                <p className={styles.muted}>From the {usual.papers} Paper {n}s sat in {usual.from === usual.to ? usual.from : `${usual.from}–${usual.to}`}.</p>
              </>
            )}
          </section>
        );
      })}
      <section className={styles.section} aria-labelledby="how">
        <h2 id="how">How these are made</h2>
        <ul className={styles.how}>
          <li>Topics weighted by how often they appear on each paper.</li>
          <li>Every question is new: our own numbers, contexts and wording.</li>
          <li>Marked like the real thing, with {subject.examBody === "the IB" ? "IB markscheme codes (M1, A1, R1)" : "Cambridge mark scheme codes (M1, A1, B1)"}.</li>
          <li>Each question is solved again by a second AI and checked against the mark scheme.</li>
        </ul>
      </section>
      <p className={styles.disclaimer}>{disclaimer(subject)}</p>
    </main>
  );
}
