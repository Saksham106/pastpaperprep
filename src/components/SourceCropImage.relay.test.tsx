import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

const { track } = vi.hoisted(() => ({ track: vi.fn() }));
vi.mock("@/lib/product-analytics", () => ({ trackProductEvent: track }));

import { MarkSchemeImage, SourceCropImage } from "@/components/SourceCropImage";
import { relayedAssetUrl, resetAssetRelayForTests } from "@/lib/asset-relay";

const signed = (name: string) => `https://0123456789abcdef0123456789abcdef.r2.cloudflarestorage.com/pastpaperprep-assets/0654/${name}.webp?X-Amz-Signature=abc`;

describe("blocked storage host fallback", () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetAssetRelayForTests();
    track.mockClear();
  });

  it("retries a failed signed image through pastpaperprep.com before reporting it, then routes every image there", () => {
    const onError = vi.fn();
    render(<>
      <SourceCropImage bankSlug="igcse-coordinated-sciences-0654" questionId="q1" src={signed("q1")} alt="Q1" onError={onError} />
      <SourceCropImage bankSlug="igcse-coordinated-sciences-0654" questionId="q2" src={signed("q2")} alt="Q2" onError={onError} />
      <MarkSchemeImage src={signed("ms1")} alt="MS1" />
    </>);
    const q1 = () => screen.getByRole("img", { name: "Q1" });
    expect(q1().getAttribute("src")).toBe(signed("q1"));

    fireEvent.error(q1());
    expect(onError).not.toHaveBeenCalled();
    expect(q1().getAttribute("src")).toBe(relayedAssetUrl(signed("q1")));
    // The other images switch without failing first.
    expect(screen.getByRole("img", { name: "Q2" }).getAttribute("src")).toBe(relayedAssetUrl(signed("q2")));
    expect(screen.getByRole("img", { name: "MS1" }).getAttribute("src")).toBe(relayedAssetUrl(signed("ms1")));
    expect(track).toHaveBeenCalledWith("asset_relay_enabled", { reason: "image", host: "r2" });

    // A relayed image that still fails goes to the page's usual re-sign/report handling.
    fireEvent.error(q1());
    expect(onError).toHaveBeenCalledTimes(1);
  });

  it("leaves public and local images alone", () => {
    const onError = vi.fn();
    render(<SourceCropImage bankSlug="igcse-coordinated-sciences-0654" questionId="q1" src="https://free.pastpaperprep.com/0654/q1.webp" alt="Free" onError={onError} />);
    fireEvent.error(screen.getByRole("img", { name: "Free" }));
    expect(onError).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("img", { name: "Free" }).getAttribute("src")).toBe("https://free.pastpaperprep.com/0654/q1.webp");
    expect(track).not.toHaveBeenCalled();
  });
});
