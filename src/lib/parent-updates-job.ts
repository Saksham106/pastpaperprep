import { buildWeeklyEmail, dueWeek, EMPTY_WEEKS_BEFORE_PAUSE, summariseWeek, type WeekGrades } from "@/lib/parent-updates";
import type { PracticeRow } from "@/lib/practice-progress";
import { safeFailureCode } from "@/lib/safe-failure-code";
import type { EmailMessage, EmailPayload, EmailResult } from "@/lib/transactional-email";

/**
 * The weekly parent-update run. All I/O is injected. A dry run reads and reports, writing nothing.
 * A real run claims (student, week) before sending, so overlapping runs or retries never send twice;
 * a claim left "sending" (timeout) is retried with the frozen payload under the same idempotency key.
 */

export type ActiveUpdate = {
  user_id: string; parent_email: string; display_name: string; time_zone: string; unsubscribe_token: string; empty_weeks: number;
  /** The week empty_weeks last counted (YYYY-MM-DD), so the two Monday runs count a quiet week once. */
  quiet_week: string | null;
};

export type ParentUpdatesDeps = {
  listActive(limit: number): Promise<ActiveUpdate[]>;
  /** Throws the database error when the read fails, so the run can log its code. */
  practiceRows(userId: string): Promise<PracticeRow[]>;
  streaksOn(userId: string): Promise<boolean>;
  /** Questions graded this week (self or Pepper); null when none or the read failed. */
  grades(userId: string, weekStart: string, timeZone: string): Promise<WeekGrades | null>;
  claim(userId: string, weekStart: string, payload: EmailPayload): Promise<EmailPayload | null>;
  finish(userId: string, weekStart: string, status: "sent" | "failed"): Promise<void>;
  /** Records the quiet-week count for weekStart; pause=true stops the email until the student turns it back on. */
  setEmptyWeeks(userId: string, emptyWeeks: number, pause: boolean, weekStart: string): Promise<void>;
  /** Read right before sending: still on, still this address, and the parent hasn't unsubscribed. */
  stillWanted(userId: string, parentEmail: string): Promise<boolean>;
  send(message: EmailMessage): Promise<EmailResult>;
};

export type ParentUpdateOutcome = "not_due" | "would_send" | "sent" | "already_sent" | "send_failed" | "send_outcome_unknown" | "paused" | "stopped_before_send" | "lookup_failed";
export type ParentUpdatesRunResult = {
  dryRun: boolean; scanned: number; counts: Partial<Record<ParentUpdateOutcome, number>>;
  /** One safe code (SQLSTATE, PostgREST, or "other") per lookup_failed, for the cron_run log. Never error text. */
  failures: string[];
};

/** About 380 free accounts today; far more active parent updates in one run means something is wrong. */
export const MAX_PARENT_UPDATES_PER_RUN = 500;

export async function runParentUpdates(deps: ParentUpdatesDeps, options: { now: Date; dryRun: boolean; siteUrl: string }): Promise<ParentUpdatesRunResult> {
  const active = await deps.listActive(MAX_PARENT_UPDATES_PER_RUN + 1);
  if (active.length > MAX_PARENT_UPDATES_PER_RUN) throw new Error("Parent update run exceeds its safety cap");
  const counts: ParentUpdatesRunResult["counts"] = {};
  const count = (outcome: ParentUpdateOutcome) => { counts[outcome] = (counts[outcome] ?? 0) + 1; };
  const failures: string[] = [];

  for (const update of active) {
    try {
      const week = dueWeek(options.now, update.time_zone);
      if (!week.due) { count("not_due"); continue; }
      const [rows, streaksOn, grades] = await Promise.all([
        deps.practiceRows(update.user_id), deps.streaksOn(update.user_id), deps.grades(update.user_id, week.weekStart, update.time_zone).catch(() => null),
      ]);
      const summary = summariseWeek(rows, { weekStart: week.weekStart, timeZone: update.time_zone, now: options.now, streaksOn, grades });
      // The evening run sees the count the morning run already wrote for this week: don't add it again.
      const counted = update.quiet_week === week.weekStart;
      const emptyWeeks = summary.practised ? 0 : counted ? update.empty_weeks : update.empty_weeks + 1;
      if (emptyWeeks >= EMPTY_WEEKS_BEFORE_PAUSE && !counted) {
        if (!options.dryRun) await deps.setEmptyWeeks(update.user_id, emptyWeeks, true, week.weekStart);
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
      // The list was read at the start of the run (and a retried claim may be days old): ask again now.
      if (!await deps.stillWanted(update.user_id, payload.to)) { await deps.finish(update.user_id, week.weekStart, "failed"); count("stopped_before_send"); continue; }
      const result = await deps.send({ ...payload, idempotencyKey: `parent-update-${update.user_id}-${week.weekStart}` });
      if (result.ok) {
        await deps.finish(update.user_id, week.weekStart, "sent");
        if (emptyWeeks !== update.empty_weeks || !counted) await deps.setEmptyWeeks(update.user_id, emptyWeeks, false, week.weekStart);
        count("sent");
      } else if (result.outcome === "rejected") {
        await deps.finish(update.user_id, week.weekStart, "failed");
        count("send_failed");
      } else {
        // Left "sending": the next run retries the identical payload under the same key.
        count("send_outcome_unknown");
      }
    } catch (error) {
      count("lookup_failed");
      failures.push(safeFailureCode(error));
    }
  }
  return { dryRun: options.dryRun, scanned: active.length, counts, failures };
}
