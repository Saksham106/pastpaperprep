import { fireEvent, render, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SourceCropImage } from "@/components/SourceCropImage";

describe("SourceCropImage with an on-screen trim", () => {
  it("holds the visible part's shape from the start and keeps it when the measured image loads", async () => {
    const { container } = render(<SourceCropImage bankSlug="igcse-chemistry-0620" questionId="q" src="https://assets.example/q.webp" alt="Original question 10" size={[893, 900]} visibleHeight={520} />);
    const box = container.querySelector(".source-trimmed") as HTMLElement;
    expect(box.style.aspectRatio).toBe("893 / 520");
    const image = container.querySelector("img")!;
    Object.defineProperty(image, "naturalWidth", { value: 893 });
    Object.defineProperty(image, "naturalHeight", { value: 900 });
    fireEvent.load(image);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(container.querySelector(".source-trimmed")).not.toBeNull();
  });

  it("shows the whole image when a different-sized image arrives", async () => {
    const { container } = render(<SourceCropImage bankSlug="igcse-chemistry-0620" questionId="q" src="https://assets.example/q.webp" alt="Original question 10" size={[893, 900]} visibleHeight={520} />);
    const image = container.querySelector("img")!;
    Object.defineProperty(image, "naturalWidth", { value: 893 });
    Object.defineProperty(image, "naturalHeight", { value: 1000 });
    Object.defineProperty(image, "complete", { value: true });
    fireEvent.load(image);
    await waitFor(() => expect(container.querySelector(".source-trimmed")).toBeNull());
    expect(container.querySelector("img")).not.toBeNull();
  });

  it("draws untrimmed images as before", () => {
    const { container } = render(<SourceCropImage bankSlug="igcse-chemistry-0620" questionId="q" src="https://assets.example/q.webp" alt="Original question 10" size={[893, 900]} />);
    expect(container.querySelector(".source-trimmed")).toBeNull();
  });
});

describe("trimmed questions in the zoom (stylesheet)", () => {
  // jsdom computes no layout, so read the rule that lets the zoom sheet, not the card's 900px cap, set the width.
  it("lifts the card's 900px cap inside the zoom sheet", async () => {
    const { readFileSync } = await import("node:fs");
    const css = readFileSync(`${process.cwd()}/src/app/globals.css`, "utf8");
    expect(css).toMatch(/\.source-trimmed \{[^}]*max-width: 900px/);
    expect(css).toMatch(/\.question-zoom-sheet \.source-trimmed \{ max-width: none; \}/);
  });
});
