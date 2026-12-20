import { economicsStorageObjectPath, storageObjectPath } from "@/lib/assets";
import { explanationObjectPath, hasExplanation } from "@/lib/explanations";
import { calculatorAllowed } from "@/lib/calculator-policy.mjs";
import { getBank, isLocalEconomicsBank, type BankSlug } from "@/lib/banks";
import { isMcqRow } from "@/lib/mcq-papers";
import { isPrivateRuntimeBank, privateStorageObjectPath } from "@/lib/private-runtime-mapping";
import { verified0580RetrievalAdditions } from "@/lib/igcse-0580-source-retrieval.mjs";
import { project0580Sections } from "@/lib/igcse-0580-section-retrieval-v3.mjs";
import { project0606ApprovedSections } from "@/lib/igcse-0606-section-retrieval-v3.mjs";
import { project0606Topics } from "@/lib/igcse-0606-official.mjs";
import { project0455Sections } from "@/lib/igcse-0455-official.mjs";
import { activeQuestionImagePaths } from "@/lib/reviewed-blank-qp";
import { activeQuestionCropPaths } from "@/lib/retired-crops";
import { IB_SCIENCE_CROP_REPAIR_BANKS, reviewedMarkschemePaths } from "@/lib/reviewed-mcq-answer-repairs";
import { historicalMarks, historicalQuestionPaths } from "@/lib/reviewed-biology-historical-crops";
import { printedMarks } from "@/lib/reviewed-biology-printed-marks";
import { removedPartMarks } from "@/lib/reviewed-science-removed-part-marks";
import { reviewed0606SplitMarks, reviewed0606SplitQuestionPaths, reviewed0606SplitText } from "@/lib/reviewed-0606-question-splits";
import { reviewed0606RightEdgePaths } from "@/lib/reviewed-0606-ms-right-edge-repairs";
import { reviewed0606ContinuationPaths } from "@/lib/reviewed-0606-ms-continuation-repairs";
import { reviewed0580CoreQuestionPaths } from "@/lib/reviewed-0580-core-crop-repairs";
import { reviewed0580SplitMarks, reviewed0580SplitQuestionPaths, reviewed0580SplitText } from "@/lib/reviewed-0580-question-splits";
import { reviewedEconomicsQuestionPaths } from "@/lib/reviewed-economics-question-crops";
import { reviewedScienceQuestionPaths } from "@/lib/reviewed-science-question-crops";
import { reviewedCs0478QuestionPaths } from "@/lib/reviewed-cs-0478-mask-repairs";
import { reviewed2026GapQuestionPaths, reviewed2026GapText } from "@/lib/reviewed-2026-gap-repairs";
import { IB_SHARED_STIMULUS_BANKS, reviewedIbQuestionPaths } from "@/lib/reviewed-ib-shared-stimulus";
import { IB_QUESTION_BOUNDARY_BANKS, reviewedIbBoundaryMarks, reviewedIbBoundaryPaths } from "@/lib/reviewed-ib-question-boundaries";
import { cleanSourceCropPaths } from "@/lib/clean-source-crops";
import granularOverlay from "@/data/math-granular-label-overlay.json";
import aaTaxonomy from "@/data/aa-official-subtopics/taxonomy.json";
import aaOverlay from "@/data/aa-official-subtopics/overlay.json";
import biologyOfficialTaxonomy from "@/data/ib-biology-official-subtopics/taxonomy.json";
import biologyOfficialOverlay from "@/data/ib-biology-official-subtopics/overlay.json";
import { resolveCourseRoute, type CourseRoute } from "@/lib/course-route";
import { project0610Sections } from "@/lib/igcse-0610-official.mjs";
import { project0654Sections } from "@/lib/igcse-0654-official.mjs";
import { project0625Sections } from "@/lib/igcse-0625-official.mjs";
import { project0620Sections } from "@/lib/igcse-0620-official.mjs";
import { currentLabelTags, legacyAaItems } from "@/lib/current-syllabus-tags.mjs";
import { ibChemistryExtensionLabels } from "@/lib/reviewed-ib-chemistry-labels";

const GRANULAR_LABELS = new Map<string, string[]>();
const overlayBankForSlug = (slug: string) => ({
  "igcse-additional": "0606",
  "ib-hl": "ib-aa-hl",
  "ib-sl": "ib-aa-sl",
} as Record<string, string>)[slug] ?? slug;
for (const row of granularOverlay.labels) {
  const key = `${row.bank}:${row.id}`;
  GRANULAR_LABELS.set(key, [...(GRANULAR_LABELS.get(key) ?? []), row.label]);
}

const AA_GROUP_NAMES = new Map(aaTaxonomy.groups.map((group) => [group.id, group.studentFacingName]));
const AA_RECORDS = new Map(aaOverlay.records.map((record) => [`${record.level}:${record.id}`, record]));
const BIOLOGY_GROUP_NAMES = new Map(biologyOfficialTaxonomy.curatedGroups.map((group) => [group.id, group.studentFacingName]));
const BIOLOGY_RECORDS = new Map(biologyOfficialOverlay.rows.map((record) => [`${record.bank}:${record.id}`, record]));

type ClassificationProvenance = {
  oldPrimaryTopic: string;
  oldSecondaryTopics: string[];
  oldSkills: string[];
  oldSubtopics: string[];
  legacyGranularLabels: string[];
  status: "accepted" | "blocked";
  blockedReason: string | null;
};

type AaRecord = (typeof aaOverlay.records)[number];
type BiologyRecord = (typeof biologyOfficialOverlay.rows)[number];

function isCurrentAa(slug: BankSlug, raw: RawQuestion): "SL" | "HL" | null {
  if (slug === "ib-sl" && text(raw.subject).toLocaleLowerCase() === "mathematics: analysis and approaches sl") return "SL";
  if (slug === "ib-hl" && text(raw.courseEra) === "aa-hl" && text(raw.course).toLocaleLowerCase() === "mathematics: analysis and approaches hl") return "HL";
  return null;
}

function aaClassification(slug: BankSlug, raw: RawQuestion): { record: AaRecord; provenance: ClassificationProvenance; primaryTopic: string; secondaryTopics: string[]; subtopics: string[]; skills: string[] } | null {
  const level = isCurrentAa(slug, raw);
  if (!level) return null;
  const record = AA_RECORDS.get(`${level}:${text(raw.id)}`);
  if (!record) throw new Error(`Missing official AA classification for ${raw.id}`);
  const oldLabels = GRANULAR_LABELS.get(`${overlayBankForSlug(slug)}:${text(raw.id)}`) ?? [];
  const provenance = {
    oldPrimaryTopic: record.provenance.oldPrimaryTopic,
    oldSecondaryTopics: record.provenance.oldSecondaryTopics,
    oldSkills: record.provenance.oldSkills,
    oldSubtopics: record.provenance.oldSubtopics,
    legacyGranularLabels: oldLabels,
    status: record.status as "accepted" | "blocked",
    blockedReason: record.blockedReason,
  } satisfies ClassificationProvenance;
  return {
    record,
    provenance,
    primaryTopic: record.primaryTopic,
    secondaryTopics: record.secondaryTopics,
    subtopics: record.status === "accepted" ? record.subtopics.map((id) => AA_GROUP_NAMES.get(id) ?? (() => { throw new Error(`Unknown official AA group ${id}`); })()) : [],
    skills: [],
  };
}

function isBiologyBank(slug: BankSlug): boolean {
  return slug === "ib-biology-hl" || slug === "ib-biology-sl";
}

function biologyClassification(slug: BankSlug, raw: RawQuestion): { record: BiologyRecord; provenance: ClassificationProvenance; primaryTopic: string; secondaryTopics: string[]; subtopics: string[]; skills: string[] } | null {
  if (!isBiologyBank(slug)) return null;
  const record = BIOLOGY_RECORDS.get(`${slug}:${text(raw.id)}`);
  if (!record) throw new Error(`Missing official Biology classification for ${raw.id}`);
  const groups = [record.primary, ...record.secondary].filter(Boolean) as Array<NonNullable<typeof record.primary>>;
  const provenance = {
    oldPrimaryTopic: record.provenance.oldPrimaryTopic,
    oldSecondaryTopics: record.provenance.oldSecondaryTopics,
    oldSkills: record.provenance.oldSkills,
    oldSubtopics: record.provenance.oldSubtopics,
    legacyGranularLabels: record.provenance.oldGranularLabels,
    status: record.blocked ? "blocked" : "accepted",
    blockedReason: record.blockedReasons.join("; ") || null,
  } satisfies ClassificationProvenance;
  return {
    record,
    provenance,
    primaryTopic: record.primary?.parentTopic ?? (text(raw.primaryTopic) || "Other"),
    secondaryTopics: [...new Set(groups.slice(1).map((group) => group.parentTopic))],
    subtopics: groups.map((group) => BIOLOGY_GROUP_NAMES.get(group.id) ?? (() => { throw new Error(`Unknown official Biology group ${group.id}`); })()),
    skills: [],
  };
}

/** One printing of a question: the year, session and set (zone) it appears in. */
export type QuestionSet = { year: number; session: string; zone: string; paper: number };

export type UnifiedQuestion = {
  id: string;
  bankSlug: BankSlug;
  number: number;
  paper: number;
  syllabusRoute?: CourseRoute;
  /** CBSE: the other sets this question is printed in (see src/lib/cbse-sets.mjs). */
  alsoIn?: QuestionSet[];
  year: number;
  session: string;
  primaryTopic: string;
  secondaryTopics: string[];
  skills: string[];
  subtopics: string[];
  secondarySubtopics: string[];
  granularLabels?: string[];
  /** Era-qualified official syllabus units and additive retrieval facets. */
  officialCodeRefs?: string[];
  retrievalFacets?: string[];
  /** AA only: the official syllabus items (items.json ids, e.g. "3.4") this question assesses; a subset of its groups' member items. */
  officialItems?: string[];
  classificationProvenance?: ClassificationProvenance;
  subject: string;
  courseEra: string;
  option: string;
  zone: string;
  component: string;
  calculator: boolean | null;
  marks: number | null;
  /** A multiple-choice question (see isMcqRow), set when the bank is loaded: PDFs trim the blank tail of its crop. */
  multipleChoice?: true;
  summary: string;
  accessibleText: string;
  searchText: string;
  questionImages: string[];
  markschemeImages: string[];
  questionImageCount: number;
  markschemeImageCount: number;
  /** Pixel [width, height] per question image (src/data/image-shapes), set only on card metadata sent to the page. */
  imageSizes?: Array<[number, number] | null>;
  /** Visible height per question image when its blank tail is trimmed on screen (src/lib/question-trims.ts). */
  imageTrims?: Array<number | null>;
  /**
   * Shared case study: the first `stimulusImageCount` question images are the case study's crops, stored once and
   * referenced by every question that uses them. A worksheet prints them once, before the first of those questions.
   */
  stimulusId?: string;
  stimulusImageCount?: number;
  /** Content identity of the case crops (first 16 hex of the sha256 of their ordered hashes): equal across variants that print the same case. */
  stimulusKey?: string;
  questionAssetPaths: string[];
  markschemeAssetPaths: string[];
  /** True when a verified worked explanation is published for this question. */
  hasExplanation?: boolean;
  explanationAssetPaths?: string[];
  solution: string | null;
  sourceQuestionUrl: string | null;
  sourceMarkSchemeUrl: string | null;
};

export type QuestionRichDetails = Pick<UnifiedQuestion, "summary" | "accessibleText" | "solution" | "sourceQuestionUrl" | "sourceMarkSchemeUrl">;

type RawQuestion = Record<string, unknown>;

export type QuestionSort = "paper" | "topic" | "marks-desc" | "marks-asc";

export type QuestionFilters = {
  /** @deprecated Use `topics` so primary and secondary topics share one path. */
  topic?: string;
  year?: string;
  paper?: string;
  search?: string;
  topics?: string[];
  /** Picked topics must be a question's main topic, not just tag one of its parts. */
  mainTopicOnly?: boolean;
  subtopics?: string[];
  granularLabels?: string[];
  officialCodeRefs?: string[];
  /** AA only: keep questions tagged with any of these syllabus items; other banks ignore it. */
  officialItems?: string[];
  retrievalFacets?: string[];
  years?: string[];
  papers?: string[];
  sessions?: string[];
  subjects?: string[];
  zones?: string[];
  courseEras?: string[];
  options?: string[];
  components?: string[];
  calculator?: Array<"calculator" | "non-calculator">;
  sort?: QuestionSort;
};


function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

function record(value: unknown): RawQuestion {
  return value && typeof value === "object" && !Array.isArray(value) ? value as RawQuestion : {};
}

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

/** A runtime row's other printings (an IB Psychology prompt set identically in two time zones is one row): each must be complete. */
function rawAlsoIn(value: unknown): QuestionSet[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => {
    const item = record(entry);
    const set = { year: integer(item.year), session: text(item.session), zone: text(item.zone), paper: integer(item.paper) };
    return set.year && set.session && set.zone && set.paper ? [set] : [];
  });
}

/** A runtime row's other printings (an IB ESS prompt set identically in two time zones is one row): each must be complete. */
function rawAlsoIn(value: unknown): QuestionSet[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => {
    const item = record(entry);
    const set = { year: integer(item.year), session: text(item.session), zone: text(item.zone), paper: integer(item.paper) };
    return set.year && set.session && set.zone && set.paper ? [set] : [];
  });
}

function nullableText(value: unknown): string | null {
  const valueText = text(value).trim();
  return valueText || null;
}

/** Other printings a runtime row records itself (IB History time-zone repeats); CBSE derives its own from alias ids. */
function questionSets(value: unknown): QuestionSet[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((set) => {
    if (!set || typeof set !== "object") return [];
    const row = set as Record<string, unknown>;
    const out = { year: integer(row.year), session: text(row.session), zone: text(row.zone), paper: integer(row.paper) };
    return out.year > 0 && out.session && out.zone && out.paper > 0 ? [out] : [];
  });
}

function integer(value: unknown): number {
  return typeof value === "number" ? value : Number.parseInt(String(value), 10) || 0;
}

function assetUrl(slug: BankSlug, path: string, economicsAssetMode: "local" | "private" = "local"): string {
  if (/^https?:\/\//.test(path)) return path;
  if (isPrivateRuntimeBank(slug) && economicsAssetMode === "private") return privateStorageObjectPath(slug, path);
  if (isLocalEconomicsBank(slug)) {
    const relative = path.replace(/^\/+/, "");
    const segments = relative.split("/");
    if (!relative || segments.some((segment) => !segment || segment === "." || segment === "..")) {
      throw new Error("Local preview asset path is invalid");
    }
    return economicsAssetMode === "private"
      ? economicsStorageObjectPath(slug, relative)
      : `/api/local-preview-assets/${slug}/${relative}`;
  }
  const base = getBank(slug)?.sourceBaseUrl;
  return `${base}/${path.replace(/^\//, "")}`;
}

function normalizeQuestion(slug: BankSlug, raw: RawQuestion, economicsAssetMode: "local" | "private", applyReviewedBlankPages: boolean): UnifiedQuestion {
  const sourceAddition = slug === 'igcse' ? verified0580RetrievalAdditions(raw) : null;
  const official0580 = slug === "igcse" ? project0580Sections(raw) : null;
  const accessibleText = reviewed0580SplitText(slug, text(raw.id), reviewed0606SplitText(slug, text(raw.id), reviewed2026GapText(slug, text(raw.id), text(raw.accessibleText))));
  const summary = text(raw.summary) || accessibleText.slice(0, 220);
  const aa = aaClassification(slug, raw);
  const biology = biologyClassification(slug, raw);
  const additional = slug === "igcse-additional" ? project0606Topics(raw) : null;
  const official0606 = slug === "igcse-additional" ? project0606ApprovedSections(raw) : null;
  const economics0455 = slug === "igcse-economics-0455" ? project0455Sections(raw) : null;
  const igcseBiology = slug === "igcse-biology-0610" ? project0610Sections(raw) : null;
  const coordinated = slug === "igcse-coordinated-sciences-0654" ? project0654Sections(raw) : null;
  const physics0625 = slug === "igcse-physics-0625" ? project0625Sections(raw) : null;
  const chemistry0620 = slug === "igcse-chemistry-0620" ? project0620Sections(raw) : null;
  const ibChemistryExtension = ibChemistryExtensionLabels(slug, text(raw.id), text(raw.primaryTopic), strings(raw.subtopics), strings(raw.secondaryTopics));
  const primaryTopic = aa?.primaryTopic ?? biology?.primaryTopic ?? chemistry0620?.primaryTopic ?? physics0625?.primaryTopic ?? coordinated?.primaryTopic ?? igcseBiology?.primaryTopic ?? additional?.primaryTopic ?? ibChemistryExtension?.primaryTopic ?? (text(raw.primaryTopic) || "Other");
  const originalSecondaryTopics = aa?.secondaryTopics ?? biology?.secondaryTopics ?? chemistry0620?.secondaryTopics ?? physics0625?.secondaryTopics ?? coordinated?.secondaryTopics ?? igcseBiology?.secondaryTopics ?? additional?.secondaryTopics ?? ibChemistryExtension?.secondaryTopics ?? strings(raw.secondaryTopics);
  // Reviewed current-syllabus labels for an older-syllabus row (src/lib/current-syllabus-tags.mjs).
  const currentTags = currentLabelTags(slug, text(raw.id));
  const taggedSecondaryTopics = currentTags ? [...new Set([...originalSecondaryTopics, ...currentTags.topics])].filter((topic) => topic !== primaryTopic) : originalSecondaryTopics;
  const secondaryTopics = slug === "igcse" ? [...new Set([...originalSecondaryTopics, ...(sourceAddition?.secondaryTopics ?? []), ...(official0580?.secondaryTopics ?? [])])].filter((topic) => topic !== primaryTopic) : slug === "igcse-additional" ? [...new Set([...originalSecondaryTopics, ...(official0606?.secondaryTopics ?? [])])].filter(topic => topic !== primaryTopic) : taggedSecondaryTopics;
  const controlledSkills = aa?.skills ?? biology?.skills ?? strings(raw.skills);
  const studentSubtopics = aa?.subtopics ?? biology?.subtopics ?? chemistry0620?.subtopics ?? physics0625?.subtopics ?? coordinated?.subtopics ?? igcseBiology?.subtopics ?? economics0455?.subtopics ?? ibChemistryExtension?.subtopics ?? strings(raw.subtopics);
  const secondarySubtopics = biology ? biology.subtopics.slice(1) : strings(raw.secondarySubtopics);
  const detailedSubtopics = strings(raw.detailedSubtopics);
  const subtopics = Array.from(new Set(
    studentSubtopics.length
      ? studentSubtopics
      : isLocalEconomicsBank(slug)
        ? detailedSubtopics
        : controlledSkills,
  ));
  for (const label of [...(sourceAddition?.subtopics ?? []), ...(official0580?.subtopics ?? []), ...(official0606?.subtopics ?? []), ...(currentTags?.labels ?? [])]) if (!subtopics.includes(label)) subtopics.push(label);
  // `detailedSubtopics` is the richer classification vocabulary used by the
  // reconciled 0580 source. Keep every vocabulary during the runtime
  // migration: v2-native `skills`, legacy `subtopics`, and detailed labels may
  // temporarily coexist with different coverage.
  const skillSeed = controlledSkills.length
    ? controlledSkills
    : detailedSubtopics.length
      ? detailedSubtopics
      : subtopics;
  const skills = aa || biology ? [] : isLocalEconomicsBank(slug)
    ? Array.from(new Set(controlledSkills))
    : Array.from(new Set([
      ...skillSeed,
      ...controlledSkills,
      ...detailedSubtopics,
      ...subtopics,
      ...(igcseBiology?.aliases ?? []),
      ...(coordinated?.aliases ?? []),
      ...(physics0625?.aliases ?? []),
      ...(chemistry0620?.aliases ?? []),
      ...(sourceAddition?.subtopics ?? []), ...(official0580?.subtopics ?? []), ...(official0606?.subtopics ?? []),
    ]));
  const officialMarkscheme = record(raw.officialMarkscheme);
  const solution = nullableText(raw.solution) ?? nullableText(raw.independentSolution);
  const sourceQuestionImages = strings(raw.questionImages);
  const questionImages = cleanSourceCropPaths(slug, applyReviewedBlankPages
    // Bank-scoped reviewed question-crop repairs; each returns other banks' paths unchanged.
    ? reviewed0580SplitQuestionPaths(slug, text(raw.id), reviewed0580CoreQuestionPaths(slug, text(raw.id), historicalQuestionPaths(slug, text(raw.id), activeQuestionCropPaths(slug, text(raw.id), activeQuestionImagePaths(slug, text(raw.id), reviewedEconomicsQuestionPaths(slug, text(raw.id), reviewedScienceQuestionPaths(slug, text(raw.id), reviewed0606SplitQuestionPaths(slug, text(raw.id), reviewedCs0478QuestionPaths(slug, text(raw.id), reviewed2026GapQuestionPaths(slug, text(raw.id), sourceQuestionImages))))))))))
    : IB_SHARED_STIMULUS_BANKS.has(slug) || IB_QUESTION_BOUNDARY_BANKS.has(slug)
      ? reviewedIbQuestionPaths(slug, text(raw.id), reviewedIbBoundaryPaths(slug, text(raw.id), sourceQuestionImages))
    : sourceQuestionImages).map((path) => assetUrl(slug, path, economicsAssetMode));
  const markschemeImagePaths = isPrivateRuntimeBank(slug)
    ? Array.from(new Set([...strings(raw.markschemeImages), ...strings(officialMarkscheme.images)]))
    : [...strings(raw.markschemeImages), ...strings(officialMarkscheme.images)];
  const activeMarkschemePaths = applyReviewedBlankPages || slug === 'ib-ai-hl' || slug === 'ib-hl' || IB_SCIENCE_CROP_REPAIR_BANKS.has(slug)
    ? reviewed0606ContinuationPaths(slug, text(raw.id), reviewed0606RightEdgePaths(slug, text(raw.id), reviewedMarkschemePaths(slug, text(raw.id), markschemeImagePaths))) : markschemeImagePaths;
  const markschemeImages = cleanSourceCropPaths(slug, activeMarkschemePaths).map((path) => assetUrl(slug, path, economicsAssetMode));
  const searchable = [
    primaryTopic,
    ...secondaryTopics,
    ...subtopics,
    ...skills,
    summary,
    // A bank can name the text to search when its accessible text carries a long shared case (IB Business Management),
    // so one word from a case does not match every question of that paper.
    text(raw.searchSourceText) || accessibleText,
    solution ?? "",
  ]
    .join(" ")
    .toLocaleLowerCase();

  const paper = integer(raw.paper);
  const marks = reviewed0580SplitMarks(slug, text(raw.id), reviewedIbBoundaryMarks(slug, text(raw.id), removedPartMarks(slug, text(raw.id), reviewed0606SplitMarks(slug, text(raw.id), printedMarks(slug, text(raw.id), historicalMarks(slug, text(raw.id), typeof raw.marks === "number" ? raw.marks : null))))));

  return {
    id: text(raw.id),
    bankSlug: slug,
    number: integer(raw.number),
    paper,
    syllabusRoute: resolveCourseRoute(slug, paper, raw.syllabusRoute, primaryTopic),
    ...(rawAlsoIn(raw.alsoIn).length ? { alsoIn: rawAlsoIn(raw.alsoIn) } : {}),
    year: integer(raw.year),
    session: text(raw.session),
    primaryTopic,
    secondaryTopics,
    skills,
    subtopics,
    secondarySubtopics,
    granularLabels: aa || biology ? [] : GRANULAR_LABELS.get(`${overlayBankForSlug(slug)}:${text(raw.id)}`) ?? [],
    officialCodeRefs: biology ? biology.record.officialCodes : chemistry0620?.codeRefs ?? physics0625?.codeRefs ?? coordinated?.codeRefs ?? igcseBiology?.codeRefs ?? economics0455?.codeRefs ?? [...strings(raw.officialCodeRefs), ...(official0580?.codeRefs ?? []), ...(official0606?.codeRefs ?? [])],
    retrievalFacets: strings(raw.retrievalFacets),
    ...(aa?.record.officialItems?.length ? { officialItems: [...aa.record.officialItems] } : legacyAaItems(slug, text(raw.id))?.length ? { officialItems: [...legacyAaItems(slug, text(raw.id))!] } : {}),
    classificationProvenance: aa?.provenance ?? biology?.provenance,
    subject: text(raw.subject) || text(raw.course),
    courseEra: biology?.record.era ?? text(raw.courseEra),
    option: text(raw.p3Option),
    zone: text(raw.timezone) || text(raw.zone),
    component: text(raw.component),
    calculator: calculatorAllowed(slug, { paper, year: integer(raw.year) }),
    marks,
    // Decided here, from the raw row, because CBSE needs its `format`, which nothing downstream keeps.
    ...(isMcqRow(slug, { marks, component: text(raw.component), format: raw.format }) ? { multipleChoice: true as const } : {}),
    summary,
    accessibleText,
    searchText: searchable,
    questionImages,
    markschemeImages,
    questionImageCount: questionImages.length,
    markschemeImageCount: markschemeImages.length,
    ...(questionSets(raw.alsoIn).length ? { alsoIn: questionSets(raw.alsoIn) } : {}),
    ...(text(raw.stimulusId) && integer(raw.stimulusImageCount) > 0 && integer(raw.stimulusImageCount) < questionImages.length
      ? { stimulusId: text(raw.stimulusId), stimulusImageCount: integer(raw.stimulusImageCount), ...(text(raw.stimulusKey) ? { stimulusKey: text(raw.stimulusKey) } : {}) } : {}),
    questionAssetPaths: isPrivateRuntimeBank(slug)
      ? questionImages
      : questionImages.map((path) => storageObjectPath(slug, path)),
    markschemeAssetPaths: isPrivateRuntimeBank(slug)
      ? markschemeImages
      : markschemeImages.map((path) => storageObjectPath(slug, path)),
    ...(hasExplanation(slug, text(raw.id)) ? { hasExplanation: true, explanationAssetPaths: [explanationObjectPath(slug, text(raw.id))] } : {}),
    solution,
    sourceQuestionUrl: nullableText(raw.sourceQuestionUrl) ?? nullableText(raw.sourceUrl) ?? nullableText(raw.pdfUrl),
    sourceMarkSchemeUrl: nullableText(raw.sourceMarkSchemeUrl) ?? nullableText(raw.markschemeUrl),
  };
}

export function normalizeBankQuestions(
  slug: BankSlug,
  rawQuestions: RawQuestion[],
  options: { economicsAssetMode?: "local" | "private"; applyReviewedBlankPages?: boolean } = {},
): UnifiedQuestion[] {
  return rawQuestions
    .map((question) => normalizeQuestion(slug, question, options.economicsAssetMode ?? "local", options.applyReviewedBlankPages ?? false))
    .sort((a, b) => b.year - a.year
      || a.paper - b.paper
      || a.number - b.number
      || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}
