import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { defaultHeatRange, heatLevel, PracticeHeatMap } from "@/components/practice/PracticeHeatMap";

// 53 Mondays ending with the week of 2026-11-30.
const weekStarts = Array.from({ length: 53 }, (_, i) => new Date(Date.UTC(2025, 11, 1) + i * 7 * 86_400_000).toISOString().slice(0, 10));
const today = "2026-12-02";

describe("heatLevel", () => {
  it("matches the key: 0, 1–3, 4–7, 8–14, 15+", () => {
    expect([0, 1, 3, 4, 7, 8, 14, 15, 40].map(heatLevel)).toEqual([0, 1, 1, 2, 2, 3, 3, 4, 4]);
  });
});

describe("defaultHeatRange", () => {
  it("opens on the shortest range that shows all practice", () => {
    expect(defaultHeatRange({}, weekStarts)).toBe("1m");
    expect(defaultHeatRange({ "2026-11-10": 2 }, weekStarts)).toBe("1m");
    expect(defaultHeatRange({ "2026-09-20": 2 }, weekStarts)).toBe("3m");
    expect(defaultHeatRange({ "2026-07-01": 2 }, weekStarts)).toBe("6m");
    expect(defaultHeatRange({ "2026-01-05": 2 }, weekStarts)).toBe("1y");
  });
});

describe("PracticeHeatMap", () => {
  const perDay = { "2026-11-25": 6, "2026-09-02": 16 };

  it("switches ranges and never draws days after today", () => {
    render(<PracticeHeatMap perDay={perDay} weekStarts={weekStarts} today={today} />);
    expect(screen.getByRole("button", { name: "6M" })).toHaveAttribute("aria-pressed", "true");
    const grid = screen.getByRole("img", { name: "22 questions practised on 2 days" });
    // 25 full weeks plus Mon–Wed of this week.
    expect(grid.querySelectorAll("i")).toHaveLength(25 * 7 + 3);
    expect(grid.querySelector("[data-today]")).toHaveAttribute("title", "No questions on 2 Dec");

    fireEvent.click(screen.getByRole("button", { name: "1M" }));
    expect(screen.getByRole("img", { name: "6 questions practised on 1 day" })).toBeInTheDocument();
    expect(screen.getByText("6 questions on 1 day")).toBeInTheDocument();
    expect(screen.getByTitle("6 questions on 25 Nov")).toHaveAttribute("data-level", "2");

    fireEvent.click(screen.getByRole("button", { name: "1Y" }));
    expect(screen.getByRole("img", { name: "22 questions practised on 2 days" }).querySelectorAll("i")).toHaveLength(52 * 7 + 3);
  });

  it("labels the colour key with question counts", () => {
    render(<PracticeHeatMap perDay={perDay} weekStarts={weekStarts} today={today} />);
    expect(screen.getByText("Questions a day")).toBeInTheDocument();
    for (const label of ["1–3", "4–7", "8–14", "15+"]) expect(screen.getByText(label)).toBeInTheDocument();
  });
});
