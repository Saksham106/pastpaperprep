import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCustomerReferralSummary } from "@/lib/customer-referrals";
import { ReferralOverview } from "./ReferralOverview";
import { AccountPageHeader } from "@/components/AccountPageHeader";

export const metadata = { title: "Referrals" };

export default async function ReferralsPage() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims?.sub) redirect("/login?next=/account/referrals");
  const summary = await getCustomerReferralSummary(data.claims.sub, supabase);

  if (!summary) {
    return (
      <section className="account-section-page">
        <AccountPageHeader title="Referrals" lede="Customer referrals are not available for this account. Partner referrals have separate terms." />
      </section>
    );
  }

  return <ReferralOverview summary={summary} />;
}
