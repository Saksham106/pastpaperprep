import Link from "next/link";
import { redirect } from "next/navigation";
import { PasswordSettingsForm } from "@/components/PasswordSettingsForm";
import { createClient } from "@/lib/supabase/server";
import { AuthStage } from "@/components/AuthStage";

export const metadata = { title: "Set your password" };

export default async function PasswordPage({
  searchParams,
}: {
  searchParams?: Promise<{ invited?: string }>;
}) {
  const params = await searchParams;
  const invited = params?.invited === "1";
  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();

  if (!claimsData?.claims?.sub) {
    redirect("/login?next=/account/password");
  }

  return (
    <AuthStage>
      <section className="auth-page shell">
        <div className="auth-card auth-calm">
          <h1>{invited ? "Finish your account" : "Set your password"}</h1>
          <p>{invited
            ? "Create a password to sign in with next time."
            : "Email-link sign-in keeps working after you save one."}</p>
          <PasswordSettingsForm />
          <p className="auth-fine-print"><Link href="/account/security">Back to settings</Link></p>
        </div>
      </section>
    </AuthStage>
  );
}
