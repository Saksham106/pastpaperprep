import { safeFailureCode } from "@/lib/safe-failure-code";
import { serverLog, type LogAttributes } from "@/lib/server-logs";

/** Outcomes that mean a person who should have been handled wasn't. Any of them makes the run an error. */
const FAILURE_OUTCOMES = new Set(["lookup_failed", "send_failed", "send_outcome_unknown", "recipient_changed", "payload_changed"]);

/** Setup problems that stop a run before it looks at anyone. Fixed strings only: nothing from an error. */
export type CronPreflightReason = "billing_unavailable" | "undo_unavailable" | "email_not_configured";

/*
 * Every authorised call to a cron route writes exactly one `cron_run` line to PostHog Logs, with a
 * status: off | preflight_failed | dry_run | ran | crashed. A scheduled run with no line at all then
 * means the schedule itself didn't fire (or the route never got that far), which the daily check alarms on.
 */

/** The job is switched off by its mode env var: expected, not an error. */
export function logCronOff(job: string) {
  serverLog("info", "cron_run", { job, status: "off" });
}

/** The job is meant to run but its setup is missing, so it stopped before looking at anyone. */
export function logCronPreflightFailed(job: string, reason: CronPreflightReason) {
  serverLog("error", "cron_run", { job, status: "preflight_failed", reason });
}

/** A finished run: counts per outcome, and an error when anyone who should have been handled wasn't. */
export function logCronRun(job: string, result: { dryRun: boolean; scanned: number; counts: Partial<Record<string, number>> }, failureCodes: readonly string[] = []) {
  const attributes: LogAttributes = { job, status: result.dryRun ? "dry_run" : "ran", dry_run: result.dryRun, scanned: result.scanned };
  let failed = 0;
  for (const [outcome, count] of Object.entries(result.counts)) {
    if (!count) continue;
    attributes[`n_${outcome}`] = count;
    if (FAILURE_OUTCOMES.has(outcome)) failed += count;
  }
  attributes.failed = failed;
  if (failureCodes.length) attributes.failure_codes = [...new Set(failureCodes)].sort().join(",");
  serverLog(failed > 0 ? "error" : "info", "cron_run", attributes);
}

/** The whole run threw before it could judge anyone. */
export function logCronCrash(job: string, error: unknown) {
  serverLog("error", "cron_run", { job, status: "crashed", crashed: true, failure_codes: safeFailureCode(error) });
}
