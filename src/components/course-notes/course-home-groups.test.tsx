// Grouped course homes (IB History): units sit under their paper, Paper 3 regions under the HL group, and a student's
// chosen options (saved per device) narrow the page to their own units plus the exam skills.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { getCourse, type Course } from "@/lib/course-notes/course";
import { clientCourse } from "@/lib/course-notes/client-course";
import { CourseNotesProvider } from "./notes-context";
import { resetPersistedStoresForTests } from "./persisted-store";
import { CourseHome } from "./CourseHome";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

const course = getCourse("ib-history") as Course;
const home = () => <CourseNotesProvider course={clientCourse(course)}><CourseHome course={course} /></CourseNotesProvider>;
const unit = (name: string) => screen.queryByRole("heading", { level: 2, name });

beforeEach(() => {
  window.localStorage.clear();
  resetPersistedStoresForTests();
});
afterEach(cleanup);

describe("grouped course home", () => {
  it("groups units by paper, with Paper 3 regions as subgroups, at HL", () => {
    window.localStorage.setItem("notes-level:ib-history", "HL");
    render(home());
    const paper1 = screen.getByRole("region", { name: "Paper 1: sources" });
    expect(within(paper1).getByRole("heading", { level: 2, name: "The move to global war" })).toBeTruthy();
    const paper3 = screen.getByRole("region", { name: "Paper 3: HL regional option" });
    expect(within(paper3).getByRole("heading", { level: 3, name: "History of Europe" })).toBeTruthy();
    expect(within(paper3).getByRole("heading", { level: 2, name: /^Diplomacy in Europe/ })).toBeTruthy();
    expect(screen.getByText(/^Grouped by paper\./)).toBeTruthy();
  });

  it("hides the HL-only Paper 3 group in the SL view", async () => {
    window.localStorage.setItem("notes-level:ib-history", "SL");
    render(home());
    await vi.waitFor(() => expect(screen.queryByRole("region", { name: "Paper 3: HL regional option" })).toBeNull());
    expect(screen.getByRole("region", { name: "Paper 2: essays" })).toBeTruthy();
  });

  it("shows only the chosen options and the exam skills, and can show every option again", async () => {
    window.localStorage.setItem("notes-level:ib-history", "HL");
    const user = userEvent.setup();
    render(home());
    await user.click(screen.getByRole("button", { name: "Choose my options" }));
    const picker = screen.getByRole("region", { name: "Choose your options" });
    await user.click(within(picker).getByRole("checkbox", { name: /Rights and protest/ }));
    await user.click(within(picker).getByRole("checkbox", { name: /Authoritarian states/ }));
    expect(within(picker).getByText(/1 of 1 chosen/)).toBeTruthy();
    await user.click(within(picker).getByRole("button", { name: "Done" }));

    expect(unit("Rights and protest")).toBeTruthy();
    expect(unit("The move to global war")).toBeNull();
    expect(unit("Paper 1 source skills")).toBeTruthy(); // core units always show
    expect(screen.queryByRole("region", { name: "Paper 3: HL regional option" })?.textContent ?? "").not.toMatch(/Diplomacy in Europe/);
    expect(window.localStorage.getItem("notes-options:ib-history")).toMatch(/^"?5,17"?$/);

    await user.click(screen.getByRole("button", { name: "Show every option" }));
    expect(unit("The move to global war")).toBeTruthy();
  });
});
