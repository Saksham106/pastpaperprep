import { safeFailureCode } from "@/lib/safe-failure-code";
import { serverLog, type LogAttributes } from "@/lib/server-logs";

/** Outcomes that mean a person who should have been handled wasn't. Any of them makes the run an error. */
const FAILURE_OUTCOMES = new Set(["lookup_failed", "send_failed", "send_outcome_unknown", "recipient_changed"]);

/**
 * One `cron_run` line in PostHog Logs per scheduled run, so a job that quietly fails every person it
 * looks at shows up as an error instead of a 200 that only Vercel's short-lived logs ever saw.
 */
export function logCronRun(job: string, result: { dryRun: boolean; scanned: number; counts: Partial<Record<string, number>> }, failureCodes: readonly string[] = []) {
  const attributes: LogAttributes = { job, dry_run: result.dryRun, scanned: result.scanned };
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
  serverLog("error", "cron_run", { job, crashed: true, failure_codes: safeFailureCode(error) });
}
