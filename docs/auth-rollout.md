# Email-code, Google and Microsoft auth rollout

## Provider readiness

The production project `wrigscheuwsooyvayclz` has email confirmation and Google enabled. Its email OTP policy was read back as **8 digits / 3,600 seconds**. Those settings were not changed.

An interim version of `supabase/templates/confirm-sign-up.html` and `magic-link.html` was installed with owner authorization before the app shipped code entry; it added a conditional "if your sign-in screen offers code entry" sentence. The repository templates drop that sentence and must be pushed to Supabase (owner approval) after the app deploy. Subjects stay unchanged.

The emails preserve the existing scanner-safe `.RedirectTo` + `.TokenHash` link and token type, and also expose `.Token` in the preheader and a tap-to-select box. Code fallback cannot recover mail that never reaches the recipient.

## Application gate

Keep the PR open and auto-merge off until approved. Before an approved deployment, require the final exact-head test/lint/type/build/privacy gates, independent auth/UI review, and CI/preview readback. Preserve POST-only email confirmation and its 303 response, safe internal return paths and the pinned password-recovery destination.

Do not count a Google chooser or enabled-provider toggle as a completed login. A live QA pass must establish the session and land on the intended safe path using an approved owned identity without replacing the owner's unrelated session. Preview OAuth needs its callback and PKCE cookies on the same approved origin; canonical `NEXT_PUBLIC_SITE_URL` alone does not prove preview roundtrip behavior. Do not widen redirect allowlists or enable experimental SDK redirect augmentation merely to make a preview pass.

## Operational safeguards

- Inspect current template bodies and OTP policy before changing them again; preserve source/hash readback and rollback copies in private operator evidence.
- Preserve synchronous client guards and one shared check-email operation boundary across code verification, resend and recipient switches.
- Treat successful token/session establishment as separate from best-effort referral/analytics work; ancillary failures must not require replaying a consumed OTP.
- Log only opaque attempt IDs, fixed phases/outcomes and allowlisted provider codes. New phases must be accepted by the downstream exception sink too.
- Typed-code signup conversion uses the provider's confirmation-token verification boundary rather than a client form label. Supabase supports token-family aliases: invite confirmation codes can satisfy signup verification, and recovery codes can satisfy the combined email fallback. Do not describe these as strictly isolated provider flows. The existing Google first-signup classifier remains a two-minute provider-timestamp heuristic with stable event-key deduplication, not a new authoritative event ledger.
- Explicit Google flows carry their own PKCE flow ID. Legacy callbacks and recovery starts retain their existing latest-verifier behavior; this is not a claim that all concurrent recovery starts are isolated.

## Signing keys

`src/lib/supabase/signing-keys.json` holds the production project's **public** signing keys, copied from `<project URL>/auth/v1/.well-known/jwks.json`. The proxy and server client check sessions against it without downloading anything. A key id that isn't in the file is downloaded as before, and other Supabase projects ignore the file. Never add a key with a private `d` field.

- **Planned rotation:** create the standby key in Supabase, add its public key to the file and deploy, then rotate. If the file is late, sign-in still works; only the speed-up is lost. Once Supabase shows the old key as revoked, remove it from the file.
- **Leaked or revoked key:** rotate and revoke it in Supabase, and at the same time remove it from the file and deploy. **Until that deploy is live, our own session checks still accept tokens signed with the revoked key**; without the file they would stop within about 10 minutes. Afterwards, don't roll back to a deployment that still ships the key.

## Microsoft sign-in

"Continue with Microsoft" uses Supabase's `azure` provider with the `email` scope, the same PKCE callback as Google (`provider=microsoft` on `/auth/callback`), and `/login?error=microsoft` on failure. The button sends students straight to Supabase's `/authorize`, so **enable the provider before the code reaches production**. If Azure is off, Supabase rejects the request at `/authorize` before our callback runs. The student is left on a bare Supabase error page, and `/login?error=microsoft` never shows. If Azure is ever disabled, hide or revert the Microsoft button in the same release. Errors after Microsoft's consent screen (cancelled consent, an expired secret) do return through the callback to `/login?error=microsoft`.

Setup (Microsoft Entra admin center → App registrations):

1. New registration, name `PastPaperPrep`, account type **any organizational directory and personal Microsoft accounts** (Supabase's default `common` tenant). Redirect URI: Web, `https://wrigscheuwsooyvayclz.supabase.co/auth/v1/callback`.
2. Manifest: `optionalClaims.idToken` = `email` + `xms_edov`, `optionalClaims.accessToken` = `xms_edov` (lets Supabase tell verified emails apart).
3. Certificates & secrets → new client secret (24 months; diary the rotation, an expired secret breaks sign-in). Copy the **Value**, not the Secret ID.
4. Supabase → Authentication → Sign In / Providers → Azure: enable, paste the Application (client) ID and the secret Value, leave Azure Tenant URL empty.

School accounts: tenants that only allow consent to apps from verified publishers will block the app until it has Microsoft publisher verification (needs a Microsoft AI Cloud Partner Program ID and a verified domain). Students on those tenants still have email sign-in.
