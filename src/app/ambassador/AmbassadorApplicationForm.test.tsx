import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { submitAmbassadorApplication } = vi.hoisted(() => ({ submitAmbassadorApplication: vi.fn() }));
vi.mock("./actions", () => ({ submitAmbassadorApplication }));
import { AmbassadorApplicationForm } from "./AmbassadorApplicationForm";

async function fillStepOne(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText("Your name"), "Asha Rao");
  await user.type(screen.getByLabelText("Country"), "India");
  await user.type(screen.getByLabelText("School"), "Example School");
  await user.selectOptions(screen.getByLabelText("Course"), "ib");
  await user.type(screen.getByLabelText("Year or grade"), "DP1");
  await user.selectOptions(screen.getByLabelText("Final exams in"), "2028");
}

async function fillStepTwo(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText(/How would you get students/), "I run the maths club at my school.");
  await user.click(screen.getByLabelText(/13 or older/));
}

describe("AmbassadorApplicationForm", () => {
  beforeEach(() => submitAmbassadorApplication.mockReset());

  it("starts on step 1 and keeps step 2 out of the browser's checks until it's shown", () => {
    render(<AmbassadorApplicationForm examYears={[2027, 2028]} />);
    expect(screen.getByText("Step 1 of 2 · About you")).toBeInTheDocument();
    expect(screen.getByLabelText("Your name")).toBeVisible();
    expect(screen.getByLabelText(/How would you get students/)).not.toBeVisible();
    expect(screen.getByLabelText(/How would you get students/)).not.toBeRequired();
  });

  it("stays on step 1 while a step 1 field is empty", async () => {
    const user = userEvent.setup();
    render(<AmbassadorApplicationForm examYears={[2027, 2028]} />);
    await user.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByText("Step 1 of 2 · About you")).toBeInTheDocument();
    expect(submitAmbassadorApplication).not.toHaveBeenCalled();
  });

  it("moves to step 2 without sending, and Back keeps the answers", async () => {
    const user = userEvent.setup();
    render(<AmbassadorApplicationForm examYears={[2027, 2028]} />);
    await fillStepOne(user);
    await user.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByText("Step 2 of 2 · Your plan")).toBeInTheDocument();
    expect(screen.getByLabelText(/How would you get students/)).toHaveFocus();
    expect(screen.getByLabelText(/How would you get students/)).toBeRequired();
    expect(submitAmbassadorApplication).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Back" }));
    expect(screen.getByLabelText("Your name")).toHaveFocus();
    expect(screen.getByLabelText("Your name")).toHaveValue("Asha Rao");
    expect(screen.getByLabelText("Final exams in")).toHaveValue("2028");
  });

  it("can go back from a half-written step 2 and move forward again", async () => {
    const user = userEvent.setup();
    render(<AmbassadorApplicationForm examYears={[2027, 2028]} />);
    await fillStepOne(user);
    await user.click(screen.getByRole("button", { name: "Next" }));
    await user.type(screen.getByLabelText(/How would you get students/), "Too short");
    await user.click(screen.getByRole("button", { name: "Back" }));
    await user.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByText("Step 2 of 2 · Your plan")).toBeInTheDocument();
    expect(screen.getByLabelText(/How would you get students/)).toHaveValue("Too short");
  });

  it("sends every answer from both steps", async () => {
    submitAmbassadorApplication.mockResolvedValue({ status: "submitted" });
    const user = userEvent.setup();
    render(<AmbassadorApplicationForm examYears={[2027, 2028]} />);
    await fillStepOne(user);
    await user.click(screen.getByRole("button", { name: "Next" }));
    await fillStepTwo(user);
    await user.click(screen.getByRole("button", { name: "Send application" }));
    expect(await screen.findByText("Application sent")).toBeInTheDocument();
    const form = submitAmbassadorApplication.mock.calls[0][1] as FormData;
    expect(Object.fromEntries(form)).toEqual({
      fullName: "Asha Rao", country: "India", school: "Example School", board: "ib", yearGroup: "DP1",
      finalExamsYear: "2028", pitch: "I run the maths club at my school.", guardianOk: "on",
    });
  });

  it("reopens step 1 with the answers kept when the server rejects a step 1 field", async () => {
    submitAmbassadorApplication.mockResolvedValue({
      status: "error", message: "Enter your school's name.", field: "school",
      values: { fullName: "Asha Rao", country: "India", school: "", board: "ib", yearGroup: "DP1", finalExamsYear: "2028", pitch: "I run the maths club at my school.", guardianOk: true },
    });
    const user = userEvent.setup();
    render(<AmbassadorApplicationForm examYears={[2027, 2028]} />);
    await fillStepOne(user);
    await user.click(screen.getByRole("button", { name: "Next" }));
    await fillStepTwo(user);
    await user.click(screen.getByRole("button", { name: "Send application" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Enter your school's name.");
    await waitFor(() => expect(screen.getByText("Step 1 of 2 · About you")).toBeInTheDocument());
    expect(screen.getByLabelText("Course")).toHaveValue("ib");
    expect(screen.getByLabelText(/How would you get students/)).toHaveValue("I run the maths club at my school.");
  });

  it("stays on step 2 for errors there or without a field", async () => {
    submitAmbassadorApplication.mockResolvedValue({ status: "error", message: "Your session has ended.", signedOut: true, values: { fullName: "Asha Rao", pitch: "I run the maths club at my school.", guardianOk: true } });
    const user = userEvent.setup();
    render(<AmbassadorApplicationForm examYears={[2027, 2028]} />);
    await fillStepOne(user);
    await user.click(screen.getByRole("button", { name: "Next" }));
    await fillStepTwo(user);
    await user.click(screen.getByRole("button", { name: "Send application" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Your session has ended. Sign in in a new tab, then send again here.");
    const link = screen.getByRole("link", { name: "Sign in in a new tab" });
    expect(link).toHaveAttribute("href", "/login?next=/ambassador");
    expect(link).toHaveAttribute("target", "_blank");
    expect(screen.getByLabelText(/How would you get students/)).toHaveValue("I run the maths club at my school.");
    expect(screen.getByText("Step 2 of 2 · Your plan")).toBeInTheDocument();
  });
});
