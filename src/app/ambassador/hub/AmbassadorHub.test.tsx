import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AmbassadorHub as Hub } from "@/lib/ambassador-hub";

const { sendAmbassadorClaim, withdrawAmbassadorClaim, saveAmbassadorCode, refresh } = vi.hoisted(() => ({
  sendAmbassadorClaim: vi.fn(), withdrawAmbassadorClaim: vi.fn(), saveAmbassadorCode: vi.fn(), refresh: vi.fn(),
}));
vi.mock("./actions", () => ({ sendAmbassadorClaim, withdrawAmbassadorClaim, saveAmbassadorCode }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
import { AmbassadorHub } from "./AmbassadorHub";

const both = { monthly: true, annual: true };

const base: Hub = {
  name: "Sam Example", country: "India", board: "a_level", linkCode: "c_0123456789abcdef01234567", vanityCode: null,
  signedUp: 9, practising: 4, bought: 1, pointsTotal: 14, pointsMonth: 6,
  recent: [{ kind: "friend_bought", points: 10, at: "2026-12-01T00:00:00Z" }],
  items: [
    { id: "t1", section: "reddit", kind: "thread", title: "How do you revise stats?", body: null, url: "https://www.reddit.com/r/example/1" },
    { id: "t2", section: "reddit", kind: "thread", title: "Best free past papers?", body: null, url: "https://www.reddit.com/r/example/2" },
  ],
  claims: [{ id: 7, activity: "reddit_reply", itemId: "t2", note: null, status: "pending", createdAt: "2026-12-10T00:00:00Z" }],
};

describe("AmbassadorHub", () => {
  beforeEach(() => { sendAmbassadorClaim.mockReset(); withdrawAmbassadorClaim.mockReset(); saveAmbassadorCode.mockReset(); refresh.mockReset(); });

  it("shows the level, points, distance to the next level and the ladder", () => {
    render(<AmbassadorHub discount={both} hub={base} subjects={["Mathematics 9709"]} />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Sam, you’re Bronze");
    expect(screen.getByText("11").closest("p")).toHaveTextContent("11 to Silver");
    const steps = screen.getAllByRole("listitem").filter((item) => item.getAttribute("data-level"));
    expect(steps.map((step) => step.getAttribute("data-state"))).toEqual(["done", "now", "ahead", "ahead"]);
    expect(within(steps[2]).getByText("11 to go")).toBeInTheDocument();
    expect(within(steps[3]).getByText("46 to go")).toBeInTheDocument();
    expect(steps[1]).toHaveAttribute("aria-current", "step");
  });

  it("shows referral counts only, the link and the friend discount", () => {
    render(<AmbassadorHub discount={both} hub={base} subjects={[]} />);
    expect(screen.getByText("c_0123456789abcdef01234567").closest("[title]")).toHaveAttribute("title", "https://pastpaperprep.com/invite/c_0123456789abcdef01234567");
    const counts = screen.getByText("Signed up").closest("dl")!;
    expect(counts).toHaveTextContent("Signed up9");
    expect(counts).toHaveTextContent("Practising4");
    expect(counts).toHaveTextContent("Bought1");
    const gift = screen.getByText("Your friends save").closest("p")!;
    expect(gift).toHaveTextContent("50% off a first month");
    expect(gift).toHaveTextContent("20% off a first year");
  });

  it("missions are compact rows that expand; social media has Reddit and TikTok & Instagram", async () => {
    const user = userEvent.setup();
    render(<AmbassadorHub discount={both} hub={base} subjects={[]} />);
    const social = screen.getByText("Social media").closest("details")!;
    expect(social).not.toHaveAttribute("open");
    await user.click(screen.getByText("Social media"));
    expect(social).toHaveAttribute("open");
    expect(within(social).getByRole("tab", { name: "Reddit" })).toHaveAttribute("aria-selected", "true");
    expect(within(social).getByText("How do you revise stats?")).toBeInTheDocument();
    await user.click(within(social).getByRole("tab", { name: "TikTok & Instagram" }));
    expect(within(social).getByText(/Start a new account or use your own/)).toBeInTheDocument();
    expect(screen.getByText("Partner with your school")).toBeInTheDocument();
  });

  it("Done sends a claim with an optional link; a sent one can be undone", async () => {
    const user = userEvent.setup();
    sendAmbassadorClaim.mockResolvedValue({ ok: true, message: "Sent." });
    withdrawAmbassadorClaim.mockResolvedValue({ ok: true, message: "Undone." });
    render(<AmbassadorHub discount={both} hub={base} subjects={[]} />);
    await user.click(screen.getByText("Social media"));
    const first = screen.getByText("How do you revise stats?").closest("li")!;
    await user.click(within(first).getByRole("button", { name: "Done" }));
    await user.type(within(first).getByPlaceholderText("Link to your post"), "https://reddit.com/x");
    await user.click(within(first).getByRole("button", { name: "Send" }));
    expect(sendAmbassadorClaim).toHaveBeenCalledWith({ activity: "reddit_reply", itemId: "t1", link: "https://reddit.com/x" });
    expect(refresh).toHaveBeenCalled();

    const second = screen.getByText("Best free past papers?").closest("li")!;
    expect(within(second).getByText("Sent")).toBeInTheDocument();
    await user.click(within(second).getByRole("button", { name: /Undo/ }));
    expect(withdrawAmbassadorClaim).toHaveBeenCalledWith(7);
  });

  it("asks which subject to add once a level unlocks one", async () => {
    const user = userEvent.setup();
    sendAmbassadorClaim.mockResolvedValue({ ok: true, message: "Sent." });
    render(<AmbassadorHub discount={both} hub={base} subjects={["Mathematics 9709", "Physics 9702"]} />);
    const pick = screen.getByLabelText(/Pick one/);
    await user.selectOptions(pick, "Physics 9702");
    await user.click(within(pick.closest("form")!).getByRole("button", { name: "Send" }));
    expect(sendAmbassadorClaim).toHaveBeenCalledWith({ activity: "subject_pick", note: "Physics 9702" });
  });

  it("no subject prompt at Starter, and a pending pick reads as on its way", () => {
    const { unmount } = render(<AmbassadorHub discount={both} hub={{ ...base, pointsTotal: 3 }} subjects={["Mathematics 9709"]} />);
    expect(screen.queryByLabelText(/Pick one/)).toBeNull();
    unmount();
    render(<AmbassadorHub discount={both} hub={{ ...base, claims: [{ id: 9, activity: "subject_pick", itemId: null, note: "Physics 9702", status: "pending", createdAt: "" }] }} subjects={[]} />);
    expect(screen.getByText("Adding Physics 9702.")).toBeInTheDocument();
  });

  it("Draft with Pepper opens Pepper with the thread", async () => {
    const user = userEvent.setup();
    const opened = vi.fn();
    window.addEventListener("pastpaperprep:pepper-open", opened);
    render(<AmbassadorHub discount={both} hub={base} subjects={[]} />);
    await user.click(screen.getByText("Social media"));
    const first = screen.getByText("How do you revise stats?").closest("li")!;
    await user.click(within(first).getByRole("button", { name: /Draft/ }));
    expect((opened.mock.calls[0][0] as CustomEvent).detail.ask).toContain("How do you revise stats?");
    window.removeEventListener("pastpaperprep:pepper-open", opened);
  });

  it("filters threads by community and pages long lists", async () => {
    const user = userEvent.setup();
    const thread = (n: number, sub: string) => ({ id: `${sub}${n}`, section: "reddit" as const, kind: "thread" as const, title: `${sub} thread ${n}`, body: `r/${sub}`, url: `https://www.reddit.com/r/${sub}/${n}` });
    const items = [
      { id: "c1", section: "reddit" as const, kind: "community" as const, title: "r/alpha", body: "Help first.", url: "https://www.reddit.com/r/alpha/" },
      { id: "c2", section: "reddit" as const, kind: "community" as const, title: "r/beta", body: "Strict on promotion.", url: "https://www.reddit.com/r/beta/" },
      ...Array.from({ length: 5 }, (_, n) => thread(n, "alpha")),
      ...Array.from({ length: 3 }, (_, n) => thread(n, "beta")),
    ];
    render(<AmbassadorHub discount={both} hub={{ ...base, items, claims: [] }} subjects={[]} />);
    await user.click(screen.getByText("Social media"));
    const social = screen.getByText("Social media").closest("details")!;
    expect(within(social).getAllByText(/ thread \d$/)).toHaveLength(6);
    await user.click(within(social).getByRole("button", { name: "Show more (2)" }));
    expect(within(social).getAllByText(/ thread \d$/)).toHaveLength(8);
    expect(within(social).getByRole("link", { name: "r/alpha" })).toHaveAttribute("href", "https://www.reddit.com/r/alpha/");
    await user.selectOptions(within(social).getByLabelText("Subreddit"), "r/beta");
    expect(within(social).getAllByText(/ thread \d$/).map((el) => el.textContent)).toEqual(["beta thread 0", "beta thread 1", "beta thread 2"]);
    expect(within(social).getByText("Strict on promotion.")).toBeInTheDocument();
    expect(within(social).queryByRole("button", { name: /Show more/ })).toBeNull();
  });

  it("a social claim needs the link to the post", async () => {
    const user = userEvent.setup();
    render(<AmbassadorHub discount={both} hub={{ ...base, claims: [] }} subjects={[]} />);
    await user.click(screen.getByText("Social media"));
    const first = screen.getByText("How do you revise stats?").closest("li")!;
    await user.click(within(first).getByRole("button", { name: "Done" }));
    expect(within(first).getByRole("button", { name: "Send" })).toBeDisabled();
    await user.type(within(first).getByPlaceholderText("Link to your post"), "https://reddit.com/x");
    expect(within(first).getByRole("button", { name: "Send" })).toBeEnabled();
  });

  it("level rewards show in our own tooltip, not the browser's", () => {
    render(<AmbassadorHub discount={both} hub={base} subjects={[]} />);
    const gold = screen.getAllByRole("listitem").find((item) => item.getAttribute("data-level") === "gold")!;
    expect(gold).not.toHaveAttribute("title");
    expect(gold).toHaveAccessibleDescription(/internship programme/);
  });

  it("the friend message can be edited before copying", async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    render(<AmbassadorHub discount={both} hub={base} subjects={[]} />);
    await user.click(screen.getByText("Bring friends"));
    const friends = screen.getByText("Bring friends").closest("details")!;
    await user.click(within(friends).getByRole("button", { name: "Edit" }));
    const box = within(friends).getByLabelText("Edit before copying");
    await user.clear(box);
    await user.type(box, "Try this: my link");
    await user.click(within(friends).getByRole("button", { name: "Copy message" }));
    expect(writeText).toHaveBeenCalledWith("Try this: my link");
  });

  it("missions are just ideas: an own idea is sent with what they did", async () => {
    const user = userEvent.setup();
    sendAmbassadorClaim.mockResolvedValue({ ok: true, message: "Sent." });
    render(<AmbassadorHub discount={both} hub={base} subjects={[]} />);
    expect(screen.getByText(/Anything that spreads the word counts/)).toBeInTheDocument();
    await user.click(screen.getByText("Your own idea", { selector: "b" }));
    const own = screen.getByText("Your own idea", { selector: "b" }).closest("details")!;
    await user.type(within(own).getByLabelText("What you did"), "Posters in the library");
    await user.click(within(own).getByRole("button", { name: "Send" }));
    expect(sendAmbassadorClaim).toHaveBeenCalledWith({ activity: "other", note: "Posters in the library", link: "" });
  });

  it("promises only the friend discounts checkout can give", () => {
    const { unmount } = render(<AmbassadorHub discount={{ monthly: false, annual: false }} hub={base} subjects={[]} />);
    expect(screen.queryByText("Your friends save")).toBeNull();
    expect(screen.queryByText(/% off/)).toBeNull();
    unmount();
    render(<AmbassadorHub discount={{ monthly: true, annual: false }} hub={base} subjects={[]} />);
    expect(screen.getByText("Your friends save").closest("p")).not.toHaveTextContent("first year");
    expect(screen.getAllByText(/50% off a first month/).length).toBeGreaterThan(0);
  });

  it("a new short code updates the message to copy, keeping their edits", async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    const { rerender } = render(<AmbassadorHub discount={both} hub={{ ...base, vanityCode: "oldcode" }} subjects={[]} />);
    await user.click(screen.getByText("Bring friends"));
    const friends = screen.getByText("Bring friends").closest("details")!;
    await user.click(within(friends).getByRole("button", { name: "Edit" }));
    const box = within(friends).getByLabelText("Edit before copying");
    await user.clear(box);
    await user.type(box, "Join me: https://pastpaperprep.com/invite/oldcode");
    rerender(<AmbassadorHub discount={both} hub={{ ...base, vanityCode: "newcode" }} subjects={[]} />);
    await user.click(within(friends).getByRole("button", { name: "Copy message" }));
    expect(writeText).toHaveBeenLastCalledWith("Join me: https://pastpaperprep.com/invite/newcode");
  });

  it("claims a short code", async () => {
    const user = userEvent.setup();
    saveAmbassadorCode.mockResolvedValue({ ok: true, message: "Saved.", code: "samx" });
    render(<AmbassadorHub discount={both} hub={base} subjects={[]} />);
    await user.click(screen.getByRole("button", { name: "Pick a short code" }));
    await user.type(screen.getByLabelText("Your code"), "samx");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(saveAmbassadorCode).toHaveBeenCalledWith("samx");
  });
});
