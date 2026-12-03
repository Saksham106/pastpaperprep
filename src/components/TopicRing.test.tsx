import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { TopicRing } from "@/components/TopicRing";

describe("TopicRing", () => {
  it("shows nothing for an untouched topic", () => {
    const { container } = render(<TopicRing done={0} total={40} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("names the count and keeps a visible arc for a small share", () => {
    const { container } = render(<TopicRing done={1} total={300} />);
    expect(screen.getByRole("img", { name: "1 of 300 practised" })).not.toHaveClass("is-done");
    const arc = Number(container.querySelector(".topic-ring-fill")!.getAttribute("stroke-dasharray")!.split(" ")[0]);
    expect(arc).toBeGreaterThan(2 * Math.PI * 6 * 0.07);
  });

  it("turns into a tick once every question is practised", () => {
    render(<TopicRing done={12} total={12} />);
    expect(screen.getByRole("img", { name: "12 of 12 practised" })).toHaveClass("is-done");
  });
});
