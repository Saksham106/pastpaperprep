import Link from "next/link";
import { AccountPageHeader } from "@/components/AccountPageHeader";
import { createClient } from "@/lib/supabase/server";
import { hasBankAccess, type AccessEntitlement } from "@/lib/access";
import { getAvailableBanks } from "@/lib/banks";
import { fetchAccessEntitlements } from "@/lib/custom-bundle-access";
import { bankProgress, loadPracticeSnapshot, type BankProgress } from "@/lib/practice-progress-server";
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
  const [snapshot, access] = typeof userId === "string"
    ? await Promise.all([loadPracticeSnapshot(supabase, userId), fetchAccessEntitlements(supabase as never, userId).catch(() => null)])
    : [null, null];

  if (!snapshot) {
    return <section className={styles.page}><AccountPageHeader title="Your progress" /><p className={styles.empty}>Your progress couldn&apos;t load just now. Try again in a moment.</p><ProgressView practised={false} /></section>;
  }
  const { summary, preferences } = snapshot;
  if (!summary.total) {
    return <section className={styles.page}><AccountPageHeader title="Your progress" /><p className={styles.empty}>Nothing practised yet. Reveal an answer in any bank and it shows up here.</p><Link className="button primary" href="/dashboard">Start practising</Link><ProgressView practised={false} /></section>;
  }
  const detailed = (await Promise.all(summary.banks.slice(0, DETAILED_BANKS).map((bank) => bankProgress(bank.bank, bank.questionIds))))
    .filter((bank): bank is BankProgress => Boolean(bank));
  // Without a confirmed plan read, links stay plain (the bank page applies its own free filter).
  const entitlements = access && !access.error ? access.rows as AccessEntitlement[] : null;
  const includedBanks = entitlements ? getAvailableBanks().filter(({ slug }) => hasBankAccess(slug, entitlements)).map(({ slug }) => slug) : undefined;
  const content = <ProgressContent summary={summary} preferences={preferences} detailed={detailed} others={summary.banks.slice(DETAILED_BANKS)} includedBanks={includedBanks} />;
  // Weekly parent emails: shown only once the owner switches PARENT_UPDATES_MODE on.
  return parentUpdatesMode() === "off" ? content : <>{content}<ParentUpdatesCard /></>;
}
