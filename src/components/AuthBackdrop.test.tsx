import { render } from "@testing-library/react";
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
    expect(root).toHaveAttribute("data-ready", "true");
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
});
