import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PRIVATE_ROBOTS } from "@/lib/seo";
import { createClient } from "@/lib/supabase/server";
import { AccountSettingsNav } from "@/components/AccountSettingsNav";
import { PaymentFailedNotice } from "@/components/PaymentFailedNotice";

export const metadata: Metadata = { title: "Your progress", robots: PRIVATE_ROBOTS };

export default async function ProgressLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims?.sub) redirect("/login?next=/progress");

  return (
    <div className="account-settings-layout" data-section="progress">
      <AccountSettingsNav email={typeof data.claims.email === "string" ? data.claims.email : null} />
      <div className="account-settings-content"><PaymentFailedNotice placement="account" />{children}</div>
    </div>
  );
}
