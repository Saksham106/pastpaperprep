import { render, screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { setCoursePublishedForTests } from "@/lib/course-notes/test-visibility";
import { SiteFooter } from "@/components/SiteFooter";

describe("SiteFooter", () => {
  afterEach(() => vi.unstubAllEnvs());
  it("links the free past-paper library only when it is switched on", () => {
    const view = render(<SiteFooter />);
    expect(screen.queryByRole("link", { name: "Free past papers" })).not.toBeInTheDocument();
    view.unmount();
    vi.stubEnv("NODE_ENV", "development"); vi.stubEnv("LOCAL_PAPER_PREVIEW", "true");
    render(<SiteFooter />);
    expect(screen.getByRole("link", { name: "Free past papers" })).toHaveAttribute("href", "/past-papers");
  });

  it("links the AA notes only while the course is visible", () => {
    const restore = setCoursePublishedForTests(false);
    try {
      vi.stubEnv("NOTES_PREVIEW", "");
      const view = render(<SiteFooter />);
      expect(screen.queryByRole("link", { name: "IB Maths AA notes" })).not.toBeInTheDocument();
      view.unmount();
      vi.stubEnv("NOTES_PREVIEW", "1");
      render(<SiteFooter />);
      expect(screen.getByRole("link", { name: "IB Maths AA notes" })).toHaveAttribute("href", "/revision-notes/ib-math-aa");
    } finally {
      restore();
    }
  });

  it("links the AA notes for the real, published course without a preview flag", () => {
    vi.stubEnv("NOTES_PREVIEW", "");
    render(<SiteFooter />);
    expect(screen.getByRole("link", { name: "IB Maths AA notes" })).toHaveAttribute("href", "/revision-notes/ib-math-aa");
  });

  it("links the 0580 notes only while that course is visible", () => {
    vi.stubEnv("NOTES_PREVIEW", "");
    const restore = setCoursePublishedForTests(false, "igcse-maths-0580");
    try {
      const view = render(<SiteFooter />);
      expect(screen.queryByRole("link", { name: "IGCSE Maths notes" })).not.toBeInTheDocument();
      view.unmount();
    } finally {
      restore();
    }
    render(<SiteFooter />);
    expect(screen.getByRole("link", { name: "IGCSE Maths notes" })).toHaveAttribute("href", "/revision-notes/igcse-maths-0580");
  });

  it("links the IB Chemistry notes only while that course is visible", () => {
    vi.stubEnv("NOTES_PREVIEW", "");
    const restore = setCoursePublishedForTests(false, "ib-chemistry");
    try {
      const view = render(<SiteFooter />);
      expect(screen.queryByRole("link", { name: "IB Chemistry notes" })).not.toBeInTheDocument();
      view.unmount();
    } finally {
      restore();
    }
    render(<SiteFooter />);
    expect(screen.getByRole("link", { name: "IB Chemistry notes" })).toHaveAttribute("href", "/revision-notes/ib-chemistry");
  });

  it("links the IGCSE Physics notes only while that course is visible", () => {
    vi.stubEnv("NOTES_PREVIEW", "");
    const restore = setCoursePublishedForTests(false, "igcse-physics-0625");
    try {
      const view = render(<SiteFooter />);
      expect(screen.queryByRole("link", { name: "IGCSE Physics notes" })).not.toBeInTheDocument();
      view.unmount();
    } finally {
      restore();
    }
    render(<SiteFooter />);
    expect(screen.getByRole("link", { name: "IGCSE Physics notes" })).toHaveAttribute("href", "/revision-notes/igcse-physics-0625");
  });

  it("links the IGCSE Chemistry notes only while that course is visible", () => {
    vi.stubEnv("NOTES_PREVIEW", "");
    const restore = setCoursePublishedForTests(false, "igcse-chemistry-0620");
    try {
      const view = render(<SiteFooter />);
      expect(screen.queryByRole("link", { name: "IGCSE Chemistry notes" })).not.toBeInTheDocument();
      view.unmount();
    } finally {
      restore();
    }
    render(<SiteFooter />);
    expect(screen.getByRole("link", { name: "IGCSE Chemistry notes" })).toHaveAttribute("href", "/revision-notes/igcse-chemistry-0620");
  });

  it("links the IGCSE Biology notes only while that course is visible", () => {
    vi.stubEnv("NOTES_PREVIEW", "");
    const restore = setCoursePublishedForTests(false, "igcse-biology-0610");
    try {
      const view = render(<SiteFooter />);
      expect(screen.queryByRole("link", { name: "IGCSE Biology notes" })).not.toBeInTheDocument();
      view.unmount();
    } finally {
      restore();
    }
    render(<SiteFooter />);
    expect(screen.getByRole("link", { name: "IGCSE Biology notes" })).toHaveAttribute("href", "/revision-notes/igcse-biology-0610");
  });

  it("links the IGCSE Economics notes only while that course is visible", () => {
    vi.stubEnv("NOTES_PREVIEW", "");
    const restore = setCoursePublishedForTests(false, "igcse-economics-0455");
    try {
      const view = render(<SiteFooter />);
      expect(screen.queryByRole("link", { name: "IGCSE Economics notes" })).not.toBeInTheDocument();
      view.unmount();
    } finally {
      restore();
    }
    render(<SiteFooter />);
    expect(screen.getByRole("link", { name: "IGCSE Economics notes" })).toHaveAttribute("href", "/revision-notes/igcse-economics-0455");
  });

  it("links the IGCSE Computer Science notes only while that course is visible", () => {
    vi.stubEnv("NOTES_PREVIEW", "");
    const restore = setCoursePublishedForTests(false, "igcse-computer-science-0478");
    try {
      const view = render(<SiteFooter />);
      expect(screen.queryByRole("link", { name: "IGCSE Computer Science notes" })).not.toBeInTheDocument();
      view.unmount();
    } finally {
      restore();
    }
    render(<SiteFooter />);
    expect(screen.getByRole("link", { name: "IGCSE Computer Science notes" })).toHaveAttribute("href", "/revision-notes/igcse-computer-science-0478");
  });

  it("links the IGCSE Co-ordinated Sciences notes only while that course is visible", () => {
    vi.stubEnv("NOTES_PREVIEW", "");
    const restore = setCoursePublishedForTests(false, "igcse-coordinated-sciences-0654");
    try {
      const view = render(<SiteFooter />);
      expect(screen.queryByRole("link", { name: "IGCSE Co-ordinated Sciences notes" })).not.toBeInTheDocument();
      view.unmount();
    } finally {
      restore();
    }
    render(<SiteFooter />);
    expect(screen.getByRole("link", { name: "IGCSE Co-ordinated Sciences notes" })).toHaveAttribute("href", "/revision-notes/igcse-coordinated-sciences-0654");
  });

  it("links the IGCSE Additional Maths notes only while that course is visible", () => {
    vi.stubEnv("NOTES_PREVIEW", "");
    const restore = setCoursePublishedForTests(false, "igcse-additional-maths-0606");
    try {
      const view = render(<SiteFooter />);
      expect(screen.queryByRole("link", { name: "IGCSE Additional Maths notes" })).not.toBeInTheDocument();
      view.unmount();
    } finally {
      restore();
    }
    render(<SiteFooter />);
    expect(screen.getByRole("link", { name: "IGCSE Additional Maths notes" })).toHaveAttribute("href", "/revision-notes/igcse-additional-maths-0606");
  });

  it("links the IB Maths AI notes only while that course is visible", () => {
    vi.stubEnv("NOTES_PREVIEW", "");
    const restore = setCoursePublishedForTests(false, "ib-math-ai");
    try {
      const view = render(<SiteFooter />);
      expect(screen.queryByRole("link", { name: "IB Maths AI notes" })).not.toBeInTheDocument();
      view.unmount();
    } finally {
      restore();
    }
    render(<SiteFooter />);
    expect(screen.getByRole("link", { name: "IB Maths AI notes" })).toHaveAttribute("href", "/revision-notes/ib-math-ai");
  });

  it("links the IB Physics notes only while that course is visible", () => {
    vi.stubEnv("NOTES_PREVIEW", "");
    const restore = setCoursePublishedForTests(false, "ib-physics");
    try {
      const view = render(<SiteFooter />);
      expect(screen.queryByRole("link", { name: "IB Physics notes" })).not.toBeInTheDocument();
      view.unmount();
    } finally {
      restore();
    }
    render(<SiteFooter />);
    expect(screen.getByRole("link", { name: "IB Physics notes" })).toHaveAttribute("href", "/revision-notes/ib-physics");
  });

  it("links the IB Biology notes only while that course is visible", () => {
    vi.stubEnv("NOTES_PREVIEW", "");
    const restore = setCoursePublishedForTests(false, "ib-biology");
    try {
      const view = render(<SiteFooter />);
      expect(screen.queryByRole("link", { name: "IB Biology notes" })).not.toBeInTheDocument();
      view.unmount();
    } finally {
      restore();
    }
    render(<SiteFooter />);
    expect(screen.getByRole("link", { name: "IB Biology notes" })).toHaveAttribute("href", "/revision-notes/ib-biology");
  });

  it("links the IB Computer Science notes only while that course is visible", () => {
    vi.stubEnv("NOTES_PREVIEW", "");
    const restore = setCoursePublishedForTests(false, "ib-computer-science");
    try {
      const view = render(<SiteFooter />);
      expect(screen.queryByRole("link", { name: "IB Computer Science notes" })).not.toBeInTheDocument();
      view.unmount();
    } finally {
      restore();
    }
    render(<SiteFooter />);
    expect(screen.getByRole("link", { name: "IB Computer Science notes" })).toHaveAttribute("href", "/revision-notes/ib-computer-science");
  });

  it("links the IB Business Management notes only while that course is visible", () => {
    vi.stubEnv("NOTES_PREVIEW", "");
    const restore = setCoursePublishedForTests(false, "ib-business-management");
    try {
      const view = render(<SiteFooter />);
      expect(screen.queryByRole("link", { name: "IB Business Management notes" })).not.toBeInTheDocument();
      view.unmount();
    } finally {
      restore();
    }
    render(<SiteFooter />);
    expect(screen.getByRole("link", { name: "IB Business Management notes" })).toHaveAttribute("href", "/revision-notes/ib-business-management");
  });

  it("links the IB Psychology notes only while that course is visible", () => {
    vi.stubEnv("NOTES_PREVIEW", "");
    const restore = setCoursePublishedForTests(false, "ib-psychology");
    try {
      const view = render(<SiteFooter />);
      expect(screen.queryByRole("link", { name: "IB Psychology notes" })).not.toBeInTheDocument();
      view.unmount();
    } finally {
      restore();
    }
    render(<SiteFooter />);
    expect(screen.getByRole("link", { name: "IB Psychology notes" })).toHaveAttribute("href", "/revision-notes/ib-psychology");
  });

  it("links the IB ESS notes only while that course is visible", () => {
    vi.stubEnv("NOTES_PREVIEW", "");
    const restore = setCoursePublishedForTests(false, "ib-ess");
    try {
      const view = render(<SiteFooter />);
      expect(screen.queryByRole("link", { name: "IB ESS notes" })).not.toBeInTheDocument();
      view.unmount();
    } finally {
      restore();
    }
    render(<SiteFooter />);
    expect(screen.getByRole("link", { name: "IB ESS notes" })).toHaveAttribute("href", "/revision-notes/ib-ess");
  });

  it("links the IB History notes only while that course is visible", () => {
    vi.stubEnv("NOTES_PREVIEW", "");
    const restore = setCoursePublishedForTests(false, "ib-history");
    try {
      const view = render(<SiteFooter />);
      expect(screen.queryByRole("link", { name: "IB History notes" })).not.toBeInTheDocument();
      view.unmount();
    } finally {
      restore();
    }
    render(<SiteFooter />);
    expect(screen.getByRole("link", { name: "IB History notes" })).toHaveAttribute("href", "/revision-notes/ib-history");
  });

  it("shows no cookie settings control while there is no consent banner", () => {
    render(<SiteFooter />);
    expect(screen.queryByRole("button", { name: "Cookie settings" })).not.toBeInTheDocument();
  });

  it("links every available question bank", () => {
    render(<SiteFooter />);

    expect(screen.getByRole("link", { name: /igcse mathematics 0580/i })).toHaveAttribute("href", "/banks/igcse");
    expect(screen.getByRole("link", { name: /igcse additional mathematics 0606/i })).toHaveAttribute("href", "/banks/igcse-additional");
    expect(screen.getByRole("link", { name: /^IB Mathematics AA HL$/ })).toHaveAttribute("href", "/banks/ib-hl");
    expect(screen.getByRole("link", { name: /^IB Mathematics AA SL$/ })).toHaveAttribute("href", "/banks/ib-sl");
    expect(screen.getByRole("link", { name: /ib mathematics ai hl/i })).toHaveAttribute("href", "/banks/ib-ai-hl");
    expect(screen.getByRole("link", { name: /ib mathematics ai sl/i })).toHaveAttribute("href", "/banks/ib-ai-sl");
    expect(screen.getByRole("heading", { name: "Cambridge IGCSE" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "IB Mathematics" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /IB IB/i })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Revision guides" })).toHaveAttribute("href", "/articles");
    expect(screen.getByRole("heading", { name: "Exam-style practice" })).toBeInTheDocument();
    const examStyleLinks = screen.getAllByRole("link").filter((link) => ["IB Math AA SL", "IB Math AA HL", "IGCSE 0580", "IGCSE 0606", "IB Economics"].includes(link.textContent ?? ""));
    expect(examStyleLinks.map((link) => [link.textContent, link.getAttribute("href")])).toEqual([
      ["IB Math AA SL", "/banks/ib-sl/exam-style"],
      ["IB Math AA HL", "/banks/ib-hl/exam-style"],
      ["IGCSE 0580", "/banks/igcse/exam-style"],
      ["IGCSE 0606", "/banks/igcse-additional/exam-style"],
      ["IB Economics", "/banks/ib-economics/exam-style"],
    ]);
    expect(screen.queryByRole("link", { name: /exam-style practice|trigonometry/i })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Frequently asked questions" })).toHaveAttribute("href", "/faq");
    expect(screen.getByRole("link", { name: "hello@pastpaperprep.com" })).toHaveAttribute("href", "mailto:hello@pastpaperprep.com");
  });

  it("keeps every link in a few columns with a decorative skyline and wordmark", () => {
    const { container } = render(<SiteFooter />);
    const headings = [...container.querySelectorAll(".footer-group h2")].map((heading) => heading.textContent);
    expect(headings.length).toBeLessThanOrEqual(5);
    expect(headings).toContain("IB Sciences & Economics");
    expect(screen.getByRole("link", { name: /ib chemistry hl/i })).toHaveAttribute("href", "/banks/ib-chemistry-hl");
    const skyline = container.querySelector("svg.footer-skyline");
    expect(skyline).toHaveAttribute("aria-hidden", "true");
    expect(skyline?.querySelectorAll("path")).toHaveLength(1);
    expect(skyline?.querySelector("path.footer-skyline-fill")?.getAttribute("d")?.length).toBeGreaterThan(100);
    expect(container.querySelector(".footer-wordmark")).toHaveAttribute("aria-hidden", "true");
    const mark = container.querySelector(".footer-mark");
    expect(mark).toContainElement(skyline as HTMLElement);
    expect(mark).toContainElement(container.querySelector(".footer-wordmark") as HTMLElement);
    expect(container.querySelector(".site-footer")?.firstElementChild).not.toBe(skyline);
  });

  it("stands the wordmark on the skyline's ground line", () => {
    // The skyline path's ground is at y=118 of a 140-unit viewBox; the wordmark's baseline sits .128em below its box.
    const css = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");
    const rule = css.match(/\.footer-mark \.footer-skyline \{([^}]*)\}/)?.[1] ?? "";
    expect(rule).toMatch(/bottom: calc\(-\.128em - max\(var\(--sky-h\) \* 22 \/ 140, 100vw \* 22 \/ 1440\)\)/);
    expect(rule).toMatch(/height: var\(--sky-h\)/);
  });

  it("draws the skyline as a soft solid silhouette behind solid letters", () => {
    const css = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");
    expect(css).not.toContain("footer-skyline-line");
    expect(css).toMatch(/\.footer-mark \.footer-skyline-fill \{[^}]*fill: color-mix\(in srgb, var\(--ink\) 5%, transparent\)/);
    const wordmark = css.match(/\.footer-mark \.footer-wordmark \{([^}]*)\}/)?.[1] ?? "";
    expect(wordmark).toMatch(/color: color-mix\(in srgb, var\(--ink\) 17%, var\(--paper-warm\)\)/);
    expect(wordmark).not.toMatch(/background-clip/);
  });
});
