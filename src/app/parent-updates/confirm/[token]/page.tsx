import type { Metadata } from "next";
import { ParentUpdateAction } from "@/components/parents/ParentUpdateAction";
import styles from "@/components/parents/parents.module.css";
import { PARENT_TOKEN } from "@/lib/parent-pay";

export const metadata: Metadata = { title: "Weekly practice updates", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function ConfirmParentUpdatesPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <div className={styles.page}><section className={styles.box}>
    <h1>Weekly practice updates</h1>
    {PARENT_TOKEN.test(token) ? <>
      <p className={styles.lede}>One short email each Monday: questions practised, scores, topics to work on and streak.</p>
      <div style={{ marginTop: 20 }}><ParentUpdateAction kind="confirm" token={token} /></div>
      <p className={styles.fine}>You can unsubscribe from any update with one click.</p>
    </> : <p className={styles.lede}>This link is not valid.</p>}
  </section></div>;
}
