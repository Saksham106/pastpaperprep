import Link from "next/link";
import { IntentPrefetchLink } from "@/components/IntentPrefetchLink";
import { formatUpdateDate, lastUpdated, type UpdateNews } from "@/lib/updates";
import { BuildSite } from "@/components/BuildSite";
import Image from "next/image";
import { ArrowRight, CaretDown } from "@phosphor-icons/react/dist/ssr";
import type { Bank } from "@/lib/banks";
import { getCatalogRuntimeBanks } from "@/lib/catalog";
import { CourseCards, groupCourses, PAPERS_COMING_SOON, type PapersSoon } from "@/components/CourseCards";
import { HOME_POPULAR_BANKS } from "@/lib/recent-banks";
import { PRACTICE_MODES } from "@/components/practice-modes";
import { SmartSearch } from "@/components/SmartSearch";
import { QualificationTabs } from "@/components/QualificationTabs";
import { bankEntryHref, hasFreeTier } from "@/lib/access";
import { bankYearFacts } from "@/lib/upgrade-copy";
import { formatPrice, priceForBankCount } from "@/lib/pricing-model";
import { FAQS } from "@/components/FaqContent";
import { TestimonialGrid } from "@/components/Testimonial";
import { HOME_TESTIMONIALS } from "@/lib/testimonials";
import styles from "./MarketingHome.module.css";

const HOME_FAQS = FAQS.filter(({ question }) => [
  "What can I use for free?",
  "How do PDF worksheets work?",
  "Are worked explanations available?",
  "How do I manage or cancel a subscription?",
].includes(question));
const SAMPLE_BANK = "igcse";
const STUDIES = [
  { figure: "+25%", outcome: "exam scores from regular quizzing", source: "J. Educ. Psychology, 2011", href: "https://doi.org/10.1037/a0021782" },
  { figure: "+37%", outcome: "a week later vs. re-studying", source: "Science, 2011", href: "https://doi.org/10.1126/science.1199327" },
  { figure: "+53%", outcome: "remembered vs. rereading", source: "Psychological Science, 2006", href: "https://doi.org/10.1111/j.1467-9280.2006.01693.x" },
] as const;
/** Round down to the thousand: "40,000+" reads better than "40,169" and never overstates. */
const roundedDown = (count: number) => `${(Math.floor(count / 1000) * 1000).toLocaleString()}+`;

/** Full-paper library facts per bank, from the build-time archive; absent while the library is off. */
export type HomePaperLinks = Readonly<Record<string, { href: string; count: number }>>;

function SubjectCards({ banks, papers, papersSoon }: { banks: readonly Bank[]; papers: HomePaperLinks; papersSoon?: PapersSoon }) {
  return <CourseCards papersSoon={papersSoon} groups={groupCourses(banks, (bank) => ({ slug: bank.slug, name: bank.shortName, topics: { href: bankEntryHref(bank.slug), count: bank.questionCount }, papers: papers[bank.slug], freeTier: hasFreeTier(bank.slug) }))} popular={HOME_POPULAR_BANKS} />;
}

export function MarketingHome({ environment = process.env, papers = {}, news = [], comingSoon = [] }: { environment?: Record<string, string | undefined>; papers?: HomePaperLinks; news?: readonly UpdateNews[]; comingSoon?: readonly string[] }) {
  const banks = getCatalogRuntimeBanks(environment);
  const cambridgeBanks = banks.filter((bank) => bank.qualification === "Cambridge IGCSE");
  const ibBanks = banks.filter((bank) => bank.qualification === "International Baccalaureate");
  const aLevelBanks = banks.filter((bank) => bank.qualification === "Cambridge A Level");
  const cbseBanks = banks.filter((bank) => bank.qualification === "CBSE");
  const totalQuestions = banks.reduce((total, bank) => total + bank.questionCount, 0);
  const years = bankYearFacts(SAMPLE_BANK);
  const hasFullPapers = Object.keys(papers).length > 0;
  const updated = lastUpdated();

  return <div className={`${styles.home} landing-editorial`}>
    <section className={styles.hero} data-home-section="hero">
      <div className={styles.stage}>
        <Image className={styles.back} src="/artwork/landing-gothic.webp" alt="" fill preload sizes="100vw" />
        <h1 className={styles.headline}><span>Past papers,</span> <em>by topic.</em></h1>
        <Image className={styles.front} src="/artwork/landing-gothic-front.webp" alt="" fill loading="eager" sizes="100vw" />
        <div className={styles.fade} aria-hidden="true" />
      </div>
      <div className={styles.lede}>
        <p className={styles.definition}>PastPaperPrep sorts real Cambridge IGCSE{aLevelBanks.length > 0 ? ", A Level" : ""}{cbseBanks.length > 0 ? ", IB and CBSE" : " and IB"} past-paper questions by topic, with the mark scheme for every question.</p>
        <SmartSearch />
        <p className={styles.heroLinks}><a href="#question-banks">All {banks.length} banks</a><span aria-hidden="true">·</span><IntentPrefetchLink href="/pricing">Plans</IntentPrefetchLink></p>
        <p className={styles.proof}><span><b>{roundedDown(totalQuestions)}</b> questions</span>{years && <span>Papers to <b>{years.latestYear}</b></span>}<span>Sorted by topic</span>{updated && <span>Updated <b><time dateTime={updated}>{formatUpdateDate(updated)}</time></b></span>}</p>
      </div>
    </section>

    <section className={`shell ${styles.banks}`} id="question-banks" data-home-section="banks" aria-labelledby="question-banks-heading">
      <h2 className="sr-only" id="question-banks-heading">Question banks</h2>
      <QualificationTabs modes={hasFullPapers ? PRACTICE_MODES : undefined} items={[...(cambridgeBanks.length > 0 ? [{ id: "cambridge-catalog", label: "Cambridge IGCSE", qualification: "igcse" as const, panel: <SubjectCards banks={cambridgeBanks} papers={papers} /> }] : []), ...(ibBanks.length > 0 ? [{ id: "ib-catalog", label: "IB Diploma", qualification: "ib" as const, panel: <SubjectCards banks={ibBanks} papers={papers} /> }] : []), ...(aLevelBanks.length > 0 ? [{ id: "a-level-catalog", label: "Cambridge A Level", qualification: "a-level" as const, panel: <SubjectCards banks={aLevelBanks} papers={papers} /> }] : []), ...(cbseBanks.length > 0 ? [{ id: "cbse-catalog", label: "CBSE", qualification: "cbse" as const, panel: <SubjectCards banks={cbseBanks} papers={papers} papersSoon={PAPERS_COMING_SOON.cbse} /> }] : [])]} />
    </section>

    <section className={styles.proofBand} data-home-section="proof" aria-labelledby="proof-heading">
      <div className="shell">
        <h2 className="sr-only" id="proof-heading">Why practise with past papers</h2>
        <dl className={styles.stats}>
          <div><dt>Real exam questions</dt><dd>{roundedDown(totalQuestions)}</dd></div>
          {years && <div><dt>Latest papers included</dt><dd>{years.latestYear}</dd></div>}
          <div><dt>Every question</dt><dd>By topic</dd></div>
          <div><dt>Question banks</dt><dd>{banks.length}</dd></div>
        </dl>
        <p className={styles.eyebrow}>Why practice works</p>
        <div className={styles.studies}>
          {STUDIES.map((study) => <article className={styles.study} data-research-study key={study.href}>
            <strong>{study.figure}</strong>
            <p>{study.outcome}</p>
            <a href={study.href} target="_blank" rel="noreferrer">{study.source} · Read study <ArrowRight weight="bold" /></a>
          </article>)}
        </div>
      </div>
    </section>

    <section className={`shell ${styles.voices}`} data-home-section="testimonials" aria-labelledby="testimonials-heading">
      <h2 className={styles.eyebrow} id="testimonials-heading">From students</h2>
      <TestimonialGrid testimonials={HOME_TESTIMONIALS} label="What students say" />
    </section>

    <section className={`shell ${styles.planSection}`} data-home-section="plan" aria-labelledby="plan-heading">
      <h2 id="plan-heading">{hasFullPapers ? "Full papers are free." : "Start free."} <em>{hasFullPapers ? "Go deeper by topic." : "Upgrade for the newest papers."}</em></h2>
      <div className={styles.tiers}>
        <div className={styles.tier} data-plan-tier="free">
          <p className={styles.tierName}>Free</p>
          <p className={styles.tierPrice}>$0</p>
          <ul>{hasFullPapers ? <li>Full papers and mark schemes, no sign-up</li> : null}<li>Older exam years in topical banks</li><li>No card needed</li></ul>
          <Link className="button secondary" href={hasFullPapers ? "/past-papers" : bankEntryHref(SAMPLE_BANK)}>{hasFullPapers ? "Browse free full papers" : "Start free"}</Link>
        </div>
        <div className={`${styles.tier} ${styles.tierPlan}`} data-plan-tier="plan">
          <p className={styles.tierName}>Plan</p>
          <p className={styles.tierPrice}><small>from </small>{formatPrice(priceForBankCount("monthly", 1))}<small>/mo</small></p>
          <ul><li>{years ? `Topical questions up to ${years.latestYear}` : "Full available topical bank"}</li><li>Saved sets and custom PDF worksheets</li><li>Cancel any time</li></ul>
          <IntentPrefetchLink className="button primary" href="/pricing">See plans <ArrowRight weight="bold" /></IntentPrefetchLink>
        </div>
      </div>
    </section>

    <section className={`shell ${styles.faqPreview}`} data-home-section="faq" aria-labelledby="home-faq-heading">
      <header className={styles.faqIntro}>
        <p className={styles.eyebrow}>Good to know</p>
        <h2 id="home-faq-heading">Questions before you start?</h2>
        <Link className={styles.faqAllLink} href="/faq">View all FAQs <ArrowRight weight="bold" /></Link>
      </header>
      <div className={styles.faqQuestions}>
        {HOME_FAQS.map((faq) => <details data-home-faq key={faq.question}>
          <summary>{faq.question}<CaretDown aria-hidden="true" weight="bold" /></summary>
          <p>{faq.answer}</p>
        </details>)}
        <p className={styles.faqContact}>Still need help? <a href="mailto:hello@pastpaperprep.com">hello@pastpaperprep.com</a></p>
      </div>
    </section>

    {(news.length > 0 || comingSoon.length > 0) && <section className={styles.updatesBand} data-home-section="updates" aria-labelledby="home-updates-heading">
      <div className={`shell ${styles.updatesInner}`}>
        <header className={styles.updatesIntro}>
          <p className={styles.eyebrow}>Updates</p>
          <h2 id="home-updates-heading">What&apos;s new</h2>
          <Link className={styles.faqAllLink} href="/updates">All updates <ArrowRight weight="bold" /></Link>
        </header>
        <ol className={styles.newsList}>
          {comingSoon.length > 0 && <li className={styles.building}>
            <p className={styles.newsWhen}>Soon</p>
            <div>
              <p className={styles.buildingLabel}>Being built</p>
              <ul>{comingSoon.map((item, index) => <li key={item}><BuildSite text={item} offset={index * .27} /></li>)}</ul>
            </div>
          </li>}
          {news.map((item) => <li key={item.href}>
            <Link href={item.href}>
              <time className={styles.newsWhen} dateTime={item.date}>{new Date(`${item.date}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })}</time>
              <span className={styles.newsTitle}>{item.title} <span className={styles.newsTag}>{item.tag}</span></span>
              <span className={styles.newsBody}>{item.body}</span>
            </Link>
          </li>)}
        </ol>
      </div>
    </section>}

    <section className={`shell ${styles.cta}`} data-home-section="cta" aria-labelledby="cta-heading">
      <h2 id="cta-heading">Start with one topic.</h2>
      <Link className="button primary" href="#question-banks">Choose your course <ArrowRight weight="bold" /></Link>
    </section>
  </div>;
}
