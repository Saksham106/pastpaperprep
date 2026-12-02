import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { bankProgress, loadPracticeSnapshot, type BankProgress } from "@/lib/practice-progress-server";
import { ProgressContent } from "@/components/practice/ProgressContent";
import { ProgressView } from "@/components/practice/ProgressControls";
import styles from "@/components/practice/progress.module.css";

/** Banks that get topic bars (most recent first); older ones show a count only, so the page stays light. */
const DETAILED_BANKS = 4;

export default async function ProgressPage() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  const snapshot = typeof userId === "string" ? await loadPracticeSnapshot(supabase, userId) : null;

  if (!snapshot) {
    return <section className={styles.page}><h1 className={styles.title}>Your progress</h1><p className={styles.empty}>Your progress couldn&apos;t load just now. Try again in a moment.</p><ProgressView practised={false} /></section>;
  }
  const { summary, preferences } = snapshot;
  if (!summary.total) {
    return <section className={styles.page}><h1 className={styles.title}>Your progress</h1><p className={styles.empty}>Nothing practised yet. Reveal an answer in any bank and it shows up here.</p><Link className="button primary" href="/dashboard">Start practising</Link><ProgressView practised={false} /></section>;
  }
  const detailed = (await Promise.all(summary.banks.slice(0, DETAILED_BANKS).map((bank) => bankProgress(bank.bank, bank.questionIds))))
    .filter((bank): bank is BankProgress => Boolean(bank));
  return <ProgressContent summary={summary} preferences={preferences} detailed={detailed} others={summary.banks.slice(DETAILED_BANKS)} />;
}
