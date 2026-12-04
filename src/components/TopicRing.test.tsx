import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { TopicRing } from "@/components/TopicRing";

describe("TopicRing", () => {
  it("shows nothing for an untouched topic", () => {
    const { container } = render(<TopicRing done={0} total={40} id="r" />);
    expect(container).toBeEmptyDOMElement();
  });

  it("keeps a visible arc for a small share and stays out of the accessibility tree itself", () => {
    const { container } = render(<TopicRing done={1} total={300} id="r" />);
    const ring = screen.getByTitle("1 of 300 practised");
    expect(ring).not.toHaveClass("is-done");
    expect(ring).toHaveAttribute("aria-hidden", "true");
    expect(container.querySelector("#r")).toHaveTextContent("1 of 300 practised");
    expect(screen.queryByRole("img")).toBeNull();
    const arc = Number(container.querySelector(".topic-ring-fill")!.getAttribute("stroke-dasharray")!.split(" ")[0]);
    expect(arc).toBeGreaterThan(2 * Math.PI * 6 * 0.07);
  });

  it("turns into a tick once every question is practised", () => {
    render(<TopicRing done={12} total={12} id="r" />);
    expect(screen.getByTitle("12 of 12 practised")).toHaveClass("is-done");
  });
});
