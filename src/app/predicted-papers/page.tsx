import type { Metadata } from "next";
import Link from "next/link";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { JsonLd } from "@/components/JsonLd";
import styles from "@/components/predicted-papers/predicted-papers.module.css";
import { breadcrumbJsonLd, pageTitle } from "@/lib/past-paper-seo";
import { getManifestSubject, listedSubjects } from "@/lib/predicted-papers/catalog";

const TITLE = "2027 Predicted Papers for IGCSE, A Level and IB Maths";
const DESCRIPTION = "Full-length 2027 predicted papers in the real exam's style, weighted by how often each topic comes up, with mark schemes and worked solutions. Free sample for every subject.";

export const metadata: Metadata = {
  title: pageTitle(TITLE),
  description: DESCRIPTION,
  alternates: { canonical: "/predicted-papers" },
  openGraph: { type: "website", url: "/predicted-papers", title: TITLE, description: DESCRIPTION },
};

export default function PredictedPapersHub() {
  const subjects = listedSubjects();
  return (
    <main className={styles.page}>
      <JsonLd data={breadcrumbJsonLd([{ name: "Predicted papers", path: "/predicted-papers" }])} />
      <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Predicted papers" }]} />
      <h1 className={styles.title}>2027 predicted papers</h1>
      <p className={styles.intro}>Full papers for the 2027 exams, written in the real paper&apos;s style and weighted by how often each topic comes up. Every question has a mark scheme and a worked solution. Each subject has a free paper.</p>
      <ul className={styles.cards}>
        {subjects.map((subject) => {
          const papers = getManifestSubject(subject.slug)!.papers.filter((p) => p.published);
          return (
            <li key={subject.slug} className={styles.card}>
              <Link className={styles.cardLink} href={`/predicted-papers/${subject.slug}`}><h3>{subject.name}</h3></Link>
              <p>{subject.qualification} · {subject.session}</p>
              <p>{papers.length} {papers.length === 1 ? "paper" : "papers"} · 1 free</p>
              <div className={styles.cardActions}>
                <Link className="button primary" href={`/predicted-papers/${subject.slug}/${subject.freePaper}`} aria-label={`${subject.name} free paper`}>Free paper</Link>
                <Link className="button secondary" href={`/predicted-papers/${subject.slug}`} aria-label={`All ${subject.name} papers`}>All papers</Link>
              </div>
            </li>
          );
        })}
      </ul>
      <p className={styles.disclaimer}>Predicted papers are practice papers based on past-paper patterns. They are not the real 2027 papers and are not made or endorsed by Cambridge or the IB.</p>
    </main>
  );
}
