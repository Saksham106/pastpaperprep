import { DashboardContent } from "@/components/DashboardContent";
import { dashboardPractice, dashboardSubjectLines } from "@/lib/dashboard-practice";
import { hasAnyPractice } from "@/lib/practice-progress-server";
import { hasBankAccess } from "@/lib/access";
import { getAvailableBanks, type BankSlug } from "@/lib/banks";
import { AccessReadRecovery } from "@/components/AccessReadRecovery";
import { isFutureIssuedJwtError } from "@/lib/access-recovery";
import { captureServerException } from "@/lib/server-error-tracking";
import { fetchAccessEntitlements } from "@/lib/custom-bundle-access";
import { readPass } from "@/lib/parent-access-pass";
import type { AccessEntitlement } from "@/lib/access";
import type { PricingEntitlementRow } from "@/lib/pricing-account";
import { createClient } from "@/lib/supabase/server";
import { announcementCandidates, boardsOfBanks, newBankSlugs, studiedBanks } from "@/lib/announcements";
import { helperConfigured } from "@/lib/helper/config";
import { HomeContent, type HomeSubject } from "@/components/HomeContent";
import { subjectGroups } from "@/components/CourseCards";
import type { CourseTone } from "@/components/CourseIcon";
import { bankEntryHref, freeQuestionYears, hasFreeTier } from "@/lib/access";
import { notesHrefForBank } from "@/lib/course-notes/visibility";
import { shellPlanEditable } from "@/lib/shell-plan";
import { displayName, isAmbassador, recentBanks, shellStateFor, type ShellState } from "@/lib/shell-subjects";
import { yearRangeLabel } from "@/lib/upgrade-copy";

export const metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const userId = claimsData?.claims?.sub;
  let accessibleBanks: BankSlug[] = [];
  let entitlements: (AccessEntitlement & { source?: unknown })[] = [];

  let hasPractice = false;
  let studied: string[] = [];
  let shell: ShellState | null = null;

  if (typeof userId === "string") {
    // One row is enough to know whether the strip opens on "Continue": only then does it wait for the practice read.
    const [result, practice, pass, recent, ambassador] = await Promise.all([
      fetchAccessEntitlements(supabase as never, userId),
      hasAnyPractice(supabase, userId),
      readPass(supabase, userId),
      recentBanks(supabase, userId),
      isAmbassador(supabase),
    ]);
    hasPractice = practice;
    studied = recent;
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
    shell = shellStateFor({ recent, entitlements, pass, available: getAvailableBanks(), name: displayName(claimsData?.claims), planEditable: shellPlanEditable(result.rows as PricingEntitlementRow[]), pepper: helperConfigured(), ambassador });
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
    candidates: announcementCandidates({ banks, accessible: accessibleBanks, allAccess, now, pepper: helperConfigured(), studied }),
    // Boards they practise or picked; unknown (no practice, All Access) falls back to the board they last chose in the browser.
    boards: boardsOfBanks(studiedBanks({ studied, accessible: accessibleBanks, allAccess, live: new Set<string>(banks.map(({ slug }) => slug)) })),
    annualCheck: !oneTime && entitlements.some((row) => row.source === "stripe" && grants(row)),
  } : undefined;
  const practiceStrip = typeof userId === "string" && hasPractice ? dashboardPractice(userId, accessibleBanks) : undefined;
  if (announcements && shell) {
    const tones: Record<string, CourseTone> = Object.fromEntries(subjectGroups(banks).flatMap((group) => group.banks.map((bank) => [bank.slug, group.tone])));
    const subjects = shell.subjects.map((subject): HomeSubject => {
      const bank = banks.find(({ slug }) => slug === subject.slug)!;
      const included = accessibleBanks.includes(subject.slug);
      const free = hasFreeTier(subject.slug);
      const freeYears = freeQuestionYears(subject.slug) ?? [];
      return {
        ...subject,
        status: included ? bank.years.replace("-", "–") : free && freeYears.length ? `Free: ${yearRangeLabel(freeYears)}` : "Not in your plan",
        topicsHref: included || !free ? `/banks/${subject.slug}` : bankEntryHref(subject.slug),
        notesHref: notesHrefForBank(subject.slug),
      };
    });
    // Practised subjects in the plan swap their years for the last topic and when; free subjects keep their free years.
    const lines = hasPractice ? dashboardSubjectLines(userId as string, subjects.filter((subject) => accessibleBanks.includes(subject.slug)).map((subject) => subject.slug)) : undefined;
    return <HomeContent subjects={subjects} shell={shell} accessibleBanks={accessibleBanks} availableBanks={banks} newBanks={newBankSlugs({ banks, now })} announcements={announcements} tones={tones} practice={practiceStrip} lines={lines} />;
  }
  return <DashboardContent authenticated={typeof userId === "string"} accessibleBanks={accessibleBanks} availableBanks={banks} newBanks={newBankSlugs({ banks, now })} announcements={announcements} practice={practiceStrip} />;
}
