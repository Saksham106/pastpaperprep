import "server-only";
import { loadPracticePreferences, loadPracticeRows, loadPracticeRowsOrThrow, type PracticeReader, type PreferencesReader } from "@/lib/practice-progress-server";
import { weekGradesFrom } from "@/lib/parent-updates";
import type { ParentUpdatesDeps } from "@/lib/parent-updates-job";
import { loadPracticeResults } from "@/lib/practice-results-server";
import type { createAdminClient } from "@/lib/supabase/admin";
import { sendTransactionalEmail, type EmailPayload, type transactionalEmailConfig } from "@/lib/transactional-email";

type Admin = ReturnType<typeof createAdminClient>;

const CANONICAL = "https://pastpaperprep.com";
/** Links in parent emails: production, or a local dev host when testing locally. */
export function parentSiteUrl(value = process.env.NEXT_PUBLIC_SITE_URL): string {
  return value && /^http:\/\/(127\.0\.0\.1|localhost)(:\d{2,5})?$/.test(value) ? value : CANONICAL;
}

/** A retried claim is considered stuck after this long and is resent with its frozen payload. */
const STALE_CLAIM_MS = 30 * 60_000;

function storedPayload(value: unknown): EmailPayload {
  const stored = value as Record<string, unknown> | null;
  if (!stored || typeof stored.to !== "string" || typeof stored.subject !== "string" || typeof stored.text !== "string" || typeof stored.html !== "string") {
    throw new Error("Stored parent update payload is malformed");
  }
  const headers = stored.headers && typeof stored.headers === "object" && !Array.isArray(stored.headers) ? stored.headers as Record<string, string> : undefined;
  return { to: stored.to, subject: stored.subject, text: stored.text, html: stored.html, ...(headers ? { headers } : {}) };
}

export function liveParentUpdatesDeps(admin: Admin, emailConfig: ReturnType<typeof transactionalEmailConfig>): ParentUpdatesDeps {
  return {
    async listActive(limit) {
      const { data, error } = await admin.from("parent_updates")
        .select("user_id, parent_email, display_name, time_zone, unsubscribe_token, empty_weeks, quiet_week").eq("status", "active").limit(limit);
      if (error) throw error;
      return data ?? [];
    },
    // First reveals plus graded revisits, like /progress: each question counts once a week. A failed first read throws.
    async practiceRows(userId) {
      const [first, revisits] = await Promise.all([
        loadPracticeRowsOrThrow(admin as unknown as PracticeReader, userId),
        loadPracticeRows(admin as unknown as PracticeReader, userId, "practice_results"),
      ]);
      return [...first, ...(revisits ?? [])];
    },
    async streaksOn(userId) {
      const preferences = await loadPracticePreferences(admin as unknown as PreferencesReader, userId);
      return preferences.available && preferences.streaksOn;
    },
    // Questions graded this week (self or Pepper): how it went, and revisits count as practice. The read starts a day early so time zones ahead of UTC keep their Monday.
    async grades(userId, weekStart, timeZone) {
      const since = new Date(Date.parse(`${weekStart}T00:00:00Z`) - 86_400_000).toISOString();
      const results = await loadPracticeResults(admin, userId, { since });
      return results ? weekGradesFrom(results, { weekStart, timeZone }) : null;
    },
    async claim(userId, weekStart, payload) {
      const inserted = await admin.from("parent_update_sends").insert({ user_id: userId, week_start: weekStart, payload }).select("payload");
      if (!inserted.error && inserted.data?.length === 1) return storedPayload(inserted.data[0].payload);
      if (inserted.error && inserted.error.code !== "23505") throw inserted.error;
      // Already claimed: retry only a send that has been stuck in "sending" for a while.
      const existing = await admin.from("parent_update_sends").select("status, claimed_at, payload").eq("user_id", userId).eq("week_start", weekStart).maybeSingle();
      if (existing.error) throw existing.error;
      if (!existing.data || existing.data.status !== "sending" || Date.parse(existing.data.claimed_at) > Date.now() - STALE_CLAIM_MS) return null;
      const retaken = await admin.from("parent_update_sends").update({ claimed_at: new Date().toISOString() })
        .eq("user_id", userId).eq("week_start", weekStart).eq("status", "sending").eq("claimed_at", existing.data.claimed_at).select("payload");
      if (retaken.error) throw retaken.error;
      return retaken.data?.length === 1 ? storedPayload(retaken.data[0].payload) : null;
    },
    async finish(userId, weekStart, status) {
      const { error } = await admin.from("parent_update_sends").update({ status, finished_at: new Date().toISOString() })
        .eq("user_id", userId).eq("week_start", weekStart).eq("status", "sending");
      if (error) throw error;
    },
    async setEmptyWeeks(userId, emptyWeeks, pause, weekStart) {
      const { error } = await admin.from("parent_updates")
        .update({ empty_weeks: Math.min(emptyWeeks, 52), quiet_week: weekStart, ...(pause ? { status: "paused", stopped_by: "system", stopped_at: new Date().toISOString() } : {}), updated_at: new Date().toISOString() })
        .eq("user_id", userId).eq("status", "active");
      if (error) throw error;
    },
    async stillWanted(userId, parentEmail) {
      const { data, error } = await admin.rpc("parent_update_still_wanted", { p_user_id: userId, p_parent_email: parentEmail });
      if (error) throw error;
      return data === true;
    },
    async send(message) {
      if (!emailConfig) return { ok: false, outcome: "rejected" };
      return sendTransactionalEmail(message, emailConfig);
    },
  };
}
