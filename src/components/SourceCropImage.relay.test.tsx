import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

const { track } = vi.hoisted(() => ({ track: vi.fn() }));
vi.mock("@/lib/product-analytics", () => ({ trackProductEvent: track }));

import { MarkSchemeImage, SourceCropImage } from "@/components/SourceCropImage";
import { assetRelayPreferred, confirmAssetRelay, relayedAssetUrl, resetAssetRelayForTests } from "@/lib/asset-relay";

const signed = (name: string) => `https://0123456789abcdef0123456789abcdef.r2.cloudflarestorage.com/pastpaperprep-assets/0654/${name}.webp?X-Amz-Signature=abc`;
const bank = "igcse-coordinated-sciences-0654" as const;
const img = (name: string) => screen.getByRole("img", { name });
// next/image may rewrite `src` as an absolute URL; compare resolved links.
const abs = (url: string) => new URL(url, window.location.href).href;
const srcOf = (name: string) => abs(img(name).getAttribute("src")!);

describe("blocked storage host fallback", () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetAssetRelayForTests();
    track.mockClear();
  });

  it("retries a failed valid link through the relay for that image only, and prefers the relay once it loads", async () => {
    const onError = vi.fn();
    render(<>
      <SourceCropImage bankSlug={bank} questionId="q1" src={signed("q1")} alt="Q1" onError={onError} />
      <SourceCropImage bankSlug={bank} questionId="q2" src={signed("q2")} alt="Q2" onError={onError} />
      <SourceCropImage bankSlug={bank} questionId="q3" src={signed("q3")} alt="Q3" onError={onError} />
      <MarkSchemeImage src={signed("ms1")} alt="MS1" />
    </>);
    fireEvent.load(img("Q3"));
    // next/image reports a load after decoding, a tick later.
    await new Promise((resolve) => setTimeout(resolve, 0));

    fireEvent.error(img("Q1"));
    expect(onError).not.toHaveBeenCalled();
    expect(srcOf("Q1")).toBe(abs(relayedAssetUrl(signed("q1"))));
    // Nothing else moves, and nothing is remembered, until the relay has worked.
    expect(srcOf("Q2")).toBe(abs(signed("q2")));
    expect(assetRelayPreferred()).toBe(false);
    expect(track).not.toHaveBeenCalled();

    fireEvent.load(img("Q1"));
    await waitFor(() => expect(assetRelayPreferred()).toBe(true));
    expect(track).toHaveBeenCalledWith("asset_relay_enabled", { reason: "image", host: "r2" });
    // Images still loading switch over; one that already loaded directly is left alone.
    expect(srcOf("Q2")).toBe(abs(relayedAssetUrl(signed("q2"))));
    expect(srcOf("MS1")).toBe(abs(relayedAssetUrl(signed("ms1"))));
    expect(srcOf("Q3")).toBe(abs(signed("q3")));
  });

  it("never relays an expired link: the page re-signs it as before", async () => {
    const onError = vi.fn();
    render(<>
      <SourceCropImage bankSlug={bank} questionId="q1" src={signed("q1")} alt="Q1" signedUntil={Date.now() + 600_000} onError={onError} />
      <SourceCropImage bankSlug={bank} questionId="q2" src={signed("q2")} alt="Q2" signedUntil={Date.now() - 1} onError={onError} />
    </>);
    fireEvent.load(img("Q1"));
    await new Promise((resolve) => setTimeout(resolve, 0));
    fireEvent.error(img("Q2"));
    expect(onError).toHaveBeenCalledTimes(1);
    expect(srcOf("Q2")).toBe(abs(signed("q2")));
    expect(srcOf("Q1")).toBe(abs(signed("q1")));
    expect(assetRelayPreferred()).toBe(false);
  });

  it("reports the image when the relay retry fails too, and clears the preference so direct links recover", () => {
    const onError = vi.fn();
    render(<SourceCropImage bankSlug={bank} questionId="q1" src={signed("q1")} alt="Q1" onError={onError} />);
    fireEvent.error(img("Q1"));
    fireEvent.error(img("Q1"));
    expect(onError).toHaveBeenCalledTimes(1);
    expect(assetRelayPreferred()).toBe(false);
  });

  it("goes back to the direct link when a preferred relay fails", () => {
    confirmAssetRelay("image", signed("earlier"));
    const onError = vi.fn();
    render(<SourceCropImage bankSlug={bank} questionId="q1" src={signed("q1")} alt="Q1" onError={onError} />);
    expect(srcOf("Q1")).toBe(abs(relayedAssetUrl(signed("q1"))));
    fireEvent.error(img("Q1"));
    expect(srcOf("Q1")).toBe(abs(signed("q1")));
    expect(assetRelayPreferred()).toBe(false);
    expect(onError).not.toHaveBeenCalled();
    // Direct fails too: the page's usual handling, no relay loop.
    fireEvent.error(img("Q1"));
    expect(onError).toHaveBeenCalledTimes(1);
  });

  it("leaves public and local images alone", () => {
    const onError = vi.fn();
    render(<SourceCropImage bankSlug={bank} questionId="q1" src="https://free.pastpaperprep.com/0654/q1.webp" alt="Free" onError={onError} />);
    fireEvent.error(img("Free"));
    expect(onError).toHaveBeenCalledTimes(1);
    expect(srcOf("Free")).toBe(abs("https://free.pastpaperprep.com/0654/q1.webp"));
    expect(track).not.toHaveBeenCalled();
  });
});
