import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { track } = vi.hoisted(() => ({ track: vi.fn() }));
vi.mock("@/lib/product-analytics", () => ({ trackProductEvent: track }));

import {
  ASSET_RELAY_PATH, RELAY_PREFERENCE_MS, assetRelayPreferred, deliverableAssetUrl, fetchWithAssetRelay,
  isRelayableAssetUrl, preferAssetRelay, relayedAssetUrl, resetAssetRelayForTests, subscribeAssetRelay,
} from "@/lib/asset-relay";

const R2 = "https://0123456789abcdef0123456789abcdef.r2.cloudflarestorage.com/pastpaperprep-assets/0654/q1.webp?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Signature=abc";
const SUPABASE = "https://wrigscheuwsooyvayclz.supabase.co/storage/v1/object/sign/question-assets/0610/q1.webp?token=t";
const FREE = "https://free.pastpaperprep.com/0654/q1.webp";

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
});

describe("browser preference", () => {
  it("is off until a direct link fails, then routes relayable links for the window", () => {
    vi.useFakeTimers();
    expect(assetRelayPreferred()).toBe(false);
    expect(deliverableAssetUrl(R2)).toBe(R2);
    const listener = vi.fn();
    subscribeAssetRelay(listener);

    preferAssetRelay("image", R2);
    expect(assetRelayPreferred()).toBe(true);
    expect(deliverableAssetUrl(R2)).toBe(relayedAssetUrl(R2));
    expect(deliverableAssetUrl(FREE)).toBe(FREE);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(track).toHaveBeenCalledWith("asset_relay_enabled", { reason: "image", host: "r2" });

    // A second failure extends the window without another event.
    preferAssetRelay("pdf", R2);
    expect(track).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(RELAY_PREFERENCE_MS + 1);
    expect(assetRelayPreferred()).toBe(false);
  });

  it("survives a reload through localStorage", () => {
    preferAssetRelay("image", R2);
    resetAssetRelayForTests();
    expect(assetRelayPreferred()).toBe(true);
  });
});

describe("fetchWithAssetRelay", () => {
  it("retries through the relay when the direct request can't connect", async () => {
    const fetcher = vi.fn()
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValueOnce(new Response("ok"));
    const response = await fetchWithAssetRelay(R2, { cache: "no-store" }, fetcher);
    expect(await response.text()).toBe("ok");
    expect(fetcher.mock.calls.map(([url]) => url)).toEqual([R2, relayedAssetUrl(R2)]);
    expect(assetRelayPreferred()).toBe(true);
    // Later requests go straight to the relay.
    await fetchWithAssetRelay(R2, {}, fetcher.mockResolvedValueOnce(new Response("again")));
    expect(fetcher.mock.calls[2][0]).toBe(relayedAssetUrl(R2));
  });

  it("returns HTTP errors as they are and never relays public or aborted requests", async () => {
    const expired = vi.fn().mockResolvedValue(new Response(null, { status: 403 }));
    expect((await fetchWithAssetRelay(R2, {}, expired)).status).toBe(403);
    expect(expired).toHaveBeenCalledTimes(1);

    const offline = vi.fn().mockRejectedValue(new TypeError("Failed to fetch"));
    await expect(fetchWithAssetRelay(FREE, {}, offline)).rejects.toThrow("Failed to fetch");
    expect(offline).toHaveBeenCalledTimes(1);

    const aborted = vi.fn().mockRejectedValue(new DOMException("stop", "AbortError"));
    await expect(fetchWithAssetRelay(R2, {}, aborted)).rejects.toThrow("stop");
    expect(aborted).toHaveBeenCalledTimes(1);
    expect(assetRelayPreferred()).toBe(false);
  });
});
