import { render, screen, waitFor } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import type { ComponentProps } from "react";
import type Link from "next/link";
import { afterEach, describe, expect, it, vi } from "vitest";

// Expose the prefetch decision at the framework boundary, as IntentPrefetchLink.test.tsx does.
vi.mock("next/link", () => ({ useLinkStatus: () => ({ pending: false }), default: ({ prefetch, transitionTypes: _t, ...props }: Omit<ComponentProps<typeof Link>, "href"> & { href: string }) => <a {...props} data-prefetch={String(prefetch)} /> }));
import { CourseCards, type CourseGroup } from "./CourseCards";
import { RECENT_BANKS_KEY } from "@/lib/recent-banks";

const slugs = ["igcse", "ib-sl", "ib-hl", "ib-physics-hl", "ib-chemistry-sl", "ib-chemistry-hl"];
const groups: CourseGroup[] = [{ name: "Mathematics", tone: "math", rows: slugs.map((slug) => ({ slug, name: slug, topics: { href: `/banks/${slug}`, count: 10 } })) }];
const prefetchOf = (slug: string) => screen.getByRole("link", { name: `${slug}, practice by topic` }).getAttribute("data-prefetch");
const eagerCount = () => slugs.filter((slug) => prefetchOf(slug) === "null").length;

afterEach(() => window.localStorage.clear());

describe("CourseCards likely-bank prefetch", () => {
  it("server HTML never depends on stored banks", () => {
    const before = renderToString(<CourseCards groups={groups} included={["ib-hl"]} popular={["igcse"]} />);
    window.localStorage.setItem(RECENT_BANKS_KEY, JSON.stringify(["ib-sl"]));
    expect(renderToString(<CourseCards groups={groups} included={["ib-hl"]} popular={["igcse"]} />)).toBe(before);
    expect(before).not.toContain('data-prefetch="null"');
  });

  it("prefetches the recently opened bank on sight and leaves the rest to intent", async () => {
    window.localStorage.setItem(RECENT_BANKS_KEY, JSON.stringify(["ib-sl"]));
    render(<CourseCards groups={groups} popular={["igcse"]} />);
    await waitFor(() => expect(prefetchOf("ib-sl")).toBe("null"));
    expect(prefetchOf("igcse")).toBe("false");
    expect(eagerCount()).toBe(1);
  });

  it("caps included banks at four", async () => {
    render(<CourseCards groups={groups} included={slugs} />);
    await waitFor(() => expect(eagerCount()).toBe(4));
  });

  it("falls back to popular banks with no history", async () => {
    render(<CourseCards groups={groups} popular={["igcse", "ib-hl"]} />);
    await waitFor(() => expect(eagerCount()).toBe(2));
    expect(prefetchOf("igcse")).toBe("null");
    expect(prefetchOf("ib-hl")).toBe("null");
  });
});
