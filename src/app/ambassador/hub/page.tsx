import { randomBytes } from "node:crypto";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getAvailableBanks } from "@/lib/banks";
import { parseAmbassadorHub } from "@/lib/ambassador-hub";
import { ambassadorFriendDiscountIntervals } from "@/lib/ambassador-friend-discount";
import { PRIVATE_ROBOTS } from "@/lib/seo";
import { createClient } from "@/lib/supabase/server";
import { AmbassadorHub } from "./AmbassadorHub";
import s from "./hub.module.css";

export const metadata: Metadata = { title: "Ambassador hub", robots: PRIVATE_ROBOTS };

export default async function AmbassadorHubPage() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims?.sub) redirect("/login?next=/ambassador/hub");

  // Make sure the referral link exists (the same RPC /account/referrals uses; a no-op once it does).
  await supabase.rpc("ensure_customer_referral_link", { p_code: `c_${randomBytes(12).toString("hex")}` });
  const { data: raw, error } = await supabase.rpc("my_ambassador_hub");
  const hub = error ? null : parseAmbassadorHub(raw);

  if (!hub) {
    return (
      <section className={s.page}>
        <div className={s.notYet}>
          <p className={s.eyebrow}>Ambassador hub</p>
          <h1 className={s.title}>{error ? "Your hub couldn’t load" : "For PastPaperPrep ambassadors"}</h1>
          <p>{error ? "Try again in a moment." : "This is where ambassadors track points, missions and friends who joined."}</p>
          {error ? null : <Link className="button primary" href="/ambassador">About the programme</Link>}
        </div>
      </section>
    );
  }

  const subjects = getAvailableBanks().map((bank) => bank.shortName);
  return <AmbassadorHub hub={hub} subjects={[...new Set(subjects)]} discount={ambassadorFriendDiscountIntervals(process.env)} />;
}
