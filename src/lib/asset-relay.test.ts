import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { track } = vi.hoisted(() => ({ track: vi.fn() }));
vi.mock("@/lib/product-analytics", () => ({ trackProductEvent: track }));

import {
  ASSET_RELAY_PATH, RELAY_PAUSE_MS, RELAY_PREFERENCE_MS, abandonAssetRelay, assetRelayPreferred, confirmAssetRelay,
  deliverableAssetUrl, fetchWithAssetRelay, isRelayableAssetUrl, loadWithAssetRelay, relayedAssetUrl,
  resetAssetRelayForTests, shouldTryAssetRelay, signedLinkExpiry, signedLinkLapsed, subscribeAssetRelay,
} from "@/lib/asset-relay";

const R2 = "https://0123456789abcdef0123456789abcdef.r2.cloudflarestorage.com/pastpaperprep-assets/0654/q1.webp?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Signature=abc";
const SUPABASE = "https://wrigscheuwsooyvayclz.supabase.co/storage/v1/object/sign/question-assets/0610/q1.webp?token=t";
const FREE = "https://free.pastpaperprep.com/0654/q1.webp";
const r2SignedAt = (date: string, seconds: number) => `${R2}&X-Amz-Date=${date}&X-Amz-Expires=${seconds}`;
const jwt = (payload: object) => `h.${btoa(JSON.stringify(payload)).replace(/=+$/, "")}.s`;

beforeEach(() => {
  window.localStorage.clear();
  resetAssetRelayForTests();
  track.mockClear();
});
afterEach(() => vi.useRealTimers());

describe("relayable links", () => {
  it("relays only signed private links", () => {
    expect(isRelayableAssetUrl(R2)).toBe(true);
    expect(isRelayableAssetUrl(SUPABASE)).toBe(true);
    expect(isRelayableAssetUrl(FREE)).toBe(false);
    expect(isRelayableAssetUrl("/q1.webp")).toBe(false);
    expect(isRelayableAssetUrl("blob:verified")).toBe(false);
    expect(isRelayableAssetUrl(R2.replace("&X-Amz-Signature=abc", ""))).toBe(false);
    expect(isRelayableAssetUrl("https://wrigscheuwsooyvayclz.supabase.co/auth/v1/user")).toBe(false);
  });

  it("wraps the whole signed link in one query value", () => {
    const relayed = relayedAssetUrl(R2);
    expect(relayed.startsWith(`${ASSET_RELAY_PATH}?u=`)).toBe(true);
    expect(new URL(relayed, "https://pastpaperprep.com").searchParams.get("u")).toBe(R2);
    expect(relayedAssetUrl(FREE)).toBe(FREE);
  });

  it("reads expiry from the link itself", () => {
    expect(signedLinkExpiry(r2SignedAt("20261220T180000Z", 3600))).toBe(Date.UTC(2026, 11, 20, 19, 0, 0));
    expect(signedLinkExpiry(SUPABASE.replace("token=t", `token=${jwt({ exp: 1_800_000_000 })}`))).toBe(1_800_000_000_000);
    expect(signedLinkExpiry(R2)).toBeNull();
    expect(signedLinkLapsed(r2SignedAt("20261220T180000Z", 3600), undefined, Date.UTC(2026, 11, 20, 19, 0, 1))).toBe(true);
    expect(signedLinkLapsed(R2, Date.now() - 1)).toBe(true);
    expect(signedLinkLapsed(R2, Date.now() + 60_000)).toBe(false);
  });
});

describe("browser preference", () => {
  it("is set only by a relayed load that worked, and is cleared when the relay fails", () => {
    vi.useFakeTimers();
    const listener = vi.fn();
    subscribeAssetRelay(listener);
    expect(assetRelayPreferred()).toBe(false);
    expect(shouldTryAssetRelay(R2)).toBe(true);

    confirmAssetRelay("image", R2);
    expect(assetRelayPreferred()).toBe(true);
    expect(deliverableAssetUrl(R2)).toBe(relayedAssetUrl(R2));
    expect(deliverableAssetUrl(FREE)).toBe(FREE);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(track).toHaveBeenCalledWith("asset_relay_enabled", { reason: "image", host: "r2" });
    confirmAssetRelay("pdf", R2);
    expect(track).toHaveBeenCalledTimes(1);

    // Survives a reload.
    resetAssetRelayForTests();
    expect(assetRelayPreferred()).toBe(true);

    subscribeAssetRelay(listener);
    abandonAssetRelay();
    expect(assetRelayPreferred()).toBe(false);
    expect(listener).toHaveBeenCalledTimes(2);
    expect(window.localStorage.getItem("ppp:asset-relay-until")).toBeNull();
    // Relay retries pause so direct links take over, then resume.
    expect(shouldTryAssetRelay(R2)).toBe(false);
    vi.advanceTimersByTime(RELAY_PAUSE_MS + 1);
    expect(shouldTryAssetRelay(R2)).toBe(true);
  });

  it("lapses after the window and never retries expired links", () => {
    vi.useFakeTimers();
    confirmAssetRelay("image", R2);
    vi.advanceTimersByTime(RELAY_PREFERENCE_MS + 1);
    expect(assetRelayPreferred()).toBe(false);
    expect(shouldTryAssetRelay(R2, Date.now() - 1)).toBe(false);
    expect(shouldTryAssetRelay(FREE)).toBe(false);
  });
});

describe("fetchWithAssetRelay", () => {
  it("retries a link that can't connect through the relay and prefers it once that works", async () => {
    const fetcher = vi.fn()
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValueOnce(new Response("ok"));
    expect(await (await fetchWithAssetRelay(R2, { cache: "no-store" }, fetcher)).text()).toBe("ok");
    expect(fetcher.mock.calls.map(([url]) => url)).toEqual([R2, relayedAssetUrl(R2)]);
    expect(assetRelayPreferred()).toBe(true);
    await fetchWithAssetRelay(R2, {}, fetcher.mockResolvedValueOnce(new Response("again")));
    expect(fetcher.mock.calls[2][0]).toBe(relayedAssetUrl(R2));
  });

  it("doesn't prefer a relay that failed, and recovers direct when a preferred relay fails", async () => {
    const bothDown = vi.fn()
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValueOnce(new Response(null, { status: 502 }));
    expect((await fetchWithAssetRelay(R2, {}, bothDown)).status).toBe(502);
    expect(assetRelayPreferred()).toBe(false);

    resetAssetRelayForTests();
    confirmAssetRelay("image", R2);
    const relayDown = vi.fn()
      .mockResolvedValueOnce(new Response(null, { status: 502 }))
      .mockResolvedValueOnce(new Response("direct"));
    expect(await (await fetchWithAssetRelay(R2, {}, relayDown)).text()).toBe("direct");
    expect(relayDown.mock.calls.map(([url]) => url)).toEqual([relayedAssetUrl(R2), R2]);
    expect(assetRelayPreferred()).toBe(false);
  });

  it("returns storage's HTTP answers as they are and never relays public, expired or aborted requests", async () => {
    const expired = vi.fn().mockResolvedValue(new Response(null, { status: 403 }));
    expect((await fetchWithAssetRelay(R2, {}, expired)).status).toBe(403);
    expect(expired).toHaveBeenCalledTimes(1);

    const offline = vi.fn().mockRejectedValue(new TypeError("Failed to fetch"));
    await expect(fetchWithAssetRelay(FREE, {}, offline)).rejects.toThrow("Failed to fetch");
    await expect(fetchWithAssetRelay(r2SignedAt("20200101T000000Z", 60), {}, offline)).rejects.toThrow("Failed to fetch");
    expect(offline).toHaveBeenCalledTimes(2);

    const aborted = vi.fn().mockRejectedValue(new DOMException("stop", "AbortError"));
    await expect(fetchWithAssetRelay(R2, {}, aborted)).rejects.toThrow("stop");
    expect(aborted).toHaveBeenCalledTimes(1);
    expect(assetRelayPreferred()).toBe(false);
  });
});

describe("loadWithAssetRelay", () => {
  it("falls back to direct when a preferred relay can't load the image", async () => {
    confirmAssetRelay("image", R2);
    const load = vi.fn(async (src: string) => {
      if (src.startsWith(ASSET_RELAY_PATH)) throw new Error("relay down");
      return src;
    });
    expect(await loadWithAssetRelay(R2, load)).toBe(R2);
    expect(assetRelayPreferred()).toBe(false);
  });
});
