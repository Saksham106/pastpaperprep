import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));

import { parseMarkLine, parseMarkReply } from "@/lib/helper/marking";
import { savePepperMark } from "@/lib/helper/pepper-mark";

const REPLY = `Mark: 4 / 6
✓ M1 (a) correct method for AB
✓ A1 (a) AB = b − a
- ✓ B1 (b)(ii) correct gradient
✗ A1 (b) the bracket was expanded with the wrong sign
✗ dM1 (c) needs the earlier M mark
**✓ B2** (d) full explanation
Fix: check the sign when expanding.`;

describe("parseMarkReply", () => {
  it("reads the score line and every ✓/✗ point with its code and part", () => {
    expect(parseMarkReply(REPLY)).toEqual({
      earned: 4,
      available: 6,
      points: [
        { earned: true, code: "M1", part: "a" },
        { earned: true, code: "A1", part: "a" },
        { earned: true, code: "B1", part: "b(ii)" },
        { earned: false, code: "A1", part: "b" },
        { earned: false, code: "dM1", part: "c" },
        { earned: true, code: "B2", part: "d" },
      ],
    });
  });

  it("needs a valid score line", () => {
    expect(parseMarkReply("I can't give an official mark here.\n✓ looks right")).toBeNull();
    expect(parseMarkReply("Mark: 7 / 6\n✓ M1")).toBeNull();
    expect(parseMarkLine("**Mark: 2.5 / 3**")).toEqual({ score: 2.5, total: 3 });
  });

  it("keeps points without a code", () => {
    expect(parseMarkReply("Mark: 1 / 2\n✓ good start\n✗ (b) missing units")?.points).toEqual([{ earned: true }, { earned: false, part: "b" }]);
  });
});

describe("savePepperMark", () => {
  const scoreable = { marks: 6, omitted: { question: 0, markscheme: 0 }, mcqAnswer: undefined, markschemeImages: ["ms"] } as never;
  const question = { bank: "igcse" as const, questionId: "q1" };

  it("saves a full-mark-scheme mark out of the question's own total", async () => {
    const record = vi.fn(async () => true);
    expect(await savePepperMark("u1", question, scoreable, REPLY, record)).toEqual({ grade: "partly", source: "pepper", earned: 4, available: 6 });
    expect(record).toHaveBeenCalledWith(expect.objectContaining({ userId: "u1", bank: "igcse", questionId: "q1", source: "pepper", grade: "partly", marks: expect.objectContaining({ earned: 4, available: 6 }) }));
  });

  it("saves nothing when the total doesn't match, the mark scheme was cut short, or there's no score", async () => {
    const record = vi.fn(async () => true);
    expect(await savePepperMark("u1", question, { ...(scoreable as object), marks: 5 } as never, REPLY, record)).toBeNull();
    expect(await savePepperMark("u1", question, { ...(scoreable as object), omitted: { question: 0, markscheme: 1 } } as never, REPLY, record)).toBeNull();
    expect(await savePepperMark("u1", question, scoreable, "Nice work, but I can't score this.", record)).toBeNull();
    expect(record).not.toHaveBeenCalled();
  });

  it("returns null when the write fails", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await savePepperMark("u1", question, scoreable, REPLY, async () => false)).toBeNull();
    error.mockRestore();
  });
});
