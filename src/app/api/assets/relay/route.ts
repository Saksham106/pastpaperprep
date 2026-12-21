import { NextResponse, type NextRequest } from "next/server";
import { relayUpstream } from "@/lib/asset-relay-server";
import { withFailureReporting } from "@/lib/route-failure-reporting";
import { serverLog } from "@/lib/server-logs";

export const runtime = "nodejs";

const NO_STORE = { "Cache-Control": "private, no-store, max-age=0" } as const;
const MAX_BYTES = 20 * 1024 * 1024;
const UPSTREAM_TIMEOUT_MS = 15_000;

/**
 * Serves a signed private image (or explanation) through pastpaperprep.com for browsers that can't
 * reach the storage host directly (src/lib/asset-relay.ts). The signed link is the credential: this
 * route checks it points at our own bucket and fetches it; it grants nothing the link didn't already.
 * Only browsers whose direct load failed use it, so it carries very little traffic.
 */
async function handleGET(request: NextRequest) {
  const upstream = relayUpstream(request.nextUrl.searchParams.get("u"));
  if (!upstream) return NextResponse.json({ error: "Invalid asset link" }, { status: 400, headers: NO_STORE });

  const host = upstream.url.hostname.endsWith(".r2.cloudflarestorage.com") ? "r2" : "supabase";
  const started = performance.now();
  let response: Response;
  try {
    response = await fetch(upstream.url, { redirect: "error", cache: "no-store", signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS) });
  } catch {
    serverLog("warn", "asset_relay", { host, outcome: "unreachable", duration_ms: Math.round(performance.now() - started) });
    return new Response(null, { status: 502, headers: NO_STORE });
  }

  const length = Number(response.headers.get("content-length") ?? "0");
  if (!response.ok || !response.body || length > MAX_BYTES) {
    await response.body?.cancel().catch(() => undefined);
    // An expired or missing link answers 403/404 upstream: pass that on so the page signs again.
    const status = response.status === 403 || response.status === 404 ? response.status : 502;
    serverLog("warn", "asset_relay", { host, outcome: "upstream_error", status: response.status, duration_ms: Math.round(performance.now() - started) });
    return new Response(null, { status, headers: NO_STORE });
  }

  const headers = new Headers({
    "Content-Type": upstream.contentType,
    // Signed links last an hour at most for paid assets; the relayed copy is cached no longer, and never shared.
    "Cache-Control": "private, max-age=3600",
    "X-Content-Type-Options": "nosniff",
  });
  if (length > 0) headers.set("Content-Length", String(length));
  return new Response(response.body, { status: 200, headers });
}

export const GET = withFailureReporting("/api/assets/relay", handleGET);
