import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const track = vi.hoisted(() => vi.fn());
vi.mock("@/lib/product-analytics", () => ({ trackProductEvent: track }));

import { AnswerReviseLink, NotesTopicCard } from "@/components/NotesTopicCard";

// IntersectionObserver that fires only when the test says the element scrolled into view.
let observed: { callback: IntersectionObserverCallback; node: Element }[] = [];
class FakeObserver {
  constructor(private callback: IntersectionObserverCallback) {}
  observe(node: Element) { observed.push({ callback: this.callback, node }); }
  disconnect() { observed = observed.filter((entry) => entry.callback !== this.callback); }
  unobserve() {}
  takeRecords() { return []; }
}
const scrollIntoView = () => act(() => {
  for (const { callback, node } of [...observed]) callback([{ isIntersecting: true, intersectionRatio: 1, target: node } as unknown as IntersectionObserverEntry], {} as IntersectionObserver);
});

const view = { kind: "subtopic" as const, key: "subtopic:all:Moles", lessons: [{ href: "/l/1", item: "1.6", title: "The mole", minutes: 19 }], more: false };
const views = () => track.mock.calls.filter(([name]) => name === "notes_card_view" || name === "answer_revise_view");

beforeEach(() => { observed = []; vi.stubGlobal("IntersectionObserver", FakeObserver); });
afterEach(() => { vi.unstubAllGlobals(); track.mockClear(); window.sessionStorage.clear(); });

describe("NotesTopicCard views", () => {
  it("counts a view only once the card is on screen, and once per choice across remounts", () => {
    const sent = new Set<string>();
    const first = render(<NotesTopicCard bank="ib-chemistry-hl" view={view} courseHref="/n" sentViews={sent} />);
    expect(views()).toHaveLength(0); // rendered below the fold: not a view
    scrollIntoView();
    expect(track).toHaveBeenCalledWith("notes_card_view", { bank: "ib-chemistry-hl", kind: "subtopic", lessons: 1 });
    first.unmount();
    render(<NotesTopicCard bank="ib-chemistry-hl" view={view} courseHref="/n" sentViews={sent} />);
    scrollIntoView();
    expect(views()).toHaveLength(1);
  });

  it("never counts a card the student already closed this session", () => {
    window.sessionStorage.setItem("ppp-notes-card-hidden:ib-chemistry-hl", "1");
    render(<NotesTopicCard bank="ib-chemistry-hl" view={view} courseHref="/n" sentViews={new Set()} />);
    scrollIntoView();
    expect(views()).toHaveLength(0);
    expect(screen.queryByRole("region", { name: "Revise this topic" })).toBeNull();
  });

  it("hands focus on when the close button disappears", () => {
    const onClosed = vi.fn();
    render(<NotesTopicCard bank="ib-chemistry-hl" view={view} courseHref="/n" sentViews={new Set()} onClosed={onClosed} />);
    fireEvent.click(screen.getByRole("button", { name: "Hide revision notes" }));
    expect(onClosed).toHaveBeenCalledTimes(1);
    expect(track).toHaveBeenCalledWith("notes_card_dismiss", { bank: "ib-chemistry-hl", kind: "subtopic" });
  });
});

describe("AnswerReviseLink views", () => {
  it("reports the strip once it is seen, once per question", () => {
    const sent = new Set<string>();
    const strip = <AnswerReviseLink bank="ib-sl" href="/l/2-6" label="Quadratics" questionId="q1" sentViews={sent} lesson={{ href: "/l/2-6", item: "2.6", title: "Quadratics", minutes: 18 }} />;
    const first = render(strip);
    expect(views()).toHaveLength(0);
    scrollIntoView();
    expect(track).toHaveBeenCalledWith("answer_revise_view", { bank: "ib-sl", lesson: "2.6" });
    first.unmount();
    render(strip);
    scrollIntoView();
    expect(views()).toHaveLength(1);
  });
});
