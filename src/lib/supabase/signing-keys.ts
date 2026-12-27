import type { SupabaseClient } from "@supabase/supabase-js";
import shipped from "@/lib/supabase/signing-keys.json";

/**
 * Checks sessions against the project's public signing key shipped in signing-keys.json, so a
 * cold or idle server doesn't hold the request while it downloads that key from us-east-1.
 * Everything else in getClaims() is the library's: expiry, refresh, signature check, and the
 * download for a key id we don't ship (a rotated key). Another Supabase project (preview, local)
 * never sees this key. Revoking a key needs a deploy: see "Signing keys" in docs/auth-rollout.md.
 */
export function withShippedSigningKeys<Client extends Pick<SupabaseClient, "auth">>(client: Client, supabaseUrl: string): Client {
  if (new URL(supabaseUrl).origin !== shipped.projectUrl) return client;
  const getClaims = client.auth.getClaims.bind(client.auth);
  client.auth.getClaims = (jwt, options) => getClaims(jwt, { jwks: { keys: shipped.keys }, ...options });
  return client;
}
