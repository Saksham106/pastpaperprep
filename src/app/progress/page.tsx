import Link from "next/link";
import { AccountPageHeader } from "@/components/AccountPageHeader";
import { createClient } from "@/lib/supabase/server";
import { hasBankAccess, type AccessEntitlement } from "@/lib/access";
import { getAvailableBanks } from "@/lib/banks";
import { fetchAccessEntitlements } from "@/lib/custom-bundle-access";
import { bankProgress, loadPracticeSnapshot, type BankProgress } from "@/lib/practice-progress-server";
import { loadPracticeResults, progressResults } from "@/lib/practice-results-server";
import { ProgressContent } from "@/components/practice/ProgressContent";
import { ProgressView } from "@/components/practice/ProgressControls";
import styles from "@/components/practice/progress.module.css";
import { ParentUpdatesCard } from "@/components/parents/ParentUpdatesCard";
import { parentUpdatesMode } from "@/lib/parent-updates";

/** Banks that get topic bars (most recent first); older ones show a count only, so the page stays light. */
const DETAILED_BANKS = 4;

export default async function ProgressPage() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  const [snapshot, access, resultRows] = typeof userId === "string"
    ? await Promise.all([loadPracticeSnapshot(supabase, userId), fetchAccessEntitlements(supabase as never, userId).catch(() => null), loadPracticeResults(supabase, userId)])
    : [null, null, null];

  if (!snapshot) {
    return <section className={styles.page}><AccountPageHeader title="Your progress" /><p className={styles.empty}>Your progress couldn&apos;t load just now. Try again in a moment.</p><ProgressView practised={false} /></section>;
  }
  const { summary, preferences } = snapshot;
  // A saved result counts as practice (the same database call records it), but show saved scores even if that read lags.
  if (!summary.total && !resultRows?.length) {
    return <section className={styles.page}><AccountPageHeader title="Your progress" /><p className={styles.empty}>Nothing practised yet. Reveal an answer in any bank and it shows up here.</p><Link className="button primary" href="/dashboard">Start practising</Link><ProgressView practised={false} /></section>;
  }
  const detailed = (await Promise.all(summary.banks.slice(0, DETAILED_BANKS).map((bank) => bankProgress(bank.bank, bank.questionIds))))
    .filter((bank): bank is BankProgress => Boolean(bank));
  // Without a confirmed plan read, links stay plain (the bank page applies its own free filter).
  const entitlements = access && !access.error ? access.rows as AccessEntitlement[] : null;
  const includedBanks = entitlements ? getAvailableBanks().filter(({ slug }) => hasBankAccess(slug, entitlements)).map(({ slug }) => slug) : undefined;
  // Results that can't be read leave those sections out; the rest of the page still shows.
  const results = await progressResults(resultRows ?? [], snapshot.rows, { today: summary.today, timeZone: snapshot.timeZone, includedBanks }).catch(() => null);
  const content = <ProgressContent summary={summary} preferences={preferences} detailed={detailed} others={summary.banks.slice(DETAILED_BANKS)} includedBanks={includedBanks} results={results} />;
  // Weekly parent emails: shown only once the owner switches PARENT_UPDATES_MODE on.
  return parentUpdatesMode() === "off" ? content : <>{content}<ParentUpdatesCard /></>;
}
