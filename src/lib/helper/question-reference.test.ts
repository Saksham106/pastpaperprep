import { describe, expect, it } from "vitest";
import {
  ASK_PREFIX, answerToAsk, matchQuestionReference, parseQuestionReference, pointsAtOpenQuestion, questionFocusPath, referenceLabel, withAnswer,
  type ReferenceQuestion,
} from "./question-reference";

const ib = (zone: string, number = 3, extra: Partial<ReferenceQuestion> = {}): ReferenceQuestion => ({
  id: `2026-may-${zone.toLowerCase()}-hl-p2-q${number}`, year: 2026, session: "May", paper: 2, zone, component: "P2", number, ...extra,
});
const cambridge = (component: string, number = 5, extra: Partial<ReferenceQuestion> = {}): ReferenceQuestion => ({
  id: `0625-2024-s-${component}-q${number}`, year: 2024, session: "June", paper: Number(component[0]), zone: `Variant ${component[1]}`, component, number, ...extra,
});

describe("parseQuestionReference", () => {
  it("reads the message that started this: a glued year, paper, question, time zone and part", () => {
    const text = "in this question 2026may paper 2 question 3 tz1  part a can I say a gaseous atom absorbs a photon with a corresponding energy";
    expect(parseQuestionReference(text)).toEqual({ year: 2026, session: "may-june", paper: "2", zone: "tz1", number: 3 });
  });

  it("reads Cambridge codes and the usual short forms", () => {
    expect(parseQuestionReference("0625/42/M/J/24 Q5")).toEqual({ syllabus: "0625", component: "42", session: "may-june", year: 2024, number: 5 });
    expect(parseQuestionReference("0625_w23_qp_32 question 7")).toEqual({ syllabus: "0625", session: "oct-nov", year: 2023, component: "32", number: 7 });
    expect(parseQuestionReference("s24 p42 q5")).toEqual({ session: "may-june", year: 2024, component: "42", number: 5 });
    expect(parseQuestionReference("Nov 2022 paper 4 variant 1, question 2(b)")).toEqual({ year: 2022, session: "oct-nov", zone: "variant1", paper: "4", number: 2 });
    expect(parseQuestionReference("2025 paper 1b q12")).toEqual({ year: 2025, paper: "1b", number: 12 });
    expect(parseQuestionReference("9702 s23 p42 q3")).toEqual({ syllabus: "9702", session: "may-june", year: 2023, component: "42", number: 3 });
  });

  it("needs a question number and a year or paper", () => {
    expect(parseQuestionReference("2026 may paper 2 tz1")).toBeNull();
    expect(parseQuestionReference("question 3")).toBeNull();
    expect(parseQuestionReference("explain question 3 of the photoelectric effect")).toBeNull();
  });

  it("doesn't read 'may I' as the May session", () => {
    expect(parseQuestionReference("may I ask about 2024 paper 2 question 4")).toEqual({ year: 2024, paper: "2", number: 4 });
  });
});

describe("matchQuestionReference", () => {
  const bank = [ib("TZ1"), ib("TZ2"), ib("TZ1", 4), cambridge("41"), cambridge("42"), cambridge("43")];

  it("attaches the one question that fits", () => {
    const match = matchQuestionReference(bank, { year: 2026, session: "may-june", paper: "2", zone: "tz1", number: 3 });
    expect(match).toEqual({ kind: "one", question: bank[0] });
  });

  it("asks for the one missing piece instead of guessing", () => {
    const match = matchQuestionReference(bank, { year: 2026, paper: "2", number: 3 });
    expect(match).toMatchObject({ kind: "ask", field: "zone", options: ["TZ1", "TZ2"] });
    if (match.kind === "ask") expect(match.reply).toBe(`${ASK_PREFIX} which time zone is it: TZ1 or TZ2?`);
    const variant = matchQuestionReference(bank, { year: 2024, paper: "4", number: 5 });
    expect(variant).toMatchObject({ kind: "ask", field: "paper", options: ["41", "42", "43"] });
  });

  it("takes the question on the student's screen when it is one of the candidates", () => {
    expect(matchQuestionReference(bank, { year: 2026, paper: "2", number: 3 }, bank[1].id)).toEqual({ kind: "one", question: bank[1] });
  });

  it("finds nothing for a question the bank doesn't have", () => {
    expect(matchQuestionReference(bank, { year: 2019, paper: "2", number: 3 })).toEqual({ kind: "none" });
  });
});

describe("answers to Pepper's question", () => {
  it("reads short replies and narrows the reference", () => {
    expect(answerToAsk("tz1", ["TZ1", "TZ2"])).toBe("TZ1");
    expect(answerToAsk("it's TZ 2 i think", ["TZ1", "TZ2"])).toBe("TZ2");
    expect(answerToAsk("1", ["TZ1", "TZ2"])).toBe("TZ1");
    expect(answerToAsk("42", ["41", "42", "43"])).toBe("42");
    expect(answerToAsk("nov", ["May", "November"])).toBe("November");
    expect(answerToAsk("not sure", ["TZ1", "TZ2"])).toBeNull();
    expect(withAnswer({ year: 2026, paper: "2", number: 3 }, "zone", "TZ1")).toEqual({ year: 2026, paper: "2", number: 3, zone: "tz1" });
    expect(withAnswer({ year: 2024, paper: "4", number: 5 }, "paper", "42")).toEqual({ year: 2024, component: "42", paper: undefined, number: 5 });
  });
});

describe("the question on screen", () => {
  it("is what 'this question' and 'can I say' point at", () => {
    expect(pointsAtOpenQuestion("for this question can I write the energy is absorbed")).toBe(true);
    expect(pointsAtOpenQuestion("would this get the mark?")).toBe(true);
    expect(pointsAtOpenQuestion("what about part b?")).toBe(true);
    expect(pointsAtOpenQuestion("explain the photoelectric effect")).toBe(false);
    for (const text of ["what does the graph show us", "explain the graph please", "Explain", "explain.", "I don't get it", "i dont understand this", "how do i solve this", "how to send u qt", "how do I send you the question"]) {
      expect(pointsAtOpenQuestion(text), text).toBe(true);
    }
    for (const text of ["explain moles", "help with my exam timetable", "what does albedo mean", "draw a graph of y = x^2"]) {
      expect(pointsAtOpenQuestion(text), text).toBe(false);
    }
    expect(pointsAtOpenQuestion("how much does a plan cost?")).toBe(false);
  });

  it("is labelled and linked the way the bank shows it", () => {
    expect(referenceLabel(ib("TZ1"))).toBe("2026 May · Paper 2 · TZ1 · Question 3");
    expect(referenceLabel(cambridge("42"))).toBe("2024 June · Paper 42 · Question 5");
    expect(questionFocusPath("ib-physics-hl", ib("TZ1"))).toBe("/banks/ib-physics-hl?year=2026&session=May&paper=2&zone=TZ1&focus=2026-may-tz1-hl-p2-q3");
  });
});
