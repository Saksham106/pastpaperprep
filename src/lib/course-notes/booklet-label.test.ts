import { describe, expect, it } from "vitest";
import { bookletLabels, displayBookletLabel } from "./booklet-label";
import { topicBlocks } from "./cheatsheet";
import { getCourse, type Course } from "./course";
import { lessonFixture } from "./__fixtures__/lesson";
import type { Lesson } from "./types";

describe("booklet labels", () => {
  it("keeps a real name and tidies it", () => {
    expect(displayBookletLabel("Mutually exclusive events")).toBe("Mutually exclusive events");
    expect(displayBookletLabel("Curved surface area, A, of cone of radius r, sloping edge l.")).toBe("Curved surface area, A, of cone of radius r, sloping edge l");
    expect(displayBookletLabel("sine rule (Extended list only)")).toBe("Sine rule");
    expect(displayBookletLabel("For the equation ax^2 + bx + c = 0, where a ≠ 0 (Extended list only)")).toBe("For the equation ax² + bx + c = 0, where a ≠ 0");
    expect(displayBookletLabel("Transformation matrices: reflection in y = (tan θ)x")).toBe("Transformation matrices: reflection in y = (tan θ)x");
  });

  it("drops section names and labels that restate the formula", () => {
    expect(displayBookletLabel("Data booklet A.1 Kinematics")).toBeUndefined();
    expect(displayBookletLabel("PV = nRT")).toBeUndefined();
    expect(displayBookletLabel("% atom economy = molar mass of desired product / molar mass of all reactants × 100")).toBeUndefined();
    expect(displayBookletLabel("ΔH⦵ = Σ(ΔHf⦵ products) − Σ(ΔHf⦵ reactants)")).toBeUndefined();
  });

  it("labels every AA booklet entry and no Physics or Chemistry entry", () => {
    const aa = getCourse("ib-math-aa") as Course;
    const ids = aa.items.items.flatMap((item) => item.booklet.map((entry) => entry.id));
    expect(ids.every((id) => bookletLabels(aa.items).has(id))).toBe(true);
    for (const slug of ["ib-physics", "ib-chemistry"]) expect(bookletLabels((getCourse(slug) as Course).items).size, slug).toBe(0);
  });

  it("puts the label on the cheat-sheet row of a booklet formula only", () => {
    const base = getCourse("ib-math-aa") as Course;
    const id = base.items.items.find((item) => item.item === "4.6")!.booklet.find((entry) => entry.label === "Mutually exclusive events")!.id;
    const lesson: Lesson = {
      ...lessonFixture,
      item: "4.6",
      topic: 4,
      level: "SL",
      sections: [
        {
          id: "body",
          heading: "Body",
          blocks: [
            { type: "formula", tex: "P(A \\cup B) = P(A) + P(B)", tag: "booklet", bookletId: id, cheatSheet: true },
            { type: "formula", tex: "P(A') = 1 - P(A)", tag: "learn", cheatSheet: true },
          ],
        },
      ],
    };
    const course: Course = { ...base, lessons: [lesson], cheatSheets: {} };
    const [block] = topicBlocks(course, course.topics.find((topic) => topic.n === 4)!);
    expect(block.rows.map((row) => row.label)).toEqual(["Mutually exclusive events", undefined]);
  });
});
