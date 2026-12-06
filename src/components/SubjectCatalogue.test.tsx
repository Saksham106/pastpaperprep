import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SubjectCatalogue } from "@/components/SubjectCatalogue";
import { PRACTICE_MODE_KEY, QUALIFICATION_KEY } from "@/components/QualificationTabs";
import { getAvailableBanks } from "@/lib/banks";

const visibleRegion = () => screen.getAllByRole("region").find((region) => !region.hidden)!;

describe("SubjectCatalogue", () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 404 })));
  });

  it("keeps Practice on topics, even when the public picker remembered Full papers", async () => {
    window.localStorage.setItem(PRACTICE_MODE_KEY, "papers");
    const { container } = render(<SubjectCatalogue topicsOnly accessibleBanks={[]} availableBanks={getAvailableBanks()} />);
    expect(screen.queryByRole("radio", { name: "Full past papers" })).toBeNull();
    await waitFor(() => expect(container.querySelector("[data-mode]")).toHaveAttribute("data-mode", "topics"));
  });

  it("still offers both modes where the switch belongs", () => {
    render(<SubjectCatalogue accessibleBanks={[]} availableBanks={getAvailableBanks()} />);
    expect(screen.getByRole("radio", { name: "Full past papers" })).toBeInTheDocument();
  });

  it("with a heading, swaps the board tabs for a menu that remembers the pick", async () => {
    render(<SubjectCatalogue topicsOnly heading={<h1>Topic practice</h1>} accessibleBanks={[]} availableBanks={getAvailableBanks()} />);
    expect(screen.getByRole("heading", { level: 1, name: "Topic practice" })).toBeInTheDocument();
    expect(screen.queryByRole("tablist")).toBeNull();
    const button = screen.getByRole("button", { name: "Board: Cambridge IGCSE" });
    expect(button).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(button);
    const menu = screen.getByRole("menu", { name: "Choose a board" });
    expect(within(menu).getByRole("menuitemradio", { name: /Cambridge IGCSE/ })).toHaveAttribute("aria-checked", "true");
    await waitFor(() => expect(within(menu).getByRole("menuitemradio", { name: /Cambridge IGCSE/ })).toHaveFocus());
    expect(within(menu).getByRole("menuitemradio", { name: /IB Diploma/ })).toHaveTextContent(/\d+ subjects?/);
    // Arrow keys move through the boards; Enter picks one.
    act(() => { fireEvent.keyDown(document.activeElement!, { key: "End" }); });
    const last = within(menu).getAllByRole("menuitemradio").at(-1)!;
    expect(last).toHaveFocus();
    fireEvent.click(within(menu).getByRole("menuitemradio", { name: /IB Diploma/ }));
    expect(screen.getByRole("button", { name: "Board: IB Diploma" })).toHaveFocus();
    expect(screen.getByRole("menu", { hidden: true })).not.toBeVisible();
    expect(visibleRegion()).toHaveAccessibleName("IB Diploma");
    expect(window.localStorage.getItem(QUALIFICATION_KEY)).toBe("ib");
  });

  it("closes on Escape and opens on the board the student practised, without a plan", async () => {
    const ibBank = getAvailableBanks().find((bank) => bank.qualification === "International Baccalaureate")!;
    render(<SubjectCatalogue topicsOnly heading={<h1>Topic practice</h1>} practisedBanks={[ibBank.slug]} accessibleBanks={[]} availableBanks={getAvailableBanks()} />);
    const button = await screen.findByRole("button", { name: "Board: IB Diploma" });
    fireEvent.click(button);
    await waitFor(() => expect(screen.getByRole("menuitemradio", { name: /IB Diploma/ })).toHaveFocus());
    act(() => { fireEvent.keyDown(document.activeElement!, { key: "Escape" }); });
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(button).toHaveFocus();
  });
});
