import { readFileSync } from "node:fs";
import path from "node:path";
import { cleanup, render, screen } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, test, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ notFound: () => { throw new Error("NEXT_NOT_FOUND"); }, useRouter: () => ({ push: vi.fn() }), usePathname: () => "/" }));
vi.mock("@/lib/product-analytics", () => ({ trackProductEvent: vi.fn() }));
// The real manifest plus one published paid set, so the paid page can be checked for leaks.
vi.mock("@/data/predicted-papers/manifest.json", async () => {
  const real = JSON.parse(readFileSync(path.join(process.cwd(), "src/data/predicted-papers/manifest.json"), "utf8"));
  const igcse = real.subjects.find((s: { slug: string }) => s.slug === "igcse-maths-0580");
  const free = igcse.papers.find((p: { slug: string }) => p.slug === "paper-2-set-a");
  igcse.papers = [free, { ...free, slug: "paper-2-set-b", set: "B", free: false, published: true, sha256: "paid" }, { ...free, slug: "paper-2-set-c", set: "C", free: false, published: false, sha256: "soon" }];
  return { default: real };
});

const Hub = (await import("./page")).default;
const SubjectPage = (await import("./[subject]/page")).default;
const paperModule = await import("./[subject]/[paper]/page");
const PaperPage = paperModule.default;

const freePaper = JSON.parse(readFileSync(path.join(process.cwd(), "src/data/predicted-papers/igcse-maths-0580/paper-2-set-a.json"), "utf8"));
const firstStem: string = freePaper.questions[2].stem.split("\n")[0];

afterEach(cleanup);

describe("predicted papers pages", () => {
  test("hub lists the subject with its free paper", () => {
    render(<Hub />);
    expect(screen.getByRole("heading", { level: 1, name: "2027 predicted papers" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "IGCSE Maths 0580 free paper" }).getAttribute("href")).toBe("/predicted-papers/igcse-maths-0580/paper-2-set-a");
    expect(screen.getByRole("link", { name: "All IGCSE Maths 0580 papers" }).getAttribute("href")).toBe("/predicted-papers/igcse-maths-0580");
  });

  test("subject page: free, plan and coming-soon sets, usual topics and the disclaimer", async () => {
    render(await SubjectPage({ params: Promise.resolve({ subject: "igcse-maths-0580" }) }));
    expect(screen.getByText("Free")).toBeTruthy();
    expect(screen.getByText("With your plan")).toBeTruthy();
    expect(screen.getByText("Coming soon")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "What Paper 2 usually tests" })).toBeTruthy();
    expect(screen.getByText(/not made or endorsed by Cambridge/)).toBeTruthy();
  });

  test("free paper page renders the questions on the server", async () => {
    const html = renderToStaticMarkup(await PaperPage({ params: Promise.resolve({ subject: "igcse-maths-0580", paper: "paper-2-set-a" }) }));
    expect(firstStem.length).toBeGreaterThan(5);
    expect(html).toContain(firstStem);
    expect(html).toContain("Mark my paper");
    // Instructions as on the real front cover, printed with the paper.
    expect(html).toContain("Calculators must not be used");
    expect(html).toContain("List of formulas");
  });

  test("paid paper page carries structure only, no question text", async () => {
    const html = renderToStaticMarkup(await PaperPage({ params: Promise.resolve({ subject: "igcse-maths-0580", paper: "paper-2-set-b" }) }));
    expect(html).toContain("What this paper covers");
    expect(html).not.toContain(firstStem);
    expect(html).toContain("Loading the paper");
  });

  test("only published papers get static pages; others 404", async () => {
    const params = paperModule.generateStaticParams();
    expect(params).toContainEqual({ subject: "igcse-maths-0580", paper: "paper-2-set-b" });
    expect(params).not.toContainEqual({ subject: "igcse-maths-0580", paper: "paper-2-set-c" });
    await expect(PaperPage({ params: Promise.resolve({ subject: "igcse-maths-0580", paper: "paper-2-set-c" }) })).rejects.toThrow("NEXT_NOT_FOUND");
  });
});
