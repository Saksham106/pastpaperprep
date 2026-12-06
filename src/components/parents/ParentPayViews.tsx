import { LockSimple } from "@phosphor-icons/react/dist/ssr";
import { ParentPayButton } from "@/components/parents/ParentPayButton";
import { ParentQuotes } from "@/components/parents/ParentQuotes";
import styles from "@/components/parents/parents.module.css";
import { PARENT_PITCH, type ParentPlanSummary } from "@/lib/parent-pay";
import type { Testimonial } from "@/lib/testimonials";

/** What a parent sees on an open pay link: the same order as the email. */
export function ParentPayOffer({ who, plan, token, possessive, quotes }: { who: string; plan: ParentPlanSummary; token: string; possessive: string; quotes: readonly Testimonial[] }) {
  const [amount] = plan.priceLabel.split(" a month");
  return (
    <div className={styles.page}>
      <div className={styles.payColumn}>
        <section className={styles.box}>
          <h1>{who} asked you to pay for PastPaperPrep</h1>
          <p className={styles.lede}>Past-paper practice for IGCSE, IB, A Level and CBSE students.</p>
          <div className={styles.plan}>
            <p className={styles.planName}>{plan.title}</p>
            {plan.detail ? <p className={styles.planDetail}>{plan.detail}</p> : null}
            <p className={styles.planPrice}><strong>{amount}</strong> a month</p>
            <p className={styles.planBilling}>{plan.billingLabel} · cancel any time</p>
          </div>
          <ParentPayButton token={token} />
          <p className={styles.secure}><LockSimple weight="bold" aria-hidden="true" />Secure checkout by Stripe. Receipts go to {possessive} account email.</p>
          <h2 className={styles.pitchLabel}>What&apos;s included</h2>
          <ul className={styles.pitch}>{PARENT_PITCH.map((line) => <li key={line}>{line}</li>)}</ul>
        </section>
        <ParentQuotes quotes={quotes} />
      </div>
    </div>
  );
}

/** Every other state of a pay link (paid, confirming, closed, not found). */
export function ParentNotice({ title, line, done = false }: { title: string; line: string; done?: boolean }) {
  return (
    <div className={styles.page}>
      <section className={`${styles.box} ${styles.notice}`}>
        {done ? <div className={styles.tick} aria-hidden="true">✓</div> : null}
        <h1>{title}</h1>
        <p className={styles.lede}>{line}</p>
        {done ? null : <p className={styles.help}>Questions? <a href="mailto:hello@pastpaperprep.com">hello@pastpaperprep.com</a></p>}
      </section>
    </div>
  );
}
