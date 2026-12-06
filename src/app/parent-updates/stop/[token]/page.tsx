import type { Metadata } from "next";
import { ParentUpdateAction } from "@/components/parents/ParentUpdateAction";
import styles from "@/components/parents/parents.module.css";

export const metadata: Metadata = { title: "Unsubscribe", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function StopParentUpdatesPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <div className={styles.page}><section className={styles.box}>
    <h1>Stop weekly updates?</h1>
    {/^[A-Za-z0-9_-]{32,64}$/.test(token) ? <>
      <p className={styles.lede}>You won&apos;t get any more practice updates from PastPaperPrep.</p>
      <div className={styles.actionGap}><ParentUpdateAction kind="stop" token={token} /></div>
    </> : <p className={styles.lede}>This link isn&apos;t valid.</p>}
  </section></div>;
}
