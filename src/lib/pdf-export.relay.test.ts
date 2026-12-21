import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { track } = vi.hoisted(() => ({ track: vi.fn() }));
vi.mock("@/lib/product-analytics", () => ({ trackProductEvent: track }));

import { loadAssetImage } from "@/lib/pdf-export";
import { assetRelayPreferred, relayedAssetUrl, resetAssetRelayForTests } from "@/lib/asset-relay";

const R2 = "https://0123456789abcdef0123456789abcdef.r2.cloudflarestorage.com/pastpaperprep-assets/0654/q1.webp?X-Amz-Signature=abc";

/** An Image that fails for the storage host and loads anything else, recording what it was asked for. */
function stubImages(blocked: (src: string) => boolean) {
  const requested: string[] = [];
  class FakeImage {
    crossOrigin = "";
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    set src(value: string) {
      requested.push(value);
      queueMicrotask(() => (blocked(value) ? this.onerror?.() : this.onload?.()));
    }
  }
  vi.stubGlobal("Image", FakeImage);
  return requested;
}

describe("PDF images from a blocked storage host", () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetAssetRelayForTests();
    track.mockClear();
  });
  afterEach(() => vi.unstubAllGlobals());

  it("loads a failed signed image through the relay and keeps using it", async () => {
    const requested = stubImages((src) => src.includes("r2.cloudflarestorage.com") && !src.startsWith("/api/"));
    await loadAssetImage(R2);
    expect(requested).toEqual([R2, relayedAssetUrl(R2)]);
    expect(assetRelayPreferred()).toBe(true);
    expect(track).toHaveBeenCalledWith("asset_relay_enabled", { reason: "pdf", host: "r2" });
    await loadAssetImage(R2);
    expect(requested.at(-1)).toBe(relayedAssetUrl(R2));
    expect(requested).toHaveLength(3);
  });

  it("still fails when the relay fails too, without preferring it, and never relays other images", async () => {
    const requested = stubImages(() => true);
    await expect(loadAssetImage(R2)).rejects.toThrow();
    expect(assetRelayPreferred()).toBe(false);
    await expect(loadAssetImage("https://free.pastpaperprep.com/q1.webp")).rejects.toThrow();
    expect(requested).toEqual([R2, relayedAssetUrl(R2), "https://free.pastpaperprep.com/q1.webp"]);
  });
});
