import Link from "next/link";
import { signOut } from "@/app/auth/actions";
import { AccountPageHeader } from "@/components/AccountPageHeader";
import { ThemeToggle } from "@/components/ThemeToggle";

/** Settings: email, appearance, password and sign-out in one list. */
export function AccountSettingsContent({ email }: { email: string | null }) {
  return (
    <section className="account-section-page account-settings-page">
      <AccountPageHeader title="Settings" />
      <div className="account-settings-group">
        {email ? (
          <div className="account-setting-row">
            <div><strong>Email</strong><span className="account-setting-value">{email}</span></div>
          </div>
        ) : null}
        <section className="account-setting-row account-appearance-row" role="group" aria-label="Appearance">
          <div><strong>Appearance</strong><span>Light or dark mode.</span></div>
          <ThemeToggle showLabel />
        </section>
        <div className="account-setting-row">
          <div><strong>Password</strong><span>Add or change the password you sign in with.</span></div>
          <Link className="button secondary" href="/account/password">Password settings</Link>
        </div>
        <div className="account-setting-row">
          <div><strong>Sign out</strong><span>End your session on this device.</span></div>
          <form action={signOut}><button className="button secondary" type="submit">Sign out</button></form>
        </div>
      </div>
    </section>
  );
}
