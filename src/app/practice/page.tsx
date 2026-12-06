import { AccessReadRecovery } from "@/components/AccessReadRecovery";
import { SubjectCatalogue } from "@/components/SubjectCatalogue";
import { hasBankAccess } from "@/lib/access";
import { isFutureIssuedJwtError } from "@/lib/access-recovery";
import { getAvailableBanks, type BankSlug } from "@/lib/banks";
import { fetchPracticeAccess } from "@/lib/parent-access-pass";
import { newBankSlugs } from "@/lib/announcements";
import { captureServerException } from "@/lib/server-error-tracking";
import { recentBanks } from "@/lib/shell-subjects";
import { createClient } from "@/lib/supabase/server";
import type { AccessEntitlement } from "@/lib/access";

/** Practice: every subject, the student's included banks first. The sidebar's "Topic practice" place. */
export default async function PracticePage() {
  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const userId = claimsData?.claims?.sub;
  const banks = getAvailableBanks();
  let accessibleBanks: BankSlug[] = [];
  let practisedBanks: string[] = [];
  if (typeof userId === "string") {
    // A parent-pay practice pass opens banks here too, as on the dashboard.
    const [result, recent] = await Promise.all([fetchPracticeAccess(supabase, userId), recentBanks(supabase, userId)]);
    practisedBanks = recent;
    if (result.error) {
      if (isFutureIssuedJwtError(result.error)) {
        captureServerException(new Error("Access verification failed"), {
          route: "/practice", route_type: "render", stage: "entitlement",
          storage_provider: "supabase", error_code: "PGRST303", user_id: userId,
        });
        return <AccessReadRecovery retryPath="/practice" />;
      }
      throw result.error;
    }
    const rows = result.rows as AccessEntitlement[];
    accessibleBanks = banks.filter(({ slug }) => hasBankAccess(slug, rows)).map(({ slug }) => slug);
  }
  return (
    <section className="dashboard-page practice-page shell">
      {/* One board at a time: a compact board menu beside the title, opening on the student's own board. */}
      <SubjectCatalogue topicsOnly heading={<h1>Topic practice</h1>} practisedBanks={practisedBanks} accessibleBanks={accessibleBanks} availableBanks={banks} newBanks={newBankSlugs({ banks, now: new Date() })} />
    </section>
  );
}
