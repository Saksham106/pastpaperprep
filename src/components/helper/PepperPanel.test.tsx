import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const track = vi.hoisted(() => vi.fn());
const guestAnalyticsId = vi.hoisted(() => vi.fn((): string | undefined => undefined));
const auth = vi.hoisted(() => ({
  user: { id: "u1" } as { id: string } | null,
  listeners: [] as Array<(event: string, session: { user: { id: string } } | null) => void>,
}));
const creditsClient = vi.hoisted(() => ({ load: vi.fn(async (): Promise<unknown> => null) }));
vi.mock("@/lib/helper/credits-client", () => ({ loadHelperCredits: creditsClient.load }));
// The PDF viewer the browser uses to count pages before upload.
vi.mock("@/lib/paper-pdf-library", () => ({
  loadPaperPdfLibrary: async () => ({ GlobalWorkerOptions: {}, getDocument: () => ({ promise: Promise.resolve({ numPages: 2 }), destroy: async () => {} }) }),
}));
// Mermaid draws on the page in a real browser; here it returns a fixed drawing.
vi.mock("@/components/helper/mermaid", () => ({ renderMermaid: async () => "<svg viewBox=\"0 0 1 1\"><text>drawn</text></svg>" }));
vi.mock("@/lib/product-analytics", () => ({ trackProductEvent: track, browserGuestAnalyticsId: guestAnalyticsId }));
// A plain anchor, like the AA snapshot test: navigation is observed through the click it receives.
vi.mock("next/link", () => ({
  useLinkStatus: () => ({ pending: false }),
  default: ({ href, children, ...rest }: { href: string; children: ReactNode }) => <a href={href} {...rest}>{children}</a>,
}));
vi.mock("@/lib/supabase/browser", () => ({
  createClient: () => ({
    auth: {
      getSession: async () => ({ data: { session: auth.user ? { user: auth.user } : null } }),
      onAuthStateChange: (listener: (event: string, session: { user: { id: string } } | null) => void) => {
        auth.listeners.push(listener);
        return { data: { subscription: { unsubscribe: () => { auth.listeners = auth.listeners.filter((entry) => entry !== listener); } } } };
      },
    },
  }),
}));

import { forgetGuestChat, forgetSiteChat } from "@/components/helper/site-chat-memory";
import { PepperPanel } from "@/components/helper/PepperPanel";

function ndjson(events: unknown[]) {
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      // Split mid-line to check the reader buffers partial lines.
      const text = events.map((event) => JSON.stringify(event)).join("\n") + "\n";
      const half = Math.floor(text.length / 2);
      controller.enqueue(encoder.encode(text.slice(0, half)));
      controller.enqueue(encoder.encode(text.slice(half)));
      controller.close();
    },
  });
  return new Response(body, { status: 200 });
}

/** Records link clicks the way the worksheet guard sees them (capture phase), and stops jsdom navigating. */
function watchLinkClicks(block = false) {
  const clicks: string[] = [];
  const listener = (event: MouseEvent) => {
    const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
    if (!link) return;
    clicks.push(link.getAttribute("href") ?? "");
    event.preventDefault();
    if (block) event.stopPropagation();
  };
  document.addEventListener("click", listener, true);
  return { clicks, stop: () => document.removeEventListener("click", listener, true) };
}

const panel = (onNavigated = () => {}) => <PepperPanel onClose={() => {}} onNavigated={onNavigated} />;

describe("PepperPanel from the floating button (no question)", () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    vi.clearAllMocks();
    auth.user = { id: "u1" };
    auth.listeners = [];
    forgetSiteChat();
    forgetGuestChat();
    window.history.replaceState(null, "", "/");
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  it("sends a Draft with Pepper message once, as soon as the account is known", async () => {
    fetchMock.mockResolvedValue(ndjson([{ type: "text", text: "Here's a draft." }, { type: "done" }]));
    const ask = { id: 1, text: "Draft a Reddit reply to this thread: “Best way to revise?”" };
    const { rerender } = render(<PepperPanel onClose={() => {}} ask={ask} />);
    expect(await screen.findByText("Here's a draft.")).toBeInTheDocument();
    rerender(<PepperPanel onClose={() => {}} ask={ask} />);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body as string).messages.at(-1)).toEqual({ role: "user", text: ask.text });
  });

  it("lets signed-out visitors ask about the site, with no counter in the chat", async () => {
    auth.user = null;
    fetchMock.mockResolvedValueOnce(ndjson([
      { type: "text", text: "Every past paper is free." },
      { type: "done", guest: { left: 4, limit: 15 } },
    ]));
    render(panel());
    await userEvent.click(await screen.findByRole("button", { name: /^What's free\?/ }));
    expect(await screen.findByText("Every past paper is free.")).toBeInTheDocument();
    expect(JSON.parse(fetchMock.mock.calls[0][1].body as string).messages).toEqual([{ role: "user", text: "What can I use for free?" }]);
    expect(screen.queryByText(/free messages/)).not.toBeInTheDocument();
    expect(track).toHaveBeenCalledWith("helper_send", expect.objectContaining({ guest: true }));
  });

  it("asks a guest who has used this week's messages to sign up, keeping the chat", async () => {
    auth.user = null;
    fetchMock
      .mockResolvedValueOnce(ndjson([{ type: "text", text: "Plans start monthly." }, { type: "done", guest: { left: 0, limit: 15 } }]))
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: "That's this week's 15 free messages.", guest: { left: 0, limit: 15 }, signIn: true }), { status: 429 }));
    render(panel());
    await userEvent.type(await screen.findByRole("textbox"), "how much?{Enter}");
    expect(await screen.findByText("Plans start monthly.")).toBeInTheDocument();
    await userEvent.type(screen.getByRole("textbox"), "and yearly?{Enter}");
    expect(await screen.findByText(/Want to keep going\?/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Create free account" })).toBeInTheDocument();
    expect(screen.getByText("Plans start monthly.")).toBeInTheDocument();
    expect(screen.getByRole("textbox")).toBeDisabled();
    expect(track).toHaveBeenCalledWith("helper_limit", expect.objectContaining({ guest: true }));
  });

  it("keeps a guest's chat open when Pepper is only busy, so they can retry", async () => {
    auth.user = null;
    fetchMock
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: "Lots of visitors are asking right now. Sign in to keep going.", signIn: true }), { status: 503 }))
      .mockResolvedValueOnce(ndjson([{ type: "text", text: "Back now." }, { type: "done", guest: { left: 13, limit: 15 } }]));
    render(panel());
    await userEvent.type(await screen.findByRole("textbox"), "what's free?{Enter}");
    expect(await screen.findByRole("alert")).toHaveTextContent("Lots of visitors");
    expect(screen.getByRole("textbox")).toBeEnabled();
    expect(screen.getByRole("textbox")).toHaveValue("what's free?");
    expect(screen.queryByText(/Want to keep going\?/)).not.toBeInTheDocument();
    await userEvent.type(screen.getByRole("textbox"), "{Enter}");
    expect(await screen.findByText("Back now.")).toBeInTheDocument();
  });

  it("falls back to the sign-in panel when guest messages are unavailable", async () => {
    auth.user = null;
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ error: "Sign in to use the study helper.", signIn: true }), { status: 401 }));
    render(panel());
    await userEvent.type(await screen.findByRole("textbox"), "what's free?{Enter}");
    expect(await screen.findByRole("link", { name: "Create free account" })).toBeInTheDocument();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  });

  it("keeps a guest's chat when the panel reopens, and drops it once someone signs in", async () => {
    auth.user = null;
    fetchMock.mockResolvedValueOnce(ndjson([{ type: "text", text: "Hello guest." }, { type: "done", guest: { left: 4, limit: 15 } }]));
    const first = render(panel());
    await userEvent.type(await screen.findByRole("textbox"), "hi{Enter}");
    expect(await screen.findByText("Hello guest.")).toBeInTheDocument();
    first.unmount();
    const second = render(panel());
    expect(await screen.findByText("Hello guest.")).toBeInTheDocument();
    second.unmount();
    auth.user = { id: "u1" };
    render(panel());
    expect(await screen.findByRole("button", { name: /^Make a practice set/ })).toBeInTheDocument();
    expect(screen.queryByText("Hello guest.")).not.toBeInTheDocument();
  });

  it("opens a restored chat at its newest message, and a new chat at the top", async () => {
    auth.user = null;
    fetchMock.mockResolvedValueOnce(ndjson([{ type: "text", text: "Hello guest." }, { type: "done", guest: { left: 4, limit: 15 } }]));
    const first = render(panel());
    await userEvent.type(await screen.findByRole("textbox"), "hi{Enter}");
    await screen.findByText("Hello guest.");
    first.unmount();
    const height = vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockReturnValue(900);
    const { container } = render(panel());
    await screen.findByText("Hello guest.");
    const list = container.querySelector("[aria-live]") as HTMLElement;
    await waitFor(() => expect(list.scrollTop).toBe(900));
    await userEvent.click(screen.getByRole("button", { name: "New chat" }));
    expect(list.scrollTop).toBe(0);
    height.mockRestore();
  });

  it("fills the box from a starter without sending", async () => {
    render(panel());
    await userEvent.click(await screen.findByRole("button", { name: /^Find questions or a paper/ }));
    expect(screen.getByRole("textbox")).toHaveValue("Find me ");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("opens the file picker from Check my working", async () => {
    const click = vi.spyOn(HTMLInputElement.prototype, "click").mockImplementation(() => {});
    render(panel());
    await userEvent.click(await screen.findByRole("button", { name: /^Check my working/ }));
    expect(screen.getByRole("textbox")).toHaveValue("");
    expect(click.mock.contexts[0]).toMatchObject({ accept: "image/*,application/pdf", multiple: true });
    expect(fetchMock).not.toHaveBeenCalled();
    click.mockRestore();
  });

  it("streams the reply and opens the page by clicking its card, so link guards apply", async () => {
    const watch = watchLinkClicks();
    const onNavigated = vi.fn();
    fetchMock.mockResolvedValueOnce(ndjson([
      { type: "navigate", kind: "bank", path: "/banks/igcse?topic=Number&year=2024", label: "Number · 2024", bank: "igcse" },
      { type: "text", text: "Opened **Number** from 2024." },
      { type: "done", cost: 10 },
    ]));
    render(panel(onNavigated));
    await userEvent.type(await screen.findByRole("textbox"), "2024 number questions{Enter}");

    expect(await screen.findByText("Number")).toBeInTheDocument();
    await waitFor(() => expect(watch.clicks).toEqual(["/banks/igcse?topic=Number&year=2024"]));
    expect(screen.getByRole("link", { name: /Number · 2024/ })).toHaveAttribute("href", "/banks/igcse?topic=Number&year=2024");
    expect(onNavigated).toHaveBeenCalled();
    watch.stop();
  });

  it("shows a built practice set as a card to check and save, opened like any link", async () => {
    const watch = watchLinkClicks();
    const path = "/worksheets/build?bank=igcse&route=extended&from=2022&to=2024&t=t%3AAlgebra+and+graphs&size=q10&seed=42";
    fetchMock.mockResolvedValueOnce(ndjson([
      { type: "navigate", kind: "build", path, label: "10 questions · Algebra and graphs · 2022–2024 · 57 marks", bank: "igcse" },
      { type: "text", text: "Built it. Check it and save it to My worksheets." },
      { type: "done", cost: 10 },
    ]));
    render(panel());
    await userEvent.type(await screen.findByRole("textbox"), "10 algebra questions{Enter}");
    expect(await screen.findByText("Built · check and save")).toBeInTheDocument();
    await waitFor(() => expect(watch.clicks).toEqual([path]));
    watch.stop();
  });

  it("shows offered pages as choices and opens none of them", async () => {
    const watch = watchLinkClicks();
    fetchMock.mockResolvedValueOnce(ndjson([
      { type: "text", text: "That's 2026 May · Paper 2 · TZ1 · Question 3. It isn't in your plan." },
      { type: "navigate", kind: "page", path: "/past-papers/ib-physics-hl/2026-may-paper-2-tz1#q3", label: "Full past paper · Question 3", offer: true },
      { type: "navigate", kind: "page", path: "/pricing?from=pepper_locked", label: "Plans for IB Physics Higher Level", offer: true },
      { type: "done", rules: true },
    ]));
    render(panel());
    await userEvent.type(await screen.findByRole("textbox"), "2026 may paper 2 tz1 q3{Enter}");
    expect(await screen.findByRole("link", { name: /Full past paper · Question 3/ })).toHaveAttribute("href", "/past-papers/ib-physics-hl/2026-may-paper-2-tz1#q3");
    expect(screen.getByRole("link", { name: /Plans for IB Physics Higher Level/ })).toHaveAttribute("href", "/pricing?from=pepper_locked");
    expect(screen.queryByText("Opened")).not.toBeInTheDocument();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(watch.clicks).toEqual([]);
    watch.stop();
  });

  it("opens only one page per message", async () => {
    const watch = watchLinkClicks();
    fetchMock.mockResolvedValueOnce(ndjson([
      { type: "navigate", kind: "page", path: "/dashboard", label: "Banks" },
      { type: "navigate", kind: "page", path: "/pricing", label: "Plans" },
      { type: "text", text: "Done." },
      { type: "done", cost: 10 },
    ]));
    render(panel());
    await userEvent.type(await screen.findByRole("textbox"), "banks and plans{Enter}");
    expect(await screen.findByText("Done.")).toBeInTheDocument();
    await waitFor(() => expect(watch.clicks).toEqual(["/dashboard"]));
    expect(screen.queryByRole("link", { name: /Plans/ })).not.toBeInTheDocument();
    watch.stop();
  });

  it("never opens a page it may not open", async () => {
    const watch = watchLinkClicks();
    fetchMock.mockResolvedValueOnce(ndjson([
      { type: "navigate", kind: "page", path: "/admin", label: "Admin" },
      { type: "text", text: "Done." },
      { type: "done", cost: 10 },
    ]));
    render(panel());
    await userEvent.type(await screen.findByRole("textbox"), "open my account{Enter}");
    expect(await screen.findByText("Done.")).toBeInTheDocument();
    expect(watch.clicks).toEqual([]);
    watch.stop();
  });

  it("sends the path and chosen study filters only, never other query parameters", async () => {
    window.history.replaceState(null, "", "/banks/igcse?topic=Number&year=2024&worksheet=ws-123&utm_source=x&q=secret+search");
    fetchMock.mockResolvedValueOnce(ndjson([{ type: "text", text: "Sure." }, { type: "done", cost: 10 }]));
    render(panel());
    await userEvent.type(await screen.findByRole("textbox"), "harder ones{Enter}");
    await screen.findByText("Sure.");
    expect(JSON.parse(fetchMock.mock.calls[0][1].body as string).page).toBe("/banks/igcse?topic=Number&year=2024");
  });

  it("keeps the chat for the same account across reopening, sends opened pages as notes, and clears on request", async () => {
    fetchMock.mockResolvedValueOnce(ndjson([
      { type: "navigate", kind: "bank", path: "/banks/ib-hl/topics/calculus", label: "Calculus" },
      { type: "text", text: "Here you go." },
      { type: "done", cost: 10 },
    ]));
    const watch = watchLinkClicks();
    const first = render(panel());
    await userEvent.type(await screen.findByRole("textbox"), "AA HL calculus{Enter}");
    await screen.findByText("Here you go.");
    first.unmount();

    fetchMock.mockResolvedValueOnce(ndjson([{ type: "text", text: "Sure." }, { type: "done", cost: 10 }]));
    render(panel());
    expect(await screen.findByText("AA HL calculus")).toBeInTheDocument();
    await userEvent.type(screen.getByRole("textbox"), "only 2023{Enter}");
    await screen.findByText("Sure.");
    const sent = JSON.parse(fetchMock.mock.calls[1][1].body as string);
    expect(sent.messages[1]).toEqual({ role: "assistant", text: "Here you go.\n[Opened Calculus: /banks/ib-hl/topics/calculus]" });

    await userEvent.click(screen.getByRole("button", { name: "New chat" }));
    expect(screen.queryByText("AA HL calculus")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Find questions or a paper/ })).toBeInTheDocument();
    watch.stop();
  });

  it("never shows or sends one account's chat to another", async () => {
    fetchMock.mockResolvedValueOnce(ndjson([{ type: "text", text: "Answer for A." }, { type: "done", cost: 10 }]));
    const first = render(panel());
    await userEvent.type(await screen.findByRole("textbox"), "message from A{Enter}");
    await screen.findByText("Answer for A.");
    first.unmount();

    auth.user = { id: "u2" };
    fetchMock.mockResolvedValueOnce(ndjson([{ type: "text", text: "Answer for B." }, { type: "done", cost: 10 }]));
    render(panel());
    await userEvent.type(await screen.findByRole("textbox"), "message from B{Enter}");
    await screen.findByText("Answer for B.");
    expect(screen.queryByText("message from A")).not.toBeInTheDocument();
    expect(JSON.parse(fetchMock.mock.calls[1][1].body as string).messages).toEqual([{ role: "user", text: "message from B" }]);
  });

  it("drops a reply still streaming when the account changes", async () => {
    let finish: () => void = () => {};
    const encoder = new TextEncoder();
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        finish = () => {
          controller.enqueue(encoder.encode(`${JSON.stringify({ type: "text", text: "Late answer for A." })}\n`));
          controller.close();
        };
      },
    });
    fetchMock.mockResolvedValueOnce(new Response(body, { status: 200 }));
    render(panel());
    await userEvent.type(await screen.findByRole("textbox"), "message from A{Enter}");
    expect(await screen.findByText("message from A")).toBeInTheDocument();

    await act(async () => { for (const listener of auth.listeners) listener("SIGNED_IN", { user: { id: "u2" } }); });
    await act(async () => { finish(); });
    expect(screen.queryByText("message from A")).not.toBeInTheDocument();
    expect(screen.queryByText("Late answer for A.")).not.toBeInTheDocument();
  });

  it("shows what Pepper is doing until the reply starts", async () => {
    let finish: () => void = () => {};
    const encoder = new TextEncoder();
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(encoder.encode(`${JSON.stringify({ type: "step", label: "Searching “vectors”" })}\n${JSON.stringify({ type: "step", label: "Checking IGCSE Maths 0580" })}\n`));
        finish = () => {
          controller.enqueue(encoder.encode(`${JSON.stringify({ type: "text", text: "Here you go." })}\n${JSON.stringify({ type: "done", cost: 10 })}\n`));
          controller.close();
        };
      },
    });
    fetchMock.mockResolvedValueOnce(new Response(body, { status: 200 }));
    render(panel());
    await userEvent.type(await screen.findByRole("textbox"), "vectors{Enter}");
    expect(await screen.findByText("Checking IGCSE Maths 0580")).toBeInTheDocument();
    expect(screen.getByRole("list", { name: "Done so far" })).toHaveTextContent("Searching “vectors”");
    await act(async () => { finish(); });
    expect(await screen.findByText("Here you go.")).toBeInTheDocument();
    expect(screen.queryByText("Checking IGCSE Maths 0580")).not.toBeInTheDocument();
  });

  it("stops the reply the moment it is closed: nothing later opens or shows", async () => {
    const watch = watchLinkClicks();
    let finish: () => void = () => {};
    let signal: AbortSignal | undefined;
    const encoder = new TextEncoder();
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        finish = () => {
          try {
            controller.enqueue(encoder.encode(`${JSON.stringify({ type: "navigate", kind: "page", path: "/dashboard", label: "Banks" })}\n${JSON.stringify({ type: "text", text: "Late." })}\n`));
            controller.close();
          } catch {
            // Already cancelled by the abort.
          }
        };
      },
    });
    fetchMock.mockImplementationOnce(async (_url: string, init: RequestInit) => { signal = init.signal ?? undefined; return new Response(body, { status: 200 }); });
    const view = render(panel());
    await userEvent.type(await screen.findByRole("textbox"), "banks{Enter}");
    expect(await screen.findByText("banks")).toBeInTheDocument();

    view.rerender(<PepperPanel onClose={() => {}} onNavigated={() => {}} closing />);
    expect(signal?.aborted).toBe(true);
    expect(view.container.querySelector("section")).toHaveAttribute("inert");
    await act(async () => { finish(); });
    expect(watch.clicks).toEqual([]);
    expect(screen.queryByText("Late.")).not.toBeInTheDocument();
    watch.stop();
  });

  it("on phones, the handle and the expand button switch between half and full height", async () => {
    const onExpandedChange = vi.fn();
    const view = render(<PepperPanel onClose={() => {}} layout="phone" onExpandedChange={onExpandedChange} />);
    // Both the drag handle and the header button say "Full height"; either works.
    const [handle] = await screen.findAllByRole("button", { name: "Full height" });
    await userEvent.click(handle);
    expect(onExpandedChange).toHaveBeenCalledWith(true);
    view.rerender(<PepperPanel onClose={() => {}} layout="phone" expanded onExpandedChange={onExpandedChange} />);
    expect(screen.getAllByRole("button", { name: "Half height" })).toHaveLength(2);
  });

  it("when credits run out, says when they come back, offers packs and an upgrade, and gives the draft back", async () => {
    const out = { tier: "free", weekly: 150, planLeft: 0, packLeft: 0, resetsAt: "2026-11-30T12:00:00.000Z" };
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ error: "You've used this week's credits.", reason: "week", cost: 10, credits: out }), { status: 429 }));
    render(panel());
    await userEvent.type(await screen.findByRole("textbox"), "vectors{Enter}");
    expect(await screen.findByRole("alert")).toHaveTextContent("You've used this week's credits.");
    expect(screen.getByText(/Your weekly credits come back Mon/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Get more credits" })).toHaveAttribute("href", "/account#pepper-credits");
    expect(screen.getByRole("link", { name: "Upgrade" })).toHaveAttribute("href", "/pricing");
    expect(screen.getByRole("textbox")).toHaveValue("vectors");
    expect(track).toHaveBeenCalledWith("helper_limit", { surface: "site" });
  });

  it("keeps credits out of the chat while there are some left (they live on the account page)", async () => {
    creditsClient.load.mockResolvedValueOnce({ tier: "bank1", weekly: 700, planLeft: 20, packLeft: 0, resetsAt: "2026-11-30T12:00:00.000Z" });
    fetchMock.mockResolvedValueOnce(ndjson([{ type: "text", text: "Sure." }, { type: "done", cost: 10, credits: { tier: "bank1", weekly: 700, planLeft: 10, packLeft: 0, resetsAt: "2026-11-30T12:00:00.000Z" } }]));
    render(panel());
    await userEvent.type(await screen.findByRole("textbox"), "vectors{Enter}");
    expect(await screen.findByText("Sure.")).toBeInTheDocument();
    expect(screen.queryByText(/credits/)).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Get more credits" })).not.toBeInTheDocument();
  });
});

describe("PepperPanel files", () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    vi.clearAllMocks();
    auth.user = { id: "u1" };
    auth.listeners = [];
    forgetSiteChat();
    forgetGuestChat();
    window.history.replaceState(null, "", "/");
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  const pdf = () => new File(["%PDF-1.7 << /Type /Page >>"], "notes.pdf", { type: "application/pdf" });
  const fileInput = (container: HTMLElement) => container.querySelector<HTMLInputElement>('input[type="file"][multiple]')!;

  it("attaches a PDF with the + button, sends it with the message, and shows it in the chat", async () => {
    fetchMock.mockResolvedValueOnce(ndjson([{ type: "text", text: "Your notes cover vectors." }, { type: "done" }]));
    const { container } = render(panel());
    await waitFor(() => expect(screen.getByRole("button", { name: "Attach photos or PDFs" })).toBeEnabled());
    await userEvent.upload(fileInput(container), pdf());
    expect(await screen.findByText("2 pages")).toBeInTheDocument();
    await userEvent.type(screen.getByRole("textbox", { name: "Message Pepper" }), "What's in this?");
    await userEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(await screen.findByText("Your notes cover vectors.")).toBeInTheDocument();
    const body = JSON.parse(fetchMock.mock.calls[0][1].body as string) as { files: Array<{ name: string; dataUrl: string }>; messages: Array<{ text: string }> };
    expect(body.files).toEqual([{ name: "notes.pdf", dataUrl: expect.stringMatching(/^data:application\/pdf;base64,/) }]);
    expect(body.messages.at(-1)!.text).toBe("What's in this?");
    expect(screen.getByText("notes.pdf")).toBeInTheDocument();
    expect(screen.queryByText("2 pages")).not.toBeInTheDocument();
    expect(track).toHaveBeenCalledWith("helper_send", expect.objectContaining({ files: 1, pdfs: 1 }));
  });

  it("takes dropped files, refuses a fourth, and tells earlier turns' files to Pepper by name only", async () => {
    fetchMock.mockResolvedValue(ndjson([{ type: "text", text: "Got them." }, { type: "done" }]));
    const { container } = render(panel());
    await waitFor(() => expect(screen.getByRole("button", { name: "Attach photos or PDFs" })).toBeEnabled());
    const section = container.querySelector("section")!;
    const drop = (files: File[]) => act(async () => {
      const dataTransfer = { types: ["Files"], files, dropEffect: "none" };
      section.dispatchEvent(Object.assign(new Event("drop", { bubbles: true, cancelable: true }), { dataTransfer }));
    });
    await drop([pdf(), pdf(), pdf()]);
    expect(await screen.findAllByText("2 pages")).toHaveLength(3);
    expect(screen.getByRole("button", { name: "Attach photos or PDFs" })).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "Send" }));
    await screen.findByText("Got them.");
    await userEvent.type(screen.getByRole("textbox", { name: "Message Pepper" }), "And the second one?");
    await userEvent.click(screen.getByRole("button", { name: "Send" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    const second = JSON.parse(fetchMock.mock.calls[1][1].body as string) as { files?: unknown; messages: Array<{ text: string }> };
    expect(second.files).toBeUndefined();
    expect(second.messages[0].text).toBe('[I attached the PDF "notes.pdf", the PDF "notes.pdf", the PDF "notes.pdf" with this message.]');
  });

  it("asks signed-out visitors to make a free account before attaching", async () => {
    auth.user = null;
    render(panel());
    await userEvent.click(await screen.findByRole("button", { name: "Attach photos or PDFs" }));
    expect(await screen.findByText("Photos and PDFs come with a free account.")).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("PepperPanel visuals", () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    vi.clearAllMocks();
    auth.user = { id: "u1" };
    auth.listeners = [];
    forgetSiteChat();
    forgetGuestChat();
    window.history.replaceState(null, "", "/");
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  const svg = { kind: "svg", title: "y = x²", content: "<svg viewBox=\"0 0 10 10\"><path d=\"M0 10 Q5 -10 10 10\"/></svg>" };
  const flow = { kind: "mermaid", title: "Photosynthesis", content: "flowchart TD\n A --> B" };

  it("shows each visual in a sandboxed frame under the reply, and names it in later history", async () => {
    fetchMock.mockResolvedValue(ndjson([{ type: "artifact", artifact: svg }, { type: "artifact", artifact: flow }, { type: "text", text: "See the graph below." }, { type: "done" }]));
    render(panel());
    await userEvent.type(await screen.findByRole("textbox", { name: "Message Pepper" }), "Graph y = x²");
    await userEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(await screen.findByText("See the graph below.")).toBeInTheDocument();
    const graph = await screen.findByTitle("y = x²");
    expect(graph.tagName).toBe("IFRAME");
    // Scripts only: never allow-same-origin, so a visual can't reach the page, cookies or storage.
    expect(graph.getAttribute("sandbox")).toBe("allow-scripts");
    expect(graph.getAttribute("srcdoc")).toContain("M0 10 Q5 -10 10 10");
    expect(graph.getAttribute("srcdoc")).toContain("default-src 'none'");
    const diagram = await screen.findByTitle("Photosynthesis");
    await waitFor(() => expect(diagram.getAttribute("srcdoc")).toContain("<text>drawn</text>"));
    expect(track).toHaveBeenCalledWith("helper_result", expect.objectContaining({ visuals: 2, visualKinds: "svg,mermaid" }));

    await userEvent.type(screen.getByRole("textbox", { name: "Message Pepper" }), "Make it steeper");
    await userEvent.click(screen.getByRole("button", { name: "Send" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    const second = JSON.parse(fetchMock.mock.calls[1][1].body as string) as { messages: Array<{ role: string; text: string }> };
    expect(second.messages[1]).toEqual({ role: "assistant", text: "See the graph below.\n[Showed a svg visual \"y = x²\", a mermaid visual \"Photosynthesis\"]" });
    expect(JSON.stringify(second)).not.toContain("Q5 -10");
  });

  it("sizes the frame from its own height message only", async () => {
    fetchMock.mockResolvedValueOnce(ndjson([{ type: "artifact", artifact: svg }, { type: "text", text: "Here." }, { type: "done" }]));
    render(panel());
    await userEvent.type(await screen.findByRole("textbox", { name: "Message Pepper" }), "Graph it");
    await userEvent.click(screen.getByRole("button", { name: "Send" }));
    const frame = await screen.findByTitle("y = x²") as HTMLIFrameElement;
    const token = frame.getAttribute("srcdoc")!.match(/t="([0-9a-f]+)"/)![1];
    act(() => { window.dispatchEvent(new MessageEvent("message", { data: { pepperArtifact: token, height: 333 }, source: frame.contentWindow })); });
    expect(frame.style.height).toBe("333px");
    // Another window, or the wrong token, changes nothing.
    act(() => { window.dispatchEvent(new MessageEvent("message", { data: { pepperArtifact: token, height: 900 }, source: window })); });
    act(() => { window.dispatchEvent(new MessageEvent("message", { data: { pepperArtifact: "nope", height: 900 }, source: frame.contentWindow })); });
    expect(frame.style.height).toBe("333px");
  });
});

describe("PepperPanel web sources", () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    vi.clearAllMocks();
    auth.user = { id: "u1" };
    auth.listeners = [];
    forgetSiteChat();
    forgetGuestChat();
    window.history.replaceState(null, "", "/");
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  it("lists cited pages as links that open in a new tab, and names the sites in later history", async () => {
    fetchMock.mockResolvedValue(ndjson([
      { type: "text", text: "Cambridge's timetable puts Paper 2 on 4 May." },
      { type: "sources", sources: [{ url: "https://www.cambridgeinternational.org/timetable", title: "Exam timetables" }, { url: "https://www.savemyexams.com/x", title: "Rival" }] },
      { type: "done" },
    ]));
    render(panel());
    await userEvent.type(await screen.findByRole("textbox", { name: "Message Pepper" }), "When is paper 2?");
    await userEvent.click(screen.getByRole("button", { name: "Send" }));
    const link = await screen.findByRole("link", { name: /Exam timetables/ });
    expect(link).toHaveAttribute("href", "https://www.cambridgeinternational.org/timetable");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer nofollow");
    expect(screen.queryByText("Rival")).not.toBeInTheDocument();
    expect(track).toHaveBeenCalledWith("helper_result", expect.objectContaining({ sources: 1 }));

    await userEvent.type(screen.getByRole("textbox", { name: "Message Pepper" }), "And paper 4?");
    await userEvent.click(screen.getByRole("button", { name: "Send" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    const second = JSON.parse(fetchMock.mock.calls[1][1].body as string) as { messages: Array<{ text: string }> };
    expect(second.messages[1].text).toBe("Cambridge's timetable puts Paper 2 on 4 May.\n[Sources I cited: cambridgeinternational.org]");
  });
});
