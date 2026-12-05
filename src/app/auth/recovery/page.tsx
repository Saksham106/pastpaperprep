import Link from "next/link";
import { ConfirmationForm } from "@/app/auth/confirmation-form";
import { AuthStage } from "@/components/AuthStage";

export const metadata = { title: "Reset password" };

function validTokenHash(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9_-]{32,256}$/.test(value);
}

export default async function RecoveryPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const tokenHash = Array.isArray(params.token_hash) ? params.token_hash[0] : params.token_hash;

  return (
    <AuthStage>
      <section className="auth-page shell">
        <div className="auth-card auth-card-compact auth-calm">
          <h1>Set a new password</h1>
          {validTokenHash(tokenHash) ? (
            <>
              <p>Press continue when you’re ready. This step stops email scanners using your link first.</p>
              <ConfirmationForm className="auth-form">
                <input type="hidden" name="token_hash" value={tokenHash} />
                <input type="hidden" name="type" value="recovery" />
                <input type="hidden" name="next" value="/account/password" />
                <button className="button primary" type="submit">Continue</button>
              </ConfirmationForm>
            </>
          ) : (
            <>
              <p>This reset link is incomplete or has expired.</p>
              <Link prefetch={false} className="button primary" href="/login">Request a new reset link</Link>
            </>
          )}
        </div>
      </section>
    </AuthStage>
  );
}
