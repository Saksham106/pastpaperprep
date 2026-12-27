import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ArticleContent, ArticlesIndex } from "@/components/Articles";
import { ALL_ARTICLES, ARTICLES, getArticle, isPublicArticle } from "@/lib/articles";
import { CBSE_GUIDES } from "@/lib/article-clusters/cbse-guides-2026-11";
import { CBSE_EXAM_SEASON_GUIDES } from "@/lib/article-clusters/cbse-exam-season-2026-12";
import { CBSE_REPEAT_GUIDES } from "@/lib/article-clusters/cbse-repeats-2026-12";
import { BANK_CATALOG, getCatalogBanksForDisplay } from "@/lib/catalog";

const CBSE_SLUGS = new Set([...CBSE_GUIDES, ...CBSE_EXAM_SEASON_GUIDES, ...CBSE_REPEAT_GUIDES].map(({ slug }) => slug));

describe("article library", () => {
  it("keeps Topic questions vs full past papers as the only featured guide", () => {
    render(<ArticlesIndex />);

    const featured = document.querySelector(".article-featured-card");
    expect(featured).toHaveTextContent(/Topic Questions vs Full Past Papers/i);
    expect(document.querySelectorAll(".article-featured-card")).toHaveLength(1);
    expect(document.querySelector(".article-latest"))
      .not.toHaveTextContent(/Topic Questions vs Full Past Papers/i);
  });
  it("keeps scheduled drafts out of public article collections", () => {
    expect(isPublicArticle({ draft: false })).toBe(true);
    expect(isPublicArticle({ draft: true })).toBe(false);
    expect(ALL_ARTICLES).toHaveLength(117);
    expect(ARTICLES).toHaveLength(96);
    expect(getArticle("how-to-mark-maths-past-paper-mistake-log")?.draft).toBe(false);
    expect(getArticle("topic-questions-vs-full-past-papers")?.draft).toBe(false);
    expect(getArticle("best-free-ib-maths-aa-hl-resources")?.draft).toBe(false);

    const topicDraft = ALL_ARTICLES.find(({ slug }) => slug === "topic-questions-vs-full-past-papers");
    const ibDraft = ALL_ARTICLES.find(({ slug }) => slug === "best-free-ib-maths-aa-hl-resources");
    expect(topicDraft).toMatchObject({ draft: false, publishedAt: "2026-09-02", updatedAt: "2026-09-02" });
    expect(ibDraft).toMatchObject({ draft: false, publishedAt: "2026-09-03", updatedAt: "2026-11-08" });
    expect(topicDraft?.sources).toEqual(expect.arrayContaining([
      expect.objectContaining({ href: "https://www.cambridgeinternational.org/Images/662466-2025-2027-syllabus.pdf" }),
      expect.objectContaining({ href: "https://www.ibo.org/programmes/diploma-programme/curriculum/mathematics/" }),
    ]));
    expect(ibDraft?.sources).toEqual(expect.arrayContaining([
      expect.objectContaining({ href: "https://www.christosnikolaidis.com/en/maa/" }),
      expect.objectContaining({ href: "https://www.revisionvillage.com/ib-math/analysis-and-approaches-hl/questionbank/" }),
      expect.objectContaining({ href: "https://pastpaperprep.com/pricing" }),
    ]));
  });

  it("keeps the commercial cluster behind an explicit release matrix", () => {
    const releaseMatrix = [
      ["igcse-to-a-level-guide", "2026-11-20", "2026-11-20", false],
      ["a-level-maths-9709-paper-routes", "2026-11-20", "2026-11-20", false],
      ["a-level-maths-9709-pure-1-topics", "2026-11-20", "2026-11-20", false],
      ["a-level-physics-9702-paper-2-vs-paper-4", "2026-11-20", "2026-11-20", false],
      ["a-level-economics-9708-essay-technique", "2026-11-20", "2026-11-20", false],
      ["ib-physics-data-booklet-guide", "2026-10-16", "2026-11-08", false],
      ["ib-chemistry-data-booklet-guide", "2026-10-16", "2026-11-08", false],
      ["ib-math-aa-formula-booklet-guide", "2026-10-16", "2026-11-08", false],
      ["ib-math-ai-formula-booklet-guide", "2026-10-16", "2026-11-08", false],
      ["revisiondojo-vs-save-my-exams", "2026-10-14", "2026-12-04", false],
      ["best-free-igcse-past-paper-websites", "2026-10-14", "2026-11-08", false],
      ["best-exam-mate-alternatives", "2026-10-05", "2026-11-08", false],
      ["revisiondojo-vs-revision-village", "2026-10-05", "2026-12-04", false],
      ["best-revision-village-alternatives", "2026-10-04", "2026-11-08", false],
      ["best-ib-question-banks-maths-sciences", "2026-09-15", "2026-09-15", true],
      ["best-ib-maths-question-banks-aa-ai", "2026-09-15", "2026-11-08", false],
      ["best-ib-chemistry-question-banks", "2026-09-15", "2026-11-08", false],
      ["best-ib-physics-question-banks", "2026-09-15", "2026-11-08", false],
      ["best-ib-biology-question-banks", "2026-09-15", "2026-11-08", false],
      ["improve-ib-grades-past-paper-practice", "2026-09-15", "2026-09-15", false],
      ["best-save-my-exams-alternatives-topical-past-papers", "2026-09-15", "2026-11-08", false],
      ["pastpaperprep-vs-physics-and-maths-tutor", "2026-09-15", "2026-11-08", false],
      ["real-past-papers-vs-exam-style-questions", "2026-09-30", "2026-09-12", true],
      ["physics-and-maths-tutor-vs-save-my-exams", "2026-09-15", "2026-11-21", false],
      ["revision-village-vs-save-my-exams", "2026-09-15", "2026-11-08", false],
      ["exam-mate-vs-save-my-exams", "2026-09-15", "2026-11-08", false],
      ["pastpaperprep-for-tutors-printable-practice-sets", "2026-09-15", "2026-09-15", false],
      ["pastpaperprep-pricing-which-plan", "2026-09-15", "2026-12-04", false],
      ["best-igcse-maths-past-paper-websites", "2026-09-15", "2026-11-08", false],
      ["best-igcse-science-question-banks", "2026-09-15", "2026-09-15", true],
      ["best-igcse-chemistry-0620-question-banks", "2026-09-15", "2026-11-08", false],
      ["best-igcse-physics-0625-question-banks", "2026-09-15", "2026-11-08", false],
      ["best-igcse-biology-0610-question-banks", "2026-09-15", "2026-11-08", false],
      ["best-igcse-coordinated-sciences-0654-question-banks", "2026-09-15", "2026-11-08", false],
      ["best-igcse-economics-0455-question-banks", "2026-09-15", "2026-11-08", false],
      ["best-igcse-additional-maths-0606-resources", "2026-11-08", "2026-11-08", false],
      ["best-igcse-computer-science-0478-resources", "2026-11-08", "2026-11-08", false],
      ["best-ib-economics-resources", "2026-11-08", "2026-11-08", false],
      ["best-ib-computer-science-resources", "2026-11-08", "2026-11-08", false],
      ["best-free-ib-past-paper-websites", "2026-11-08", "2026-11-08", false],
      ["best-znotes-alternatives", "2026-11-08", "2026-11-08", false],
      ["best-papacambridge-alternatives", "2026-11-08", "2026-11-08", false],
      ["best-physics-and-maths-tutor-alternatives", "2026-11-08", "2026-11-08", false],
    ] as const;

    expect(ALL_ARTICLES).toHaveLength(117);
    expect(ARTICLES).toHaveLength(96);
    // The CBSE guides are drafts here because the CBSE release gate is off in tests (see cbse-guides.test.ts).
    expect(ALL_ARTICLES.filter(({ draft, slug }) => draft && !CBSE_SLUGS.has(slug))).toHaveLength(3);

    for (const [slug, publishedAt, updatedAt, draft] of releaseMatrix) {
      const article = ALL_ARTICLES.find((candidate) => candidate.slug === slug);
      expect(article, slug).toMatchObject({ slug, publishedAt, updatedAt, draft });
      if (draft) expect(getArticle(slug), slug).toBeUndefined();
      else expect(getArticle(slug), slug).toBe(article);
    }
  });

  it("keeps every intentionally hidden draft complete, current, and renderer-safe", () => {
    const expectedHiddenSlugs = [
      "best-ib-question-banks-maths-sciences",
      "real-past-papers-vs-exam-style-questions",
      "best-igcse-science-question-banks",
    ];
    const hiddenDrafts = ALL_ARTICLES.filter(({ draft, slug }) => draft && !CBSE_SLUGS.has(slug));

    expect(hiddenDrafts.map(({ slug }) => slug)).toEqual(expectedHiddenSlugs);
    for (const article of hiddenDrafts) {
      const renderedTextFields = [
        article.title,
        article.description,
        article.eyebrow,
        article.answer,
        ...article.sections.flatMap(({ heading, paragraphs, bullets = [] }) => [heading, ...paragraphs, ...bullets]),
        ...article.faqs.flatMap(({ question, answer }) => [question, answer]),
        ...article.relatedBanks.flatMap(({ label, href }) => [label, href]),
        ...(article.sources ?? []).flatMap(({ label, href }) => [label, href]),
        ...(article.comparison
          ? [
              article.comparison.caption,
              ...article.comparison.headings,
              ...article.comparison.rows.flatMap(({ label, pastPaperPrep, competitor }) => [label, pastPaperPrep, competitor]),
            ]
          : []),
      ].join("\n");

      expect(article.sections.length, article.slug).toBeGreaterThanOrEqual(4);
      expect(article.faqs.length, article.slug).toBeGreaterThanOrEqual(2);
      expect(renderedTextFields, article.slug).not.toMatch(
        /not (?:yet )?live|not currently (?:live|available)|launch-gated|no (?:available |live )?.*bank route|must be fact-refreshed|from this draft/i,
      );
      expect(renderedTextFields, article.slug).not.toMatch(
        /\[[^\]]+\]\(https?:\/\/[^)]+\)|\*\*[^*]+\*\*|\[\d+\]|\b(?:heading|content):\s*[`'"]/,
      );
    }
  });

  it("keeps the new IGCSE guides aligned with the live bank catalog", () => {
    const liveBankGuides = [
      ["best-igcse-chemistry-0620-question-banks", "/banks/igcse-chemistry-0620"],
      ["best-igcse-physics-0625-question-banks", "/banks/igcse-physics-0625"],
      ["best-igcse-biology-0610-question-banks", "/banks/igcse-biology-0610"],
      ["best-igcse-coordinated-sciences-0654-question-banks", "/banks/igcse-coordinated-sciences-0654"],
      ["best-igcse-economics-0455-question-banks", "/banks/igcse-economics-0455"],
    ] as const;

    for (const [slug, route] of liveBankGuides) {
      const article = ALL_ARTICLES.find((candidate) => candidate.slug === slug);
      expect(article, slug).toBeDefined();
      if (!article) continue;

      const content = JSON.stringify(article);
      expect(content, slug).toContain(route);

      expect(content, slug).not.toMatch(/not (?:yet )?live|not currently (?:live|available)|launch-gated|no (?:available |live )?.*bank route/i);
    }

    const scienceGuide = ALL_ARTICLES.find(({ slug }) => slug === "best-igcse-science-question-banks");
    expect(scienceGuide).toBeDefined();
    const scienceCopy = JSON.stringify(scienceGuide);
    for (const [, route] of liveBankGuides.slice(0, 3)) expect(scienceCopy).toContain(route);
    expect(scienceCopy).not.toMatch(/not (?:yet )?live|launch-gated|no .*bank routes/i);
  });

  it("keeps the newly published IGCSE banks available under the verified production release gates", () => {
    const publishedIgcseSlugs = [
      "igcse-biology-0610",
      "igcse-economics-0455",
      "igcse-chemistry-0620",
      "igcse-physics-0625",
      "igcse-coordinated-sciences-0654",
    ];
    const productionBanks = getCatalogBanksForDisplay({
      NODE_ENV: "production",
      PASTPAPERPREP_ENABLE_IGCSE_RELEASE_BANKS: "true",
      PASTPAPERPREP_IGCSE_RELEASE_ASSETS_VERIFIED: "true",
    });

    for (const slug of publishedIgcseSlugs) {
      expect(BANK_CATALOG.find((bank) => bank.slug === slug), slug).toMatchObject({
        release: "gated",
        delivery: "hosted",
      });
      expect(productionBanks.some((bank) => bank.slug === slug), slug).toBe(true);
    }
  });

  it("does not ship article markup that the plain-text renderer would expose", () => {
    for (const article of ALL_ARTICLES) {
      const renderedTextFields = [
        article.title,
        article.description,
        article.eyebrow,
        article.answer,
        ...article.sections.flatMap(({ heading, paragraphs, bullets = [] }) => [heading, ...paragraphs, ...bullets]),
        ...article.faqs.flatMap(({ question, answer }) => [question, answer]),
        ...article.relatedBanks.flatMap(({ label, href }) => [label, href]),
        ...(article.sources ?? []).flatMap(({ label, href }) => [label, href]),
        ...(article.comparison
          ? [
              article.comparison.caption,
              ...article.comparison.headings,
              ...article.comparison.rows.flatMap(({ label, pastPaperPrep, competitor }) => [label, pastPaperPrep, competitor]),
            ]
          : []),
      ].join("\n");
      expect(renderedTextFields, article.slug).not.toMatch(
        /\[[^\]]+\]\(https?:\/\/[^)]+\)|\*\*[^*]+\*\*|\[\d+\]|\b(?:heading|content):\s*[`'"]/,
      );
    }
  });

  it("ships an intentional public cluster with unique search-friendly URLs", () => {
    expect(ARTICLES).toHaveLength(96);
    expect(new Set(ALL_ARTICLES.map(({ slug }) => slug)).size).toBe(ALL_ARTICLES.length);
    expect(ARTICLES.map(({ slug }) => slug)).toEqual([
      "ib-new-syllabus-2027",
      "ib-maths-new-syllabus-2029",
      "pastpaperprep-vs-sortmyprep",
      "ib-may-2027-exam-schedule",
      "ib-mock-exams-past-papers",
      "igcse-mock-exams-past-papers",
      "revisiondojo-price-is-it-worth-it",
      "save-my-exams-price-is-it-worth-it",
      "pastpaperprep-vs-revisiondojo",
      "pastpaperprep-vs-clastify",
      "revisiondojo-vs-clastify",
      "medly-vs-save-my-exams",
      "ib-extended-essay-guide-2027",
      "ib-math-ia-topics-and-criteria",
      "tok-essay-and-exhibition-2027",
      "ib-science-ia-biology-chemistry-physics",
      "cambridge-november-2026-results-date",
      "ib-november-2026-results-date",
      "igcse-grade-thresholds-how-many-marks-for-an-a-star",
      "igcse-maths-0580-most-tested-topics",
      "best-igcse-biology-revision-websites",
      "best-igcse-chemistry-revision-websites",
      "best-igcse-physics-revision-websites",
      "pastopic-vs-pastpaperprep",
      "ib-maths-aa-vs-ai",
      "a-level-computer-science-9618-paper-2-pseudocode",
      "a-level-computer-science-9618-past-papers-by-topic",
      "a-level-further-maths-9231-papers-and-topics",
      "a-level-further-maths-9231-grade-thresholds",
      "ib-business-management-past-papers-by-topic",
      "ib-business-management-10-mark-questions",
      "best-cambridge-a-level-past-paper-websites",
      "best-save-my-exams-alternatives-cie-a-level",
      "znotes-vs-save-my-exams-a-level",
      "a-level-maths-9709-past-papers-by-topic",
      "a-level-physics-9702-past-papers-by-topic",
      "a-level-chemistry-9701-past-papers-by-topic",
      "a-level-biology-9700-past-papers-by-topic",
      "a-level-economics-9708-topical-mcqs",
      "cambridge-a-level-grade-boundaries",
      "a-level-maths-9709-mechanics-vs-statistics",
      "cambridge-a-level-formula-sheets-data-booklets",
      "igcse-to-a-level-guide",
      "a-level-maths-9709-paper-routes",
      "a-level-maths-9709-pure-1-topics",
      "a-level-physics-9702-paper-2-vs-paper-4",
      "a-level-economics-9708-essay-technique",
      "best-igcse-additional-maths-0606-resources",
      "best-igcse-computer-science-0478-resources",
      "best-ib-economics-resources",
      "best-ib-computer-science-resources",
      "best-free-ib-past-paper-websites",
      "best-znotes-alternatives",
      "best-papacambridge-alternatives",
      "best-physics-and-maths-tutor-alternatives",
      "ib-physics-data-booklet-guide",
      "ib-chemistry-data-booklet-guide",
      "ib-math-aa-formula-booklet-guide",
      "ib-math-ai-formula-booklet-guide",
      "revisiondojo-vs-save-my-exams",
      "best-free-igcse-past-paper-websites",
      "economics-0455-2027-syllabus-changes-practice-plan",
      "biology-0610-paper-6-graphs-data-practice",
      "cambridge-science-0654-vs-0653-paper-practice",
      "ib-science-past-papers-current-course-compatibility",
      "best-exam-mate-alternatives",
      "revisiondojo-vs-revision-village",
      "best-revision-village-alternatives",
      "best-ib-maths-question-banks-aa-ai",
      "improve-ib-grades-past-paper-practice",
      "best-ib-chemistry-question-banks",
      "best-ib-physics-question-banks",
      "best-ib-biology-question-banks",
      "best-save-my-exams-alternatives-topical-past-papers",
      "pastpaperprep-vs-physics-and-maths-tutor",
      "physics-and-maths-tutor-vs-save-my-exams",
      "revision-village-vs-save-my-exams",
      "exam-mate-vs-save-my-exams",
      "pastpaperprep-for-tutors-printable-practice-sets",
      "pastpaperprep-pricing-which-plan",
      "best-igcse-maths-past-paper-websites",
      "best-igcse-chemistry-0620-question-banks",
      "best-igcse-physics-0625-question-banks",
      "best-igcse-biology-0610-question-banks",
      "best-igcse-coordinated-sciences-0654-question-banks",
      "best-igcse-economics-0455-question-banks",
      "ib-biology-past-papers-by-topic",
      "best-free-ib-maths-aa-hl-resources",
      "topic-questions-vs-full-past-papers",
      "how-to-mark-maths-past-paper-mistake-log",
      "how-to-use-maths-past-papers-effectively",
      "igcse-maths-0580-past-papers-by-topic",
      "ib-math-past-papers-by-topic",
      "pastpaperprep-vs-revision-village",
      "pastpaperprep-vs-save-my-exams",
      "pastpaperprep-vs-exam-mate",
    ]);
    for (const article of ALL_ARTICLES) {
      expect(article.description.length).toBeGreaterThan(100);
      expect(article.description.length).toBeLessThanOrEqual(170);
      expect(article.answer.length).toBeGreaterThan(100);
      expect(article.sections.length).toBeGreaterThanOrEqual(4);
      expect(article.faqs.length).toBeGreaterThanOrEqual(2);
      expect(article.publishedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(getArticle(article.slug)).toBe(isPublicArticle(article) ? article : undefined);
    }
  });

  it("keeps public article bank-count claims current and complete", () => {
    const publicArticleMarketingContent = ARTICLES.flatMap((article) => [
      article.title,
      article.description,
      article.eyebrow,
      article.answer,
      ...article.sections.flatMap(({ heading, paragraphs, bullets = [] }) => [heading, ...paragraphs, ...bullets]),
      ...article.faqs.flatMap(({ question, answer }) => [question, answer]),
      ...article.relatedBanks.map(({ label }) => label),
      ...(article.comparison
        ? [
            article.comparison.caption,
            ...article.comparison.headings,
            ...article.comparison.rows.flatMap(({ label, pastPaperPrep, competitor }) => [label, pastPaperPrep, competitor]),
          ]
        : []),
    ]).join("\n");

    expect(publicArticleMarketingContent).not.toMatch(
      /PastPaperPrep[^.!?\n]{0,180}\b(?:10|ten|12|twelve)\b[^.!?\n]{0,120}\bbanks?\b/i,
    );

    const allSubjectBankClaims = publicArticleMarketingContent.match(
      /\b(?:22|twenty-two)\b[^.!?\n]*\b(?:Cambridge IGCSE|Mathematics)\b[^.!?\n]*\b(?:IB|Chemistry|Physics|Biology)\b[^.!?\n]*\bbanks?\b/gi,
    ) ?? [];
    expect(allSubjectBankClaims.length).toBeGreaterThan(0);
  });

  it("keeps current PastPaperPrep pricing in every price-sensitive public article", () => {
    const priceSensitiveSlugs = [
      "pastpaperprep-vs-revision-village",
      "pastpaperprep-vs-save-my-exams",
      "pastpaperprep-vs-exam-mate",
      "best-free-ib-maths-aa-hl-resources",
    ];
    const stalePastPaperPrepPhrases = [
      "$5 monthly for one bank",
      "$5/month for one bank",
      "$5 one bank",
      "$8 for a subject pair",
      "$8/month for a two-bank subject pair",
      "$8 monthly for a related subject pair",
      "$12 for all twelve banks",
      "$12 monthly for all twelve banks",
      "$96 all twelve banks",
      "PastPaperPrep starts at $5",
      "current paid options start at $5/month",
      "current listed $5/month",
    ];

    for (const slug of priceSensitiveSlugs) {
      const article = getArticle(slug);
      expect(article, slug).toBeDefined();
      const copy = JSON.stringify(article);
      expect(copy, slug).toContain("$6");
      expect(copy, slug).toContain("$25");
      for (const stalePhrase of stalePastPaperPrepPhrases) {
        expect(copy, `${slug}: ${stalePhrase}`).not.toContain(stalePhrase);
      }
    }
  });

  it("keeps every internal article and bank link on a registered route", () => {
    const bankRoutes = new Set(BANK_CATALOG.map(({ slug }) => `/banks/${slug}`));
    const syllabusRoutes = new Set(BANK_CATALOG.map(({ slug }) => `/syllabus/${slug}`));
    const searchHubRoutes = new Set(["/cambridge-igcse", "/ib", "/cambridge-a-level", "/cbse"]);
    const articleRoutes = new Set(ALL_ARTICLES.map(({ slug }) => `/articles/${slug}`));

    for (const article of ALL_ARTICLES) {
      for (const { href } of article.relatedBanks) {
        expect(
          href === "/#question-banks"
            || href === "/pricing"
            || bankRoutes.has(href)
            || syllabusRoutes.has(href)
            || searchHubRoutes.has(href)
            || articleRoutes.has(href),
          `${article.slug}: ${href}`,
        ).toBe(true);
      }
      for (const { href } of article.sources ?? []) {
        const url = new URL(href, "https://pastpaperprep.com");
        if (url.hostname !== "pastpaperprep.com") continue;
        expect(
          url.pathname === "/" || url.pathname === "/pricing" || bankRoutes.has(url.pathname) || articleRoutes.has(url.pathname),
          `${article.slug}: ${href}`,
        ).toBe(true);
      }
    }
  });

  it("keeps every article title tag within 60 characters (seoTitle when the H1 is longer)", () => {
    const long = ARTICLES.filter((article) => (article.seoTitle ?? article.title).length > 60).map(({ slug }) => slug);
    expect(long).toEqual([]);
  });

  it("opens every public article with a rendered link to practice in the answer box", () => {
    const missing: string[] = [];
    for (const article of ARTICLES) {
      const { container, unmount } = render(<ArticleContent article={article} />);
      const href = article.answerLink?.href;
      const rendered = href ? container.querySelector(`:is(.article-answer, .article-answer-cta) a[href="${href}"]`) : null;
      if (!rendered) missing.push(article.slug);
      unmount();
    }
    expect(missing).toEqual([]);
  });

  it("renders an index that links to every article and relevant question banks", () => {
    render(<ArticlesIndex />);

    expect(screen.getByRole("heading", { level: 1, name: /past paper practice guides/i })).toBeInTheDocument();
    for (const article of ARTICLES) {
      expect(screen.getByRole("link", { name: article.title })).toHaveAttribute("href", `/articles/${article.slug}`);
    }
    expect(screen.getByRole("link", { name: /cambridge igcse question banks/i })).toHaveAttribute("href", "/cambridge-igcse");
    expect(screen.getByRole("link", { name: /cambridge a level question banks/i })).toHaveAttribute("href", "/cambridge-a-level");
    expect(screen.getByRole("link", { name: /^ib question banks$/i })).toHaveAttribute("href", "/ib");
  });

  it("puts the direct answer before the supporting detail and shows transparent authorship", () => {
    const article = ARTICLES[0];
    const { container } = render(<ArticleContent article={article} />);

    expect(screen.getByRole("heading", { level: 1, name: article.title })).toBeInTheDocument();
    expect(container.querySelector(".article-answer")).toHaveTextContent(article.answer);
    expect(screen.getByText(/PastPaperPrep team/i)).toBeInTheDocument();
    expect(container.querySelector(".article-answer")?.compareDocumentPosition(container.querySelector(".article-section")!)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(screen.getByRole("heading", { name: /frequently asked questions/i })).toBeInTheDocument();
  });

  it("grounds the IGCSE topical guide in the free resources students actually search for", () => {
    const article = getArticle("igcse-maths-0580-past-papers-by-topic")!;

    expect(article.sections.map(({ heading }) => heading)).toContain("Use free resources without building a resource pile");
    expect(article.sources).toEqual(expect.arrayContaining([
      expect.objectContaining({ href: "https://mathsgenie.co.uk/igcse/maths/cie" }),
      expect.objectContaining({ href: "https://www.cambridgeinternational.org/programmes-and-qualifications/cambridge-igcse-mathematics-0580/past-papers/" }),
    ]));
  });

  it("targets the live pricing queries already earning Search Console impressions", () => {
    expect(getArticle("pastpaperprep-vs-revision-village")).toMatchObject({
      title: "Revision Village Pricing (2026): Monthly vs Full Course",
      description: "Revision Village Gold costs $70 monthly or $249 once for one IB course. Compare free access, full-course billing and PastPaperPrep’s focused practice plans.",
      updatedAt: "2026-12-04",
    });
    expect(getArticle("pastpaperprep-vs-exam-mate")).toMatchObject({
      title: "Exam-Mate Subscription Price: Free and Paid Plans (2026)",
      description: "Exam-Mate Topical Past Papers costs $12 for one month or $120 for 12 months. Compare free limits, Build Exam access and PastPaperPrep’s practice plans.",
      updatedAt: "2026-12-04",
    });
  });

  it("renders factual comparison tables, fresh verification dates, and official sources", () => {
    const revisionVillage = getArticle("pastpaperprep-vs-revision-village")!;
    const examMate = getArticle("pastpaperprep-vs-exam-mate")!;
    const { rerender } = render(<ArticleContent article={revisionVillage} />);

    expect(screen.getByRole("table", { name: /pastpaperprep vs revision village/i })).toBeInTheDocument();
    expect(screen.getByText(/Pricing checked 5 October 2026/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Revision Village Gold pricing/i })).toHaveAttribute(
      "href",
      "https://www.revisionvillage.com/revision-village-gold/",
    );

    rerender(<ArticleContent article={examMate} />);
    expect(screen.getByText(/Pricing checked 21 October 2026/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Exam-Mate Topical Past Papers pricing/i })).toHaveAttribute(
      "href",
      "https://www.exam-mate.com/topicalpastpapers/pricing",
    );
  });
});
