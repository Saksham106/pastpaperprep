import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CourseCards, PAPERS_COMING_SOON, type CourseGroup } from "@/components/CourseCards";

const topicsOnly: CourseGroup[] = [{ name: "Physics", tone: "physics", rows: [{ slug: "cbse-12-physics", name: "Class 12 Physics", topics: { href: "/banks/cbse-12-physics", count: 1773 } }] }];
const withPapers: CourseGroup[] = [{ name: "Physics", tone: "physics", rows: [{ slug: "igcse-physics-0625", name: "Physics 0625", topics: { href: "/banks/igcse-physics-0625", count: 900 }, papers: { href: "/past-papers/igcse-physics-0625", count: 120 } }] }];

describe("CourseCards full-papers note", () => {
  it("says full papers are coming when a board has none, instead of only repeating the topic links", () => {
    render(<CourseCards groups={topicsOnly} papersSoon={PAPERS_COMING_SOON.cbse} />);
    expect(screen.getByRole("note")).toHaveTextContent("Full CBSE papers are coming soon. Practise by chapter below for now.");
    expect(screen.getByRole("link", { name: /Class 12 Physics, practice by topic/ })).toHaveAttribute("href", "/banks/cbse-12-physics");
  });

  it("shows no note once the board has full papers, or when none is given", () => {
    const { rerender } = render(<CourseCards groups={withPapers} papersSoon={PAPERS_COMING_SOON.cbse} />);
    expect(screen.queryByRole("note")).toBeNull();
    rerender(<CourseCards groups={topicsOnly} />);
    expect(screen.queryByRole("note")).toBeNull();
  });
});
