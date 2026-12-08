import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { parentUpdatesMode } from "@/lib/parent-updates";
import { logCronCrash, logCronOff, logCronPreflightFailed, logCronRun } from "@/lib/cron-run-log";
import { runParentUpdates } from "@/lib/parent-updates-job";
import { liveParentUpdatesDeps, parentSiteUrl } from "@/lib/parent-updates-server";
import { createAdminClient } from "@/lib/supabase/admin";
import { transactionalEmailConfig } from "@/lib/transactional-email";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const NO_STORE = { "Cache-Control": "private, no-store, max-age=0" };
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: NO_STORE });

/** Vercel's scheduler sends `Authorization: Bearer $CRON_SECRET`. No secret configured: nobody gets in. */
function authorized(request: Request) {
  const secret = process.env.CRON_SECRET ?? "";
  if (secret.length < 16) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/**
 * Weekly parent updates (vercel.json `schedules`, Mondays twice so every time zone gets a local-Monday run).
 * PARENT_UPDATES_MODE: `off` (default), `dry_run` (counts who would be emailed), `send`.
 * `?dry_run=1` always counts without writing or sending.
 */
const JOB = "parent_updates";

export async function GET(request: Request) {
  if (!authorized(request)) return json({ error: "Unauthorized" }, 401);
  const mode = parentUpdatesMode();
  const explicitDryRun = new URL(request.url).searchParams.get("dry_run") === "1";
  if (mode === "off" && !explicitDryRun) { logCronOff(JOB); return json({ status: "off" }); }
  const dryRun = mode !== "send" || explicitDryRun;
  const emailConfig = transactionalEmailConfig();
  if (!dryRun && !emailConfig) { logCronPreflightFailed(JOB, "email_not_configured"); return json({ error: "Email is not configured" }, 503); }
  try {
    const result = await runParentUpdates(liveParentUpdatesDeps(createAdminClient(), emailConfig), { now: new Date(), dryRun, siteUrl: parentSiteUrl() });
    console.info("Parent updates", result);
    logCronRun(JOB, result, result.failures);
    return json(result);
  } catch (error) {
    console.error("Parent update run failed", error instanceof Error ? { name: error.name } : { type: typeof error });
    logCronCrash(JOB, error);
    return json({ error: "Parent update run failed" }, 503);
  }
}
