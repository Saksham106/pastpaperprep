import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { GradeCalculator } from "@/components/grade-calculator/GradeCalculator";

const SUBJECTS = [
  { slug: "igcse-biology-0610", name: "IGCSE Biology 0610", practiceHref: "/past-papers/igcse-biology-0610" },
  { slug: "igcse-maths-0580", name: "IGCSE Maths 0580" },
];

describe("GradeCalculator", () => {
  it("adds up IB points and flags a failed rule", () => {
    render(<GradeCalculator subjects={SUBJECTS} />);
    // Starting grades 6+5+5+6+6+5 = 33, EE B with TOK C gives 2.
    expect(screen.getByText("33 subject points + 2 bonus")).toBeInTheDocument();
    expect(screen.getByText("Diploma awarded")).toBeInTheDocument();
    fireEvent.click(within(screen.getByRole("radiogroup", { name: "Subject 1 grade" })).getByRole("radio", { name: "1" }));
    expect(screen.getByText("Diploma not awarded")).toBeInTheDocument();
    expect(screen.getByText(/No grade 1 in any subject \(not met\)/)).toBeInTheDocument();
  });

  it("loads a subject's thresholds on the IGCSE tab and grades weighted marks", async () => {
    render(<GradeCalculator subjects={SUBJECTS} />);
    fireEvent.click(screen.getByRole("tab", { name: "IGCSE grade from marks" }));
    const series = await screen.findByRole("combobox", { name: "Series" });
    fireEvent.change(series, { target: { value: "s26" } });
    fireEvent.change(screen.getByRole("combobox", { name: "Papers you sat" }), { target: { value: "21-41-51" } });
    fireEvent.change(screen.getByLabelText("Mark on paper 21"), { target: { value: "33" } });
    fireEvent.change(screen.getByLabelText("Mark on paper 41"), { target: { value: "61" } });
    fireEvent.change(screen.getByLabelText("Mark on paper 51"), { target: { value: "29" } });
    expect(screen.getByText("155 / 200 weighted · 10 short of A*")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Practise IGCSE Biology 0610 papers" })).toHaveAttribute("href", "/past-papers/igcse-biology-0610");
  });
});
