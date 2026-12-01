import type { createClient } from "@/lib/supabase/browser";

export type BrowserSupabase = ReturnType<typeof createClient>;

let client: Promise<BrowserSupabase> | null = null;

/**
 * The browser Supabase client, loaded on first use. Site-wide components (header, analytics,
 * payment notice) only touch it inside effects, so keeping @supabase/ssr out of every page's
 * first scripts (~65 KB compressed) lets pages hydrate sooner (2026-12-01 field audit). The
 * client itself is a singleton (createBrowserClient), so every caller shares one.
 */
export function loadBrowserSupabase(): Promise<BrowserSupabase> {
  client ??= import("@/lib/supabase/browser").then((module) => module.createClient());
  void client.catch(() => { client = null; });
  return client;
}
