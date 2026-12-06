import type { Metadata } from "next";
import { ParentUpdateAction } from "@/components/parents/ParentUpdateAction";
import styles from "@/components/parents/parents.module.css";
import { PARENT_TOKEN } from "@/lib/parent-pay";
import { PARENT_UPDATE_CONTENTS } from "@/lib/parent-updates";

export const metadata: Metadata = { title: "Weekly practice updates", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function ConfirmParentUpdatesPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <div className={styles.page}><section className={styles.box}>
    <h1>Weekly practice updates</h1>
    {PARENT_TOKEN.test(token) ? <>
      <p className={styles.lede}>One short email each Monday about their past-paper practice:</p>
      <ul className={styles.pitch}>{PARENT_UPDATE_CONTENTS.map((line) => <li key={line}>{line}</li>)}</ul>
      <div className={styles.actionGap}><ParentUpdateAction kind="confirm" token={token} /></div>
      <p className={styles.fine}>Every update has a one-click unsubscribe.</p>
    </> : <p className={styles.lede}>This link isn&apos;t valid. Ask for a new one.</p>}
  </section></div>;
}
