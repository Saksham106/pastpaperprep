import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Books, Briefcase, Certificate, Lightning } from "@phosphor-icons/react/dist/ssr";
import { ambassadorExamYears, isAmbassadorStatus, type AmbassadorStatus } from "@/lib/ambassador";
import { createClient } from "@/lib/supabase/server";
import { AmbassadorApplicationForm } from "./AmbassadorApplicationForm";
import s from "./page.module.css";

export const metadata: Metadata = {
  title: "Student Ambassadors",
  description: "Apply to be a PastPaperPrep student ambassador at your school. Two spots per school.",
  alternates: { canonical: "/ambassador" },
  robots: { index: false, follow: false },
};

const PERKS = [
  { title: "Free subjects, up to All Access", body: "Start with your main subject free, then earn more as you level up.", Icon: Books, tone: "math" },
  { title: "Something real for your CV", body: "The title, a certificate and a signed reference letter.", Icon: Certificate, tone: "biology" },
  { title: "Early access", body: "Try new features first and talk to the team directly.", Icon: Lightning, tone: "physics" },
  { title: "A path to our internship program", body: "Top ambassadors can apply in their last two years of school.", Icon: Briefcase, tone: "economics" },
] as const;

const STEPS = [
  { title: "Apply", body: "A few quick questions about you and your school." },
  { title: "We review", body: "Applications are read as they come in. Two spots per school." },
  { title: "Start", body: "Your free subject, your own link and your ambassador hub." },
];

const STATUS_COPY: Record<AmbassadorStatus, { title: string; body: string }> = {
  pending: { title: "Application received", body: "We review applications as they come in and will email you with our decision." },
  accepted: { title: "You’re an ambassador", body: "Your points, missions and link are in your hub." },
  declined: { title: "Thanks for applying", body: "Your school already has its ambassadors. If a place opens up, we’ll let you know." },
};

async function readApplicant(): Promise<{ signedIn: boolean; status: AmbassadorStatus | null }> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims?.sub) return { signedIn: false, status: null };
  const { data: status, error } = await supabase.rpc("my_ambassador_application_status");
  // A failed read shows the form; a second submission is refused by the database anyway.
  return { signedIn: true, status: !error && isAmbassadorStatus(status) ? status : null };
}

export default async function AmbassadorPage() {
  const { signedIn, status } = await readApplicant();

  return (
    <div className={s.page}>
      <header className={s.band}>
        <span className={s.pill}>Two spots per school</span>
        <h1>Be your school’s <em>PastPaperPrep ambassador</em></h1>
        <p className={s.lede}>Help classmates revise, bring us to your school and shape what we build next.</p>
        <div className={s.actions}>
          <a className={s.bandButton} href="#apply">Apply now <ArrowRight weight="bold" /></a>
          <small>Reviewed as applications come in</small>
        </div>
      </header>

      <ul className={s.perks} aria-label="What you get">
        {PERKS.map(({ title, body, Icon, tone }) => (
          <li key={title} className={s.perk} data-subject-tone={tone}>
            <span className={s.perkIcon} aria-hidden="true"><Icon weight="duotone" /></span>
            <h2>{title}</h2>
            <p>{body}</p>
          </li>
        ))}
      </ul>

      <section className={s.section} aria-labelledby="ambassador-steps-title">
        <h2 id="ambassador-steps-title" className={s.h2}>How it works</h2>
        <ol className={s.steps}>
          {STEPS.map(step => <li key={step.title}><strong>{step.title}</strong><span>{step.body}</span></li>)}
        </ol>
      </section>

      <section className={s.section} aria-labelledby="ambassador-apply-title">
        <div className={s.applyCard} id="apply">
          <h2 id="ambassador-apply-title" className={s.h2}>Apply in two minutes</h2>
          <p className={s.applyNote}>Open to secondary school students aged 13 or over.</p>
          {!signedIn ? (
            <div className={s.signIn}>
              <h3>Sign in to apply</h3>
              <p>We’ll link your application to your account, so your free access can start straight away if you’re picked.</p>
              <p className={s.signInActions}>
                <Link className="button primary" href="/login?next=/ambassador">Sign in</Link>
                <Link className="button secondary" href="/login?mode=sign-up&next=/ambassador">Create a free account</Link>
              </p>
            </div>
          ) : status ? (
            <div className={s.signIn} role="status">
              <h3>{STATUS_COPY[status].title}</h3>
              <p>{STATUS_COPY[status].body}</p>
              {status === "accepted" ? <p className={s.signInActions}><Link className="button primary" href="/ambassador/hub">Open your hub</Link></p> : null}
            </div>
          ) : (
            <AmbassadorApplicationForm examYears={ambassadorExamYears()} />
          )}
          <p className={s.fine}>Questions? Email <a className="text-link" href="mailto:hello@pastpaperprep.com">hello@pastpaperprep.com</a>.</p>
        </div>
      </section>
    </div>
  );
}
