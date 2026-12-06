import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SubjectCatalogue } from "@/components/SubjectCatalogue";
import { PRACTICE_MODE_KEY } from "@/components/QualificationTabs";
import { getAvailableBanks } from "@/lib/banks";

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
});
