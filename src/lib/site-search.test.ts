import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SEARCH_INDEX_VERSION, looksLikePaper, matchTopics, searchSite, subjectTerms, type SearchIndex, type SearchPaper, type SearchPapers, type SearchSubject } from "@/lib/site-search";

const subject = (bank: string, name: string, extra: string[], papers = 10): SearchSubject => ({
  bank, name, qualification: bank.startsWith("ib") ? "ib" : "igcse", practiceHref: `/banks/${bank}`, questionCount: 100,
  papersHref: papers ? `/past-papers/${bank}` : null, paperCount: papers, terms: subjectTerms(name, ...extra),
});
const index: SearchIndex = {
  version: SEARCH_INDEX_VERSION,
  subjects: [
    subject("igcse", "IGCSE Mathematics 0580", ["Cambridge IGCSE"]),
    subject("igcse-chemistry-0620", "IGCSE Chemistry 0620", ["Cambridge IGCSE"]),
    subject("ib-chemistry-hl", "IB Chemistry HL", ["IB Diploma"]),
    subject("ib-chemistry-sl", "IB Chemistry SL", ["IB Diploma"], 0),
    subject("ib-hl", "IB Math AA HL", ["IB Math AA HL", "Mathematics Analysis and Approaches", "Higher Level", "IB Diploma"]),
  ],
  topics: [
    { bank: "igcse", label: "Quadratic equations", parent: "Algebra", href: "/banks/igcse?subtopic=Quadratic+equations", count: 40 },
    { bank: "igcse", label: "Algebra", parent: null, href: "/banks/igcse/topics/algebra", count: 900 },
    { bank: "igcse-chemistry-0620", label: "Acids, bases and salts", parent: null, href: "/banks/igcse-chemistry-0620?topic=Acids", count: 300 },
    { bank: "ib-hl", label: "1.18 Surds", parent: "Number and algebra", href: "/banks/ib-hl?free=0&subtopic=1.18+Surds", count: 20 },
  ],
};
const paper = (id: string, bankSlug: string, syllabusCode: string, year: number, session: string, component: string, variant = "", route: SearchPaper["route"] = null): SearchPaper => ({
  id, bankSlug, qualification: bankSlug.startsWith("ib") ? "IB Diploma" : "Cambridge IGCSE", syllabusCode, year, session, sessionCode: "", component,
  paper: component.replace(/^P/, "")[0], variant, route, href: `/past-papers/${id}`, title: id, detail: "",
} as SearchPaper);
const papers: SearchPapers = {
  version: SEARCH_INDEX_VERSION,
  papers: [
    paper("0580-s24-42", "igcse", "0580", 2024, "May/June", "42", "2", "Extended"),
    paper("0580-s24-41", "igcse", "0580", 2024, "May/June", "41", "1", "Extended"),
    paper("0580-s24-12", "igcse", "0580", 2024, "May/June", "12", "2", "Core"),
    paper("0580-s24-22", "igcse", "0580", 2024, "May/June", "22", "2", "Extended"),
    paper("0620-s24-42", "igcse-chemistry-0620", "0620", 2024, "May/June", "42"),
    paper("chemistry-2024-may-tz1-hl-p1-english", "ib-chemistry-hl", "Chemistry", 2024, "May", "P1", "tz1"),
    paper("2018-may-tz0-p3-calculus", "ib-hl", "AA", 2018, "May", "P3", "tz0"),
    paper("2018-may-tz0-p3-discrete-mathematics", "ib-hl", "AA", 2018, "May", "P3", "tz0"),
  ],
};

describe("site search", () => {
  it("answers a paper code with that one paper first", () => {
    for (const query of ["0580/42/M/J/24", "0580_s24_qp_42"]) {
      const results = searchSite(index, papers, query);
      expect(results.intent).toBe("paper");
      expect(results.papers.map(p => p.id)).toEqual(["0580-s24-42"]);
      expect(results.subjects.map(s => s.bank)).toEqual(["igcse"]);
      expect(results.topics).toEqual([]);
    }
  });

  it("needs a subject before matching a paper without a code", () => {
    expect(searchSite(index, papers, "may 2024 paper 1 tz1").papers).toEqual([]);
    expect(searchSite(index, papers, "chemistry hl may 2024 paper 1 tz1").papers.map(p => p.id)).toEqual(["chemistry-2024-may-tz1-hl-p1-english"]);
  });

  it("treats a syllabus code or subject name as a subject with both ways in", () => {
    const code = searchSite(index, papers, "0580");
    expect(code.intent).toBe("subject");
    expect(code.subjects.map(s => s.bank)).toEqual(["igcse"]);
    expect(code.subjects[0]).toMatchObject({ practiceHref: "/banks/igcse", papersHref: "/past-papers/igcse" });
    expect(searchSite(index, null, "IB Chemistry HL").subjects.map(s => s.bank)).toEqual(["ib-chemistry-hl"]);
    expect(searchSite(index, null, "chem").subjects).toHaveLength(3);
    expect(searchSite(index, null, "maths").subjects.map(s => s.bank)).toEqual(["igcse", "ib-hl"]);
  });

  it("finds topics by their start, then anywhere, biggest first", () => {
    expect(searchSite(index, null, "quadratic").intent).toBe("topic");
    expect(matchTopics(index.topics, "alg").map(t => t.label)).toEqual(["Algebra"]);
    expect(matchTopics(index.topics, "equations").map(t => t.label)).toEqual(["Quadratic equations"]);
    expect(matchTopics(index.topics, "ac")).toEqual([]);
  });

  it("loads the paper index only for paper-like text", () => {
    expect(looksLikePaper("0580/42/M/J/24")).toBe(true);
    expect(looksLikePaper("s24 p42")).toBe(true);
    expect(looksLikePaper("0580")).toBe(false);
    expect(looksLikePaper("quadratic")).toBe(false);
  });

  it("lets words the paper parser understood drop out of subject matching (review F3)", () => {
    expect(searchSite(index, papers, "IB Math AA HL May 2018 Paper 3 Calculus").papers.map(p => p.id)).toEqual(["2018-may-tz0-p3-calculus"]);
    for (const query of ["IB chemistry HL May/June 2024 Paper 1 TZ1", "IB chemistry HL May 2024 Paper 1 TZ 1"]) {
      expect(searchSite(index, papers, query).papers.map(p => p.id), query).toEqual(["chemistry-2024-may-tz1-hl-p1-english"]);
    }
  });

  it("accepts every spelling the parser does: spaced slashes and hyphenated options (re-review R2)", () => {
    expect(searchSite(index, papers, "IB Chemistry HL May / June 2024 Paper 1 TZ1").papers.map(p => p.id)).toEqual(["chemistry-2024-may-tz1-hl-p1-english"]);
    expect(searchSite(index, papers, "IB Math AA HL May 2018 Paper 3 discrete-mathematics").papers.map(p => p.id)).toEqual(["2018-may-tz0-p3-discrete-mathematics"]);
    expect(searchSite(index, papers, "IB Math AA HL May 2018 Paper 3 discrete mathematics").papers.map(p => p.id)).toEqual(["2018-may-tz0-p3-discrete-mathematics"]);
  });

  it("finds numbered syllabus topics by their exact label (review F5)", () => {
    expect(searchSite(index, papers, "1.18 Surds").topics.map(t => t.label)).toEqual(["1.18 Surds"]);
    expect(searchSite(index, papers, "1.18 Surds").intent).toBe("topic");
  });

  it("accepts the full course name, stopwords and all (review F6)", () => {
    expect(searchSite(index, null, "IB Mathematics Analysis and Approaches Higher Level").subjects.map(s => s.bank)).toEqual(["ib-hl"]);
  });

  it("applies Core / Extended instead of ignoring it (review F7)", () => {
    expect(searchSite(index, papers, "0580 extended may 2024").papers.map(p => p.component)).toEqual(["22", "41", "42"]);
    expect(searchSite(index, papers, "0580 core may 2024").papers.map(p => p.component)).toEqual(["12"]);
    // Contradictory: Paper 2 is Extended-only in this set, so a Core request finds nothing rather than the wrong tier.
    expect(searchSite(index, papers, "0580 core may 2024 paper 2").papers).toEqual([]);
  });

  it("says none when nothing matches", () => {
    expect(searchSite(index, papers, "zzzz")).toEqual({ intent: "none", papers: [], subjects: [], topics: [] });
  });
});

describe("matchTopics: words in any order", () => {
  const topic = (label: string, count: number) => ({ label, href: `/t/${count}`, count, bank: "igcse" }) as never;
  const topics = [topic("The mole and the Avogadro constant", 40), topic("Averages: mean, median and mode", 30), topic("Median of grouped data", 20), topic("Mean speed", 10)];

  it("finds a topic from a plural or reordered words", () => {
    expect(matchTopics(topics, "moles").map((t: { label: string }) => t.label)).toEqual(["The mole and the Avogadro constant"]);
    expect(matchTopics(topics, "mode median").map((t: { label: string }) => t.label)).toEqual(["Averages: mean, median and mode"]);
  });

  it("offers the closest topics when no label has every word", () => {
    expect(matchTopics(topics, "mean median range").map((t: { label: string }) => t.label)).toEqual(["Averages: mean, median and mode", "Median of grouped data", "Mean speed"]);
  });

  it("keeps exact phrase matches first", () => {
    expect(matchTopics(topics, "median of")[0]).toMatchObject({ label: "Median of grouped data" });
  });
});

describe("site search: subject first, topic words inside it", () => {
  const sub = (bank: string, name: string, extra: string[]) => subject(bank, name, extra, 0);
  const subjects = [
    sub("ib-business-hl", "IB Business Management HL", ["IB Diploma"]),
    sub("ib-physics-hl", "IB Physics HL", ["IB Diploma"]),
    sub("ib-chemistry-hl", "IB Chemistry HL", ["IB Diploma"]),
    sub("ib-hl", "IB Math AA HL", ["Mathematics Analysis and Approaches", "Higher Level", "IB Diploma"]),
  ];
  const topic = (bank: string, label: string, count: number) => ({ bank, label, parent: null, href: `/banks/${bank}/${label.toLowerCase().replace(/\W+/g, "-")}`, count });
  const idx: SearchIndex = {
    version: SEARCH_INDEX_VERSION, subjects,
    topics: [
      topic("ib-business-hl", "Contribution", 900), topic("ib-physics-hl", "Waves", 50),
      topic("ib-chemistry-hl", "Kinetics", 40), topic("ib-hl", "Differentiation", 30),
    ],
  };
  const first = (query: string) => {
    const r = searchSite(idx, null, query);
    return r.intent === "topic" ? r.topics[0]?.href : r.subjects[0]?.practiceHref;
  };

  it("opens the named subject's topic first", () => {
    expect(first("IB maths AA HL differentiation")).toBe("/banks/ib-hl/differentiation");
    expect(first("IB Physics HL waves")).toBe("/banks/ib-physics-hl/waves");
    expect(first("IB Chemistry HL Kinetics")).toBe("/banks/ib-chemistry-hl/kinetics");
  });

  it("prefers the subject over another bank's topic when the bank has no such topic", () => {
    const r = searchSite(idx, null, "IB Physics HL contribution");
    expect(r.intent).toBe("subject");
    expect(r.subjects[0].bank).toBe("ib-physics-hl");
  });

  it("never picks a bank from board or level words alone, and keeps an exact topic as typed", () => {
    const withMaths: SearchIndex = {
      ...idx,
      subjects: [...subjects, sub("igcse", "IGCSE Mathematics 0580", ["Cambridge IGCSE"]), sub("ib-chemistry-sl", "IB Chemistry SL", ["Standard Level", "IB Diploma"])],
      topics: [...idx.topics, topic("igcse", "Standard form", 60), topic("ib-chemistry-sl", "Formulae and equations", 300)],
    };
    for (const query of ["igcse history", "igcse english"]) {
      const r = searchSite(withMaths, null, query);
      expect(r.intent, query).toBe("none");
      expect(r.subjects, query).toHaveLength(0);
    }
    const r = searchSite(withMaths, null, "Standard form");
    expect(r.intent).toBe("topic");
    expect(r.topics[0].href).toBe("/banks/igcse/standard-form");
  });

  it("reads Class 12 as a CBSE class, not paper component 12", () => {
    const cbse: SearchIndex = {
      version: SEARCH_INDEX_VERSION,
      subjects: [sub("cbse-12-physics", "CBSE Class 12 Physics", ["CBSE", "Class 12", "042"]), sub("cbse-10-science", "CBSE Class 10 Science", ["CBSE", "Class 10", "086"])],
      topics: [topic("cbse-12-physics", "Wave Optics", 80), topic("cbse-10-science", "Light Reflection and Refraction", 90)],
    };
    expect(looksLikePaper("CBSE Class 12 Physics Wave Optics")).toBe(false);
    expect(searchSite(cbse, null, "CBSE Class 12 Physics Wave Optics").topics[0]?.href).toBe("/banks/cbse-12-physics/wave-optics");
  });

  it("finds a topic from the real search index by subject name plus topic label", () => {
    const file = "public/search/index.json";
    if (!existsSync(file)) return;
    const real = JSON.parse(readFileSync(file, "utf8")) as SearchIndex;
    const cases = real.topics.filter(t => !t.parent).map(t => ({ t, s: real.subjects.find(s => s.bank === t.bank)! })).filter(c => c.s);
    if (!cases.length) return;
    const hits = cases.filter(({ t, s }) => searchSite(real, null, `${s.name} ${t.label}`).topics[0]?.href === t.href).length;
    expect(hits / cases.length).toBeGreaterThan(0.95);
  });
});
