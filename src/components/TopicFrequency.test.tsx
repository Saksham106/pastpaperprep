import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/product-analytics", () => ({ trackProductEvent: vi.fn() }));

import { NotesTopicCard } from "@/components/NotesTopicCard";
import { TopicFrequencyFallback, TopicFrequencyLine } from "@/components/TopicFrequency";

const sentence = { lead: "On almost every paper.", marks: "About 6 marks on Paper 2 and 16 on Paper 4.", detail: "Paper 2: 11 of the last 12 (November 2024 to June 2026)" };
const view = { kind: "topic" as const, key: "topic:extended:Trigonometry", lessons: [{ href: "/l/6-1", item: "6.1", title: "Pythagoras' theorem", minutes: 17 }], more: false };

class NoObserver { observe() {} disconnect() {} unobserve() {} takeRecords() { return []; } }
beforeEach(() => { vi.stubGlobal("IntersectionObserver", NoObserver); window.sessionStorage.clear(); });
afterEach(() => vi.unstubAllGlobals());

describe("topic frequency line", () => {
  it("sits in the Revise this topic card, with the exact counts on hover", () => {
    render(<NotesTopicCard bank="igcse" view={view} courseHref="/notes" frequency={<TopicFrequencyLine sentence={sentence} />} />);
    const line = screen.getByText("On almost every paper.").closest("p")!;
    expect(line.textContent).toContain("About 6 marks on Paper 2 and 16 on Paper 4.");
    expect(line.getAttribute("title")).toBe(sentence.detail);
  });

  it("shows under the chips only when the card can't carry it", () => {
    const { rerender } = render(<TopicFrequencyFallback bank="igcse" sentence={sentence} cardShown />);
    expect(screen.queryByText("On almost every paper.")).toBeNull();
    rerender(<TopicFrequencyFallback bank="igcse" sentence={sentence} cardShown={false} />);
    expect(screen.getByText("On almost every paper.")).toBeTruthy();
    rerender(<TopicFrequencyFallback bank="igcse" sentence={null} cardShown={false} />);
    expect(screen.queryByText("On almost every paper.")).toBeNull();
  });

  it("moves under the chips once the card is closed", () => {
    render(<>
      <TopicFrequencyFallback bank="igcse" sentence={sentence} cardShown />
      <NotesTopicCard bank="igcse" view={view} courseHref="/notes" frequency={<TopicFrequencyLine sentence={sentence} />} />
    </>);
    expect(screen.getAllByText("On almost every paper.")).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Hide revision notes" }));
    expect(screen.getAllByText("On almost every paper.")).toHaveLength(1);
    expect(screen.getByText("On almost every paper.").closest("p")!.className).toContain("topic-frequency-plain");
  });
});
