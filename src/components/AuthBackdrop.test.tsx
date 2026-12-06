import { render } from "@testing-library/react";
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AuthBackdrop } from "@/components/AuthBackdrop";

afterEach(() => vi.unstubAllGlobals());

describe("AuthBackdrop", () => {
  it("renders decorative subject words and icons hidden from assistive tech", () => {
    const { container } = render(<AuthBackdrop />);
    const root = container.querySelector(".auth-backdrop");
    expect(root).toHaveAttribute("aria-hidden", "true");
    expect(root?.querySelectorAll('[data-kind="word"]').length).toBeGreaterThan(10);
    expect(root?.querySelectorAll('[data-kind="icon"] svg').length).toBeGreaterThan(10);
    expect(root?.querySelectorAll("a, button, input")).toHaveLength(0);
    expect(root?.querySelector(".auth-backdrop-field")).toHaveAttribute("data-ready", "true");
  });

  it("does not animate under reduced motion and stops on unmount", () => {
    vi.stubGlobal("matchMedia", (query: string) => ({ matches: query.includes("reduce"), addEventListener() {}, removeEventListener() {} }));
    const raf = vi.spyOn(window, "requestAnimationFrame");
    const { unmount } = render(<AuthBackdrop />);
    expect(raf).not.toHaveBeenCalled();
    unmount();
    raf.mockRestore();
  });

  it("starts the drift when motion is allowed and cancels it on unmount", () => {
    const raf = vi.spyOn(window, "requestAnimationFrame").mockReturnValue(7);
    const cancel = vi.spyOn(window, "cancelAnimationFrame");
    const { unmount } = render(<AuthBackdrop />);
    expect(raf).toHaveBeenCalledTimes(1);
    unmount();
    expect(cancel).toHaveBeenCalledWith(7);
    raf.mockRestore();
    cancel.mockRestore();
  });

  it("keeps every on-screen item where it is when the field resizes", () => {
    const size = { width: 1200, height: 800 };
    const restore = [
      ["offsetWidth", 40],
      ["offsetHeight", 30],
    ].map(([key, value]) => {
      const original = Object.getOwnPropertyDescriptor(HTMLElement.prototype, key as string);
      Object.defineProperty(HTMLElement.prototype, key as string, { configurable: true, get: () => value });
      return () => original && Object.defineProperty(HTMLElement.prototype, key as string, original);
    });
    const clientWidth = vi.spyOn(Element.prototype, "clientWidth", "get").mockImplementation(() => size.width);
    const clientHeight = vi.spyOn(Element.prototype, "clientHeight", "get").mockImplementation(() => size.height);
    let onResize: () => void = () => {};
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(callback: () => void) {
          onResize = callback;
        }
        observe() {}
        disconnect() {}
      },
    );
    vi.spyOn(window, "requestAnimationFrame").mockReturnValue(1);
    vi.useFakeTimers();
    try {
      const { container } = render(<AuthBackdrop />);
      const items = [...container.querySelectorAll<HTMLElement>(".auth-backdrop-item")];
      const read = () => items.map((item) => item.style.transform);
      const before = read();
      expect(before.every(Boolean)).toBe(true);

      // Taller field (like switching to sign-up on a resized window): nothing moves.
      size.height = 1000;
      act(() => {
        onResize();
        vi.advanceTimersByTime(200);
      });
      expect(read()).toEqual(before);

      // Narrower field: items still inside stay put; only items now wholly outside wrap back in.
      size.width = 600;
      act(() => {
        onResize();
        vi.advanceTimersByTime(200);
      });
      const after = read();
      const x = (transform: string) => Number(/translate3d\((-?[\d.]+)px/.exec(transform)?.[1]);
      before.forEach((transform, index) => {
        if (x(transform) <= 600) expect(after[index]).toBe(transform);
        else expect(x(after[index])).toBeLessThanOrEqual(600);
      });
    } finally {
      vi.useRealTimers();
      clientWidth.mockRestore();
      clientHeight.mockRestore();
      restore.forEach((undo) => undo());
      vi.restoreAllMocks();
    }
  });
});
