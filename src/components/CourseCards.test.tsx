import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CourseCards, PAPERS_COMING_SOON, type CourseGroup } from "@/components/CourseCards";
import { onPracticeModeRequest } from "@/lib/practice-mode";

const topicsOnly: CourseGroup[] = [{ name: "Physics", tone: "physics", rows: [{ slug: "cbse-12-physics", name: "Class 12 Physics", topics: { href: "/banks/cbse-12-physics", count: 1773 } }] }];
const withPapers: CourseGroup[] = [{ name: "Physics", tone: "physics", rows: [{ slug: "igcse-physics-0625", name: "Physics 0625", topics: { href: "/banks/igcse-physics-0625", count: 900 }, papers: { href: "/past-papers/igcse-physics-0625", count: 120 } }] }];

describe("CourseCards full-papers empty state", () => {
  it("gives a board without full papers an empty state whose one button switches back to topic practice", () => {
    const { container } = render(<CourseCards groups={topicsOnly} papersSoon={PAPERS_COMING_SOON.cbse} />);
    expect(screen.getByRole("note")).toHaveTextContent("Full CBSE papers are coming soon.");
    // The cards are marked so Full papers mode hides them behind the empty state; By topic still shows them.
    expect(container.querySelector("[data-papers-empty='true']")).not.toBeNull();
    expect(screen.getByRole("link", { name: /Class 12 Physics, practice by topic/ })).toHaveAttribute("href", "/banks/cbse-12-physics");
    const requested = vi.fn();
    const stop = onPracticeModeRequest(requested);
    fireEvent.click(screen.getByRole("button", { name: "Practise by chapter" }));
    stop();
    expect(requested).toHaveBeenCalledWith("topics");
  });

  it("shows no empty state once the board has full papers, or when none is given", () => {
    const { container, rerender } = render(<CourseCards groups={withPapers} papersSoon={PAPERS_COMING_SOON.cbse} />);
    expect(screen.queryByRole("note")).toBeNull();
    expect(container.querySelector("[data-papers-empty]")).toBeNull();
    rerender(<CourseCards groups={topicsOnly} />);
    expect(screen.queryByRole("note")).toBeNull();
  });
});
