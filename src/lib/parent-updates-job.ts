import { buildWeeklyEmail, dueWeek, EMPTY_WEEKS_BEFORE_PAUSE, summariseWeek, type WeekGrades } from "@/lib/parent-updates";
import type { PracticeRow } from "@/lib/practice-progress";
import type { EmailMessage, EmailPayload, EmailResult } from "@/lib/transactional-email";

/**
 * The weekly parent-update run. All I/O is injected. A dry run reads and reports, writing nothing.
 * A real run claims (student, week) before sending, so overlapping runs or retries never send twice;
 * a claim left "sending" (timeout) is retried with the frozen payload under the same idempotency key.
 */

export type ActiveUpdate = { user_id: string; parent_email: string; display_name: string; time_zone: string; unsubscribe_token: string; empty_weeks: number };

export type ParentUpdatesDeps = {
  listActive(limit: number): Promise<ActiveUpdate[]>;
  practiceRows(userId: string): Promise<PracticeRow[] | null>;
  streaksOn(userId: string): Promise<boolean>;
  /** Self-grades and Pepper marks for the week, once practice-results provides them; null otherwise. */
  grades(userId: string, weekStart: string, timeZone: string): Promise<WeekGrades | null>;
  claim(userId: string, weekStart: string, payload: EmailPayload): Promise<EmailPayload | null>;
  finish(userId: string, weekStart: string, status: "sent" | "failed"): Promise<void>;
  /** Records the quiet-week count; pause=true stops the email until the student turns it back on. */
  setEmptyWeeks(userId: string, emptyWeeks: number, pause: boolean): Promise<void>;
  send(message: EmailMessage): Promise<EmailResult>;
};

export type ParentUpdateOutcome = "not_due" | "would_send" | "sent" | "already_sent" | "send_failed" | "send_outcome_unknown" | "paused" | "lookup_failed";
export type ParentUpdatesRunResult = { dryRun: boolean; scanned: number; counts: Partial<Record<ParentUpdateOutcome, number>> };

/** About 380 free accounts today; far more active parent updates in one run means something is wrong. */
export const MAX_PARENT_UPDATES_PER_RUN = 500;

export async function runParentUpdates(deps: ParentUpdatesDeps, options: { now: Date; dryRun: boolean; siteUrl: string }): Promise<ParentUpdatesRunResult> {
  const active = await deps.listActive(MAX_PARENT_UPDATES_PER_RUN + 1);
  if (active.length > MAX_PARENT_UPDATES_PER_RUN) throw new Error("Parent update run exceeds its safety cap");
  const counts: ParentUpdatesRunResult["counts"] = {};
  const count = (outcome: ParentUpdateOutcome) => { counts[outcome] = (counts[outcome] ?? 0) + 1; };

  for (const update of active) {
    try {
      const week = dueWeek(options.now, update.time_zone);
      if (!week.due) { count("not_due"); continue; }
      const [rows, streaksOn, grades] = await Promise.all([
        deps.practiceRows(update.user_id), deps.streaksOn(update.user_id), deps.grades(update.user_id, week.weekStart, update.time_zone).catch(() => null),
      ]);
      if (!rows) { count("lookup_failed"); continue; }
      const summary = summariseWeek(rows, { weekStart: week.weekStart, timeZone: update.time_zone, now: options.now, streaksOn, grades });
      const emptyWeeks = summary.practised ? 0 : update.empty_weeks + 1;
      if (emptyWeeks >= EMPTY_WEEKS_BEFORE_PAUSE) {
        if (!options.dryRun) await deps.setEmptyWeeks(update.user_id, emptyWeeks, true);
        count("paused");
        continue;
      }
      const token = encodeURIComponent(update.unsubscribe_token);
      const email = buildWeeklyEmail({
        to: update.parent_email,
        name: update.display_name,
        weekStart: week.weekStart,
        summary,
        unsubscribeUrl: `${options.siteUrl}/parent-updates/stop/${token}`,
        oneClickUrl: `${options.siteUrl}/api/parent-updates/unsubscribe?t=${token}`,
      });
      if (options.dryRun) { count("would_send"); continue; }

      const payload = await deps.claim(update.user_id, week.weekStart, email);
      if (!payload) { count("already_sent"); continue; }
      // A retried claim must still go to the address on file now (the parent may have been changed or stopped).
      if (payload.to.toLowerCase() !== update.parent_email.toLowerCase()) { await deps.finish(update.user_id, week.weekStart, "failed"); count("send_failed"); continue; }
      const result = await deps.send({ ...payload, idempotencyKey: `parent-update-${update.user_id}-${week.weekStart}` });
      if (result.ok) {
        await deps.finish(update.user_id, week.weekStart, "sent");
        if (emptyWeeks !== update.empty_weeks) await deps.setEmptyWeeks(update.user_id, emptyWeeks, false);
        count("sent");
      } else if (result.outcome === "rejected") {
        await deps.finish(update.user_id, week.weekStart, "failed");
        count("send_failed");
      } else {
        // Left "sending": the next run retries the identical payload under the same key.
        count("send_outcome_unknown");
      }
    } catch {
      count("lookup_failed");
    }
  }
  return { dryRun: options.dryRun, scanned: active.length, counts };
}
