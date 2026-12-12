import { describe, expect, it, vi } from "vitest";
import { AMBASSADOR_HELPER_NOTE, ambassadorHelperNote } from "./ambassador-note";

describe("Pepper's ambassador note", () => {
  const db = (data: unknown, error: unknown = null) => ({ rpc: vi.fn().mockResolvedValue({ data, error }) });

  it("is added for an accepted ambassador on the hub", async () => {
    expect(await ambassadorHelperNote("/ambassador/hub", db("accepted"))).toBe(AMBASSADOR_HELPER_NOTE);
    expect(await ambassadorHelperNote("/ambassador/hub?x=1", db("accepted"))).toBe(AMBASSADOR_HELPER_NOTE);
  });

  it("is never added elsewhere, and doesn't ask the database there", async () => {
    const reader = db("accepted");
    for (const page of ["/dashboard", "/ambassador", "/ambassador/hubx", "/banks/ib-hl"]) expect(await ambassadorHelperNote(page, reader)).toBeNull();
    expect(reader.rpc).not.toHaveBeenCalled();
  });

  it("is not added for anyone who isn't an accepted ambassador", async () => {
    for (const reader of [db("pending"), db(null), db("accepted", { message: "x" })]) expect(await ambassadorHelperNote("/ambassador/hub", reader)).toBeNull();
  });

  it("asks for short, human drafts the student edits", () => {
    expect(AMBASSADOR_HELPER_NOTE).toMatch(/two to four sentences/);
    expect(AMBASSADOR_HELPER_NOTE).toMatch(/starting point to edit/);
  });
});
