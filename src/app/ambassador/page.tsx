import type { Metadata } from "next";
import Link from "next/link";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { ambassadorExamYears, isAmbassadorStatus, type AmbassadorStatus } from "@/lib/ambassador";
import { createClient } from "@/lib/supabase/server";
import { AmbassadorApplicationForm } from "./AmbassadorApplicationForm";

export const metadata: Metadata = {
  title: "Student Ambassadors",
  description: "Apply to be a PastPaperPrep student ambassador at your school. At most two per school.",
  alternates: { canonical: "/ambassador" },
  robots: { index: false, follow: false },
};

const ROLE = [
  { title: "Help classmates revise", body: "Show friends the papers, topics and worked answers that fit their course, so they practise what actually comes up." },
  { title: "Bring PastPaperPrep to your school", body: "Share it with study groups, class chats and clubs, and point teachers to the free past papers." },
  { title: "Shape the site", body: "Tell us what’s missing or confusing, and try new features before anyone else." },
  { title: "Help students beyond your school", body: "Your feedback decides which papers, notes and subjects we add next, for every student who uses the site." },
];

const PERKS = [
  { title: "Free All Access", body: "Every question bank and every exam year, free for as long as you’re an ambassador." },
  { title: "Something real for your CV", body: "The title “PastPaperPrep Student Ambassador”, plus a certificate and a signed reference letter from the founder for university applications." },
  { title: "Early access", body: "New features before they launch, and a direct line to the team." },
  { title: "A path to our internship", body: "Our top ambassadors can apply for the PastPaperPrep internship in their last two years of school (Year 12\u2060–\u206013, Grade 11\u2060–\u206012 or Class 11\u2060–\u206012)." },
];

const STATUS_COPY: Record<AmbassadorStatus, { title: string; body: string }> = {
  pending: { title: "Application received", body: "We review applications as they come in and will email you with our decision." },
  accepted: { title: "You’re an ambassador", body: "Check your email for your next steps." },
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
    <div className="about-page shell public-editorial ambassador-page">
      <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Student ambassadors" }]} />
      <header className="landing-hero about-hero">
        <div>
          <p className="eyebrow">Student ambassadors</p>
          <h1>Bring PastPaperPrep to your school</h1>
        </div>
        <div className="landing-hero-aside">
          <p>We take at most two ambassadors per school and review applications as they come in. Ambassadors stay on while they&rsquo;re at school.</p>
          <p><a className="button primary" href="#apply">Apply</a></p>
        </div>
      </header>

      <section className="about-section" aria-labelledby="ambassador-role-title">
        <div className="about-section-heading">
          <p className="eyebrow">The role</p>
          <h2 id="ambassador-role-title">What you&rsquo;ll do</h2>
        </div>
        <div className="about-difference-list">
          {ROLE.map(item => <article key={item.title}><h3>{item.title}</h3><p>{item.body}</p></article>)}
        </div>
      </section>

      <section className="about-section" aria-labelledby="ambassador-perks-title">
        <div className="about-section-heading">
          <p className="eyebrow">Perks</p>
          <h2 id="ambassador-perks-title">What&rsquo;s in it for you</h2>
        </div>
        <div className="about-difference-list">
          {PERKS.map(item => <article key={item.title}><h3>{item.title}</h3><p>{item.body}</p></article>)}
        </div>
      </section>

      <section className="about-section ambassador-apply" id="apply" aria-labelledby="ambassador-apply-title">
        <div className="about-section-heading">
          <p className="eyebrow">Apply</p>
          <h2 id="ambassador-apply-title">Takes about two minutes</h2>
          <p>Open to secondary school students aged 13 or over.</p>
        </div>
        <div className="ambassador-apply-body">
          {!signedIn ? (
            <div className="ambassador-status">
              <h3>Sign in to apply</h3>
              <p>We&rsquo;ll link your application to your account, so your free access can start straight away if you&rsquo;re picked.</p>
              <p className="ambassador-actions">
                <Link className="button primary" href="/login?next=/ambassador">Sign in</Link>
                <Link className="button secondary" href="/login?mode=sign-up&next=/ambassador">Create a free account</Link>
              </p>
            </div>
          ) : status ? (
            <div className="ambassador-status" role="status">
              <h3>{STATUS_COPY[status].title}</h3>
              <p>{STATUS_COPY[status].body}</p>
            </div>
          ) : (
            <AmbassadorApplicationForm examYears={ambassadorExamYears()} />
          )}
          <p className="ambassador-fine-print">Questions? Email <a className="text-link" href="mailto:hello@pastpaperprep.com">hello@pastpaperprep.com</a>.</p>
        </div>
      </section>
    </div>
  );
}
