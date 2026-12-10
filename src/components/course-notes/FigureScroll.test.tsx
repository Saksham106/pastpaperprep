import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { FigureScroll } from "./FigureScroll";

const proto = HTMLElement.prototype;
const original = { scrollWidth: Object.getOwnPropertyDescriptor(proto, "scrollWidth"), clientWidth: Object.getOwnPropertyDescriptor(proto, "clientWidth") };
function size(scrollWidth: number, clientWidth: number) {
  Object.defineProperty(proto, "scrollWidth", { configurable: true, get: () => scrollWidth });
  Object.defineProperty(proto, "clientWidth", { configurable: true, get: () => clientWidth });
}
afterEach(() => {
  for (const [key, descriptor] of Object.entries(original)) {
    if (descriptor) Object.defineProperty(proto, key, descriptor);
    else delete (proto as unknown as Record<string, unknown>)[key];
  }
});

describe("FigureScroll", () => {
  it("is a plain wrapper while the figure fits", () => {
    size(600, 600);
    const { container } = render(<FigureScroll><div role="img" aria-label="A heart" /></FigureScroll>);
    expect(screen.queryByRole("region")).toBeNull();
    expect(container.querySelector("[tabindex]")).toBeNull();
    expect(screen.queryByText(/Scroll sideways/)).toBeNull();
  });

  it("becomes a focusable, labelled region with a cue and an edge fade once the figure overflows", () => {
    size(663, 350);
    render(<FigureScroll><div role="img" aria-label="An eye" /></FigureScroll>);
    const region = screen.getByRole("region", { name: /scroll sideways/ });
    expect(region.getAttribute("tabindex")).toBe("0");
    expect(region.hasAttribute("data-fade")).toBe(true);
    expect(screen.getByText(/Scroll sideways to see the whole diagram/)).toBeTruthy();
    expect(screen.getByRole("img", { name: "An eye" })).toBeTruthy();
    // Scrolled to the right-hand end: the fade goes, the region stays focusable.
    act(() => {
      region.scrollLeft = 313;
      fireEvent.scroll(region);
    });
    expect(region.hasAttribute("data-fade")).toBe(false);
    expect(region.getAttribute("tabindex")).toBe("0");
  });
});
