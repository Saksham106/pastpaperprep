import "server-only";

import { NextResponse } from "next/server";
import { hasBankAccess, type AccessEntitlement } from "@/lib/access";
import { captureServerException } from "@/lib/server-error-tracking";
import { getManifest, getPaperEntry, getSubject, type BundledPaper, type ManifestPaper, type PredictedManifest } from "./catalog";

/** Paid predicted papers (free ones render on their page): question text, schemes and solutions only for an account whose plan covers the bank. */

const PRIVATE = { "Cache-Control": "private, no-store" };
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: PRIVATE });

export type PaperRequestDeps = {
  userId: () => Promise<string | null>;
  entitlements: (userId: string) => Promise<{ rows: unknown[]; error: unknown }>;
  load: (subject: string, entry: ManifestPaper) => Promise<BundledPaper | undefined>;
};

export async function handlePaperRequest(subjectSlug: string, slug: string, deps: PaperRequestDeps, manifest: PredictedManifest = getManifest()) {
  const subject = getSubject(subjectSlug);
  const entry = getPaperEntry(subjectSlug, slug, manifest);
  if (!subject || !entry || !entry.published || entry.free) return json({ error: "Not found" }, 404);
  const userId = await deps.userId();
  if (!userId) return json({ error: "Authentication required" }, 401);
  const access = await deps.entitlements(userId);
  if (access.error) return json({ error: "Access could not be verified" }, 503);
  if (!hasBankAccess(subject.bankSlug, access.rows as AccessEntitlement[])) return json({ error: "Plan required" }, 403);
  try {
    const paper = await deps.load(subject.slug, entry);
    if (!paper) return json({ error: "Not found" }, 404);
    return json({ sha256: entry.sha256, paper });
  } catch (error) {
    captureServerException(error, { route: "predicted-papers", subject: subject.slug, paper: slug });
    return json({ error: "Paper unavailable" }, 500);
  }
}

