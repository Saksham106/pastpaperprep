import { DashboardContent } from "@/components/DashboardContent";
import { dashboardPractice } from "@/lib/dashboard-practice";
import { hasAnyPractice } from "@/lib/practice-progress-server";
import { hasBankAccess } from "@/lib/access";
import { getAvailableBanks, type BankSlug } from "@/lib/banks";
import { AccessReadRecovery } from "@/components/AccessReadRecovery";
import { isFutureIssuedJwtError } from "@/lib/access-recovery";
import { captureServerException } from "@/lib/server-error-tracking";
import { fetchAccessEntitlements } from "@/lib/custom-bundle-access";
import { readPass } from "@/lib/parent-access-pass";
import type { AccessEntitlement } from "@/lib/access";
import { createClient } from "@/lib/supabase/server";
import { announcementCandidates, newBankSlugs } from "@/lib/announcements";
import { helperConfigured } from "@/lib/helper/config";
import { qualificationIdOfSlug } from "@/lib/qualifications";

export const metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const userId = claimsData?.claims?.sub;
  let accessibleBanks: BankSlug[] = [];
  let entitlements: (AccessEntitlement & { source?: unknown })[] = [];

  let hasPractice = false;

  if (typeof userId === "string") {
    // One row is enough to know whether the strip opens on "Continue": only then does it wait for the practice read.
    const [result, practice, pass] = await Promise.all([
      fetchAccessEntitlements(supabase as never, userId),
      hasAnyPractice(supabase, userId),
      readPass(supabase, userId),
    ]);
    hasPractice = practice;
    if (result.error) {
      if (isFutureIssuedJwtError(result.error)) {
        captureServerException(new Error("Access verification failed"), {
          route: "/dashboard", route_type: "render", stage: "entitlement",
          storage_provider: "supabase", error_code: "PGRST303", user_id: userId,
        });
        return <AccessReadRecovery retryPath="/dashboard" />;
      }
      throw result.error;
    }
    entitlements = result.rows as typeof entitlements;
    // A parent-pay practice pass opens banks here too; offers and plan cards below read only real entitlements.
    const viewing = pass ? [...entitlements, pass] : entitlements;
    accessibleBanks = getAvailableBanks().filter(({ slug }) => hasBankAccess(slug, viewing)).map(({ slug }) => slug);
  }

  const banks = getAvailableBanks();
  const now = new Date();
  // All Access, Lifetime, an All Access exam pass and complimentary all-bank grants already include every new bank.
  const allAccess = banks.length > 0 && accessibleBanks.length === banks.length;
  const grants = (row: AccessEntitlement) => banks.some(({ slug }) => hasBankAccess(slug, [row], now));
  // Only a current Stripe subscription can be monthly; Lifetime and exam passes have nothing to switch.
  const oneTime = entitlements.some((row) => (row.productId === "lifetime_all_access" || row.productId === "exam_pass_banks" || row.productId === "exam_pass_all") && grants(row));
  const announcements = typeof userId === "string" ? {
    userId,
    candidates: announcementCandidates({ banks, accessible: accessibleBanks, allAccess, now, pepper: helperConfigured() }),
    boards: allAccess ? [] : [...new Set(accessibleBanks.map(qualificationIdOfSlug))],
    annualCheck: !oneTime && entitlements.some((row) => row.source === "stripe" && grants(row)),
  } : undefined;
  return <DashboardContent authenticated={typeof userId === "string"} accessibleBanks={accessibleBanks} availableBanks={banks} newBanks={newBankSlugs({ banks, now })} announcements={announcements} practice={typeof userId === "string" && hasPractice ? dashboardPractice(userId, accessibleBanks) : undefined} />;
}
