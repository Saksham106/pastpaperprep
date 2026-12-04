import { describe, expect, it } from "vitest";
import { emailHint } from "./email-hints";

describe("emailHint", () => {
  it("suggests the provider a misspelt domain almost certainly meant", () => {
    expect(emailHint("Alex@Gamil.com ")).toEqual({ kind: "typo", suggestion: "alex@gmail.com" });
    expect(emailHint("sam@outlook.ocm")).toEqual({ kind: "typo", suggestion: "sam@outlook.com" });
    expect(emailHint("lee@hotmial.com")).toEqual({ kind: "typo", suggestion: "lee@hotmail.com" });
  });

  it("notes that school inboxes can hold mail, without correcting real school domains", () => {
    expect(emailHint("alex@stedwards.edu.mt")).toEqual({ kind: "school" });
    expect(emailHint("pupil@gmailschool.org")).toEqual({ kind: "school" });
  });

  it("says nothing for personal addresses or half-typed input", () => {
    for (const value of ["alex@gmail.com", "alex@outlook.com", "", "alex", "alex@", "alex@gmail", "@gmail.com"]) {
      expect(emailHint(value)).toBeNull();
    }
  });
});
