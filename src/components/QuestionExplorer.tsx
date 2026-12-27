"use client";

import { HelperLauncher } from "@/components/helper/HelperLauncher";
import { helperEnabledForBank } from "@/lib/helper/config";
import { rememberRecentQuestion } from "@/lib/helper/recent-question";
import { BANK_OPEN_EVENT, type BankOpenDetail } from "@/lib/helper/site-config";
import { Fragment, useCallback, useDeferredValue, useEffect, useEffectEvent, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from "react";
import { CALCULATOR_FILTER_BANKS } from "@/lib/calculator-policy.mjs";
import dynamic from "next/dynamic";
import { IntentPrefetchLink } from "@/components/IntentPrefetchLink";
import { AnswerReviseLink, NotesTopicCard } from "@/components/NotesTopicCard";
import type { CourseTone } from "@/components/CourseIcon";
import type { NotesCard, NotesCardLesson } from "@/lib/course-notes/group-lessons";
import { notesLinkFor } from "@/lib/course-notes/notes-link-key";
import { notesCardLesson, notesCardView } from "@/lib/notes-card";
import { TopicFrequencyFallback, TopicFrequencyLine, useTopicFrequency } from "@/components/TopicFrequency";
import { BookmarkSimple, BookOpenText, CaretDown, Check, DownloadSimple, FilePlus, FileText, Funnel, MagnifyingGlass, MagnifyingGlassPlus, ShareNetwork, X } from "@phosphor-icons/react";
import { GradeControl, ResultBadge, useResultSaved } from "@/components/practice/GradeControl";
import { isGrade, needsRetry, type Grade, type QuestionResult } from "@/lib/practice-results";
import type { PdfAnswerPlacement, PdfContent } from "@/lib/pdf-export";
import { AnswerPlacementPrompt } from "@/components/AnswerPlacementPrompt";
import { LargeExportConfirm } from "@/components/LargeExportConfirm";
import { LARGE_PDF_QUESTIONS } from "@/lib/export-limits";
import { suggestWorksheetTitle } from "@/lib/worksheet-title";
import { MAX_SET_QUESTIONS, partSizesInWords, splitIntoSets } from "@/lib/worksheet-split";
import { PeriodicTableButton } from "@/components/PeriodicTableButton";
import { FormulaListButton } from "@/components/FormulaListButton";
import { hasPeriodicTable } from "@/lib/periodic-table";
import { isNotSatSeries } from "@/lib/series-notes";
import { rememberBoardOfBank } from "@/lib/remembered-board";
import { MAX_PDF_QUESTIONS } from "@/lib/export-limits";
import { fetchExplanation } from "@/lib/explanation-client";
import type { Explanation } from "@/lib/explanation-format";
import { hasFreeTier, isPreviewQuestion } from "@/lib/access";
import { BANK_CATALOG } from "@/lib/catalog";
import { bankYearFacts, feedTeaserPool, upgradeHref, yearRangeLabel, UPGRADE_PRICE_LABEL, UPGRADE_PRICE_MONTH, type FeedTeaser, type UpgradePlacement } from "@/lib/upgrade-copy";

import { filterQuestions, routeZones } from "@/lib/question-filter";
import { EXPLORER_PAGE_SIZE, MAX_SHARED_PAGES, parseExplorerState, serializeExplorerState, preserveClearedRoutePreset, stripRoutePreset, withRoutePreset, type ExplorerFilterKey, type ExplorerSearchParams, type ExplorerState } from "@/lib/explorer-state";
import { encodeSharedSet, parseSharedSet } from "@/lib/shared-question-set";
import { topicProgress, type TopicProgress } from "@/lib/practice-progress";
import { TopicRing } from "@/components/TopicRing";
import type { QuestionFilters, QuestionSort, UnifiedQuestion } from "@/lib/questions";
import type { AssetRequest } from "@/lib/asset-access";
import type { BankSlug } from "@/lib/banks";
import { FIRST_SCREEN_HEADER, FIRST_SCREEN_SIGN_LIMIT, FREE_PUBLIC_ASSET_LIFETIME_MS, fetchFreeAssets, parseSignedAssets, fetchPdfAssets, fetchSignedAssets, PdfSignError, pdfFailureReason, isSignedAssetFresh, signAssetBatches, lapsedSignedAssetExpiry, preferSignedFreeAssets, resetFreeAssetRecovery, signedAssetKey, type SignedAsset } from "@/lib/signed-assets";
import type { FirstScreenFreeAsset } from "@/lib/free-public-assets";
import { useListScrollAnchor } from "@/components/useListScrollAnchor";
import { buildPaperPath } from "@/lib/worksheet-build-links";
import { isFreePublicAssetUrl } from "@/lib/free-asset-index";
import { pulseSuccess, shakeElement } from "@/lib/button-feedback";
import { documentHasSupabaseAuthCookie, subscribeToSessionChanges } from "@/lib/supabase/auth-cookie";
import { forgetAsset, readCachedAccess, readCachedAssets, rememberAssets, sessionFingerprint, sessionLifecycleOwner, writeCachedAccess } from "@/lib/member-session-cache";
import { mergeQuestionRichDetails, publicMetadataToQuestion } from "@/lib/public-question";
import type { PublicBankIndex } from "@/lib/question-index";
import { defaultRouteSelection, matchesCourseRoute, readRememberedRoute, rememberRoute, routeConfigFor, supportsCourseRoute, type CourseRouteSelection } from "@/lib/course-route";
import { getSubtopicGroups, getTopicOptions } from "@/lib/taxonomy-router";
import { emptySubtopics, orderByAvailability, subtopicYearSpan } from "@/lib/subtopic-availability";
import { earlierMappingFor, earlierSyllabusFor, filtersWithCurrentNames, primaryTopicOf } from "@/lib/earlier-syllabus";
import { FilterSearch } from "@/components/FilterSearch";
import { getMathsPickerGroups, getMathsPickerTopics, isCleanMathsBank, isMathsEarlierToken } from "@/lib/maths-picker";
import { displayedQuestionSubtopics, formatMathsPickerLabel, formatPublicLabel, formatQuestionTopic } from "@/lib/presentation";
import { assetHost } from "@/lib/asset-host";
import { browserAccountId, trackProductEvent } from "@/lib/product-analytics";
import { searchQuery, useSettledSearch } from "@/lib/search-analytics";
import { ANONYMOUS_FREE_QUESTION_LIMIT, getFreeQuestionGate } from "@/lib/free-question-gate";
import { FreeQuestionSignupGate } from "@/components/FreeQuestionSignupGate";
import { Testimonial } from "@/components/Testimonial";
import { PDF_TESTIMONIAL, testimonialForBank } from "@/lib/testimonials";
import { qualificationIdOfSlug } from "@/lib/qualifications";
import { FeedDepthCard, FeedNewPapersCard, FeedNotesCard, FeedPdfCard, FeedPepperCard, FeedSaleCard, FeedTeaserCard, FeedTimelineCard, PracticeMilestone, trackUpgrade, useUpgradeView } from "@/components/UpgradeNudges";
import { depthHeadline, feedCardAt, feedCardOrder, withSignupCards, type FeedCardKind } from "@/lib/feed-cards";
import { FeedSignupCard, GuestSignupBar } from "@/components/GuestSignupPrompts";
import { useAnnualSaleLive } from "@/components/useAnnualSaleLive";
import { WorksheetEditCard } from "@/components/WorksheetEditCard";
import { McqAnswerView } from "@/components/McqAnswerView";
import { AssetPlaceholder, MarkSchemeImage, SourceCropImage } from "@/components/SourceCropImage";
import { QuestionImageZoom } from "@/components/QuestionImageZoom";
import { visiblePlaceholderSize } from "@/lib/reviewed-blank-tails";
import { trimmedSize } from "@/lib/question-trims";
import { QuestionReport } from "@/components/QuestionReport";
import { fullPaperQuestionHref } from "@/lib/paper-question-links";
import { rememberRecentBank } from "@/lib/recent-banks";
import "./worksheet-workspace.css";

type MultiKey = ExplorerFilterKey;


// KaTeX loads only when someone opens an explanation. Opening one waits for this module and the
// data together, and its fallback is the panel's own loading box, so the box never changes height
// between "loading" and "content" (a smaller fallback was a second late shift).
const loadExplanationPanel = () => import("@/components/ExplanationPanel");
const ExplanationPanel = dynamic(loadExplanationPanel, { ssr: false, loading: () => <AssetPlaceholder size={TYPICAL_EXPLANATION_BOX} label="Loading explanation" /> });
const SECONDARY_FILTER_KEYS: MultiKey[] = [
  "sessions", "components", "calculator", "subjects", "courseEras", "options", "zones", "granularLabels", "officialCodeRefs", "retrievalFacets",
];

const SORT_OPTIONS: readonly { value: QuestionSort; label: string }[] = [
  { value: "paper", label: "Newest papers" },
  { value: "topic", label: "Topic" },
  { value: "marks-desc", label: "Marks: high to low" },
  { value: "marks-asc", label: "Marks: low to high" },
];

/**
 * The default sort is also the one the URL omits, so it is the only state the reader has not
 * chosen. Its trigger stays the compact "Sort" label instead of spelling out "Newest papers";
 * once any option is chosen the trigger names that choice. `aria-label` always announces the
 * real sort, so the accessible name stays more precise than the visible label.
 */
const DEFAULT_SORT: QuestionSort = "paper";

function SortSelector({ value, onChange }: { value: QuestionSort; onChange: (value: QuestionSort) => void }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const optionRefs = useRef(new Map<QuestionSort, HTMLButtonElement>());
  const listboxId = useId();
  const labelId = useId();
  const selected = SORT_OPTIONS.find((option) => option.value === value) ?? SORT_OPTIONS[0];
  const isDefaultSort = value === DEFAULT_SORT;

  useEffect(() => {
    if (!open) return;
    optionRefs.current.get(value)?.focus();
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open, value]);

  const choose = (next: QuestionSort) => {
    onChange(next);
    setOpen(false);
    window.requestAnimationFrame(() => triggerRef.current?.focus());
  };

  const onOptionKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>, index: number) => {
    if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
      triggerRef.current?.focus();
      return;
    }
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      choose(SORT_OPTIONS[index].value);
      return;
    }
    const nextIndex = event.key === "Home"
      ? 0
      : event.key === "End"
        ? SORT_OPTIONS.length - 1
        : event.key === "ArrowDown"
          ? (index + 1) % SORT_OPTIONS.length
          : event.key === "ArrowUp"
            ? (index - 1 + SORT_OPTIONS.length) % SORT_OPTIONS.length
            : null;
    if (nextIndex !== null) {
      event.preventDefault();
      optionRefs.current.get(SORT_OPTIONS[nextIndex].value)?.focus();
    }
  };

  return (
    <div className="sort-field" ref={rootRef}>
      <span className="sr-only" id={labelId}>Sort questions</span>
      <button
        ref={triggerRef}
        className="sort-select-trigger"
        type="button"
        aria-label={`Sort questions: ${selected.label}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        onClick={() => setOpen((current) => !current)}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            setOpen(true);
          }
        }}
      >
        <span>{isDefaultSort ? "Sort" : <><small>Sort</small>{selected.label}</>}</span>
        <CaretDown aria-hidden="true" weight="bold" />
      </button>
      {open && (
        <div className="sort-select-menu" id={listboxId} role="listbox" aria-labelledby={labelId}>
          {SORT_OPTIONS.map((option, index) => (
            <button
              key={option.value}
              ref={(element) => { if (element) optionRefs.current.set(option.value, element); else optionRefs.current.delete(option.value); }}
              className="sort-select-option"
              type="button"
              role="option"
              aria-selected={option.value === value}
              onClick={() => choose(option.value)}
              onKeyDown={(event) => onOptionKeyDown(event, index)}
            >
              <span>{option.label}</span>
              {option.value === value && <Check aria-hidden="true" weight="bold" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function unique(questions: UnifiedQuestion[], value: (question: UnifiedQuestion) => string | string[]): string[] {
  // One collator instance is reused across every sort pass; a fresh Intl.Collator per
  // comparison (what localeCompare builds internally) dominated the filter-option work.
  const collator = new Intl.Collator(undefined, { numeric: true });
  return [...new Set(questions.flatMap((question) => value(question)).filter(Boolean))].sort((a, b) => collator.compare(a, b));
}

/** One-shot intents from a sign-in return (`save`, `grade`): used once, never kept on the address, or a refresh repeats them. */
function withoutOneShotParams(params: URLSearchParams) {
  params.delete("save");
  params.delete("grade");
  return params;
}

export type ExplorerAccess = { authenticated: boolean; bankAccess: boolean; canExportPdf: boolean };
/** results: the latest "Did you get it right?" / Pepper result per question; null when it couldn't be read. */
export type ExplorerStudyState = { savedIds: string[]; attemptedIds: string[]; results?: Record<string, QuestionResult> | null };

const DEFAULT_EXPLORER_STATE: ExplorerState = { search: "", sort: DEFAULT_SORT, filters: {}, freeOnly: false, savedOnly: false, courseRoute: "all", visible: EXPLORER_PAGE_SIZE };
const EMPTY_STUDY_STATE: ExplorerStudyState = { savedIds: [], attemptedIds: [] };

/**
 * Every free/paid upsell in the explorer resolves to exactly one next action with one
 * label. Three competing calls to action (preview the full bank, view plans, sign in and
 * choose a plan) made the free funnel ambiguous; the free-only toggle it replaced still
 * lives in the Filters panel as "Free questions only".
 */
const PLANS_LABEL = "View plans";
const plansHrefFor = (authenticated: boolean) => (authenticated ? "/pricing" : "/login?next=/pricing");
const subscribeToNothing = () => () => {};
// R2 signing never checks an object exists, so a missing image is only visible here.
function trackAssetLoadFailure(bank: string, questionId: string, kind: "question" | "answer", outcome: "expired_resign" | "error_resign" | "public_fallback" | "failed", url: string | undefined) {
  trackProductEvent("asset_load_failed", { bank, question_id: questionId.slice(0, 120), kind, outcome, host: assetHost(url), user_id: browserAccountId() });
}
const hydratedSnapshot = () => true;
const serverSnapshot = () => false;
/** The filters, search, sort and route that pick a result list; equal keys list the same questions. */
const resultStateKey = (state: Pick<ExplorerState, "search" | "sort" | "filters" | "partialTopics" | "courseRoute">) => JSON.stringify([
  state.search.trim(), state.sort, Boolean(state.partialTopics), state.courseRoute,
  Object.entries(state.filters).filter(([, values]) => values?.length).sort(([a], [b]) => a.localeCompare(b)),
]);

const readAuthCookiePresent = () => documentHasSupabaseAuthCookie(document.cookie);
/** Which signed-in/out period this page belongs to; unchanged by token refreshes. */
const cacheOwner = (): string | null => sessionLifecycleOwner(document.cookie);
/** Private caches follow the exact login cookie; null means don't reuse anything. */
const privateCacheOwner = (): string | null => sessionFingerprint(document.cookie);
const serverHasNoAuthCookie = () => false;
const GUEST_REVEALS_BEFORE_SIGNUP_BAR = 3;
const SIGNUP_BAR_DISMISSED_KEY = "ppp:signup-bar-dismissed";
const anonymousAccess: ExplorerAccess = { authenticated: false, bankAccess: false, canExportPdf: false };
const dailyDownloadLimitMessage = "Daily download limit reached. Try again tomorrow.";
/** Preserve only approved guidance, never private storage or upstream error details. */
const assetFailureMessage = (error: unknown, fallback: string) =>
  error instanceof Error && error.message === dailyDownloadLimitMessage ? dailyDownloadLimitMessage : fallback;

/** Modal basics shared by the explorer's small dialogs: body scroll lock, Escape to close, Tab kept inside. */
function trapDialogFocus(dialog: HTMLElement | null, onClose: () => void) {
  const previousOverflow = document.body.style.overflow;
  document.body.style.overflow = "hidden";
  const focusable = () => [...(dialog?.querySelectorAll<HTMLElement>("button:not([disabled]), a[href]") ?? [])];
  focusable()[0]?.focus();
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape") {
      event.preventDefault();
      onClose();
      return;
    }
    if (event.key !== "Tab") return;
    const items = focusable();
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };
  document.addEventListener("keydown", onKeyDown);
  return () => {
    document.removeEventListener("keydown", onKeyDown);
    document.body.style.overflow = previousOverflow;
  };
}

export function QuestionExplorer(props: Parameters<typeof SessionQuestionExplorer>[0]) {
  const subscribeToOwner = useCallback((listener: () => void) => subscribeToSessionChanges(listener), []);
  const observedOwner = useSyncExternalStore(subscribeToOwner, cacheOwner, () => null);
  const hydrated = useSyncExternalStore(subscribeToNothing, hydratedSnapshot, serverSnapshot);
  const [initialOwner] = useState(() => typeof document === "undefined" ? null : cacheOwner());
  const owner = hydrated ? observedOwner : initialOwner;
  const ownerChanged = owner !== initialOwner;
  // Signing in or out remounts the explorer: links, rich details, answers, study state and
  // pending work all reset together, and late responses from before are discarded. Token
  // refreshes keep the same owner, so an open page is left alone.
  const safeQuestions = useMemo(() => ownerChanged ? props.questions.map((question) => (
    isPreviewQuestion(question.bankSlug, question.id) ? question : {
      ...question, summary: "", accessibleText: "", solution: null,
      sourceQuestionUrl: null, sourceMarkSchemeUrl: null,
    }
  )) : props.questions, [ownerChanged, props.questions]);
  return <SessionQuestionExplorer {...props} key={`${props.bankSlug ?? props.questions[0]?.bankSlug}:${owner ?? "unknown"}`}
    questions={safeQuestions} access={ownerChanged ? anonymousAccess : props.access}
    studyState={ownerChanged ? EMPTY_STUDY_STATE : props.studyState}
    exportMarker={ownerChanged ? undefined : props.exportMarker} />;
}

function SessionQuestionExplorer({
  questions,
  bankSlug,
  localPreview = false,
  indexUrl,
  access,
  exportMarker,
  initialState = DEFAULT_EXPLORER_STATE,
  initialTeasers = [],
  initialAssets = [],
  studyState = EMPTY_STUDY_STATE,
  bootstrapUrl,
  memberFirstScreenIds,
  hydrateFromLocation = false,
  routePreset,
  fullPaperHrefs,
  notesLinks,
  notesCard,
  notesTone,
}: {
questions: UnifiedQuestion[];
bankSlug?: BankSlug;
localPreview?: boolean;
indexUrl?: string;
access: ExplorerAccess;
  exportMarker?: string;
  initialState?: ExplorerState;
  /** Paid teasers for `initialState`, picked by the server so feed cards render before the full index loads. */
  initialTeasers?: FeedTeaser[];
  /** First-screen free question images from the prerender (bank-explorer.ts), so the LCP image is in the HTML. */
  initialAssets?: readonly FirstScreenFreeAsset[];
  studyState?: ExplorerStudyState;
  bootstrapUrl?: string;
  /** The paid questions a member sees first on this view (server ordering before the free-only filter): signed
   *  inside the bootstrap request on a first visit, so their images don't wait for a second round trip. */
  memberFirstScreenIds?: readonly string[];
  hydrateFromLocation?: boolean;
  /** Filters a topic or paper route implies, e.g. `{ topic: "Algebra and graphs" }`. */
  routePreset?: ExplorerSearchParams;
  /** Paper key -> free full-paper page; cards link back to the whole paper when present. */
  fullPaperHrefs?: Record<string, string>;
  /** AA syllabus item id and subtopic group name -> lesson link. Only passed while the course is visible. */
  notesLinks?: Record<string, { href: string; label: string }>;
  /** The "Revise this topic" card's lessons (bank pages with visible notes only). */
  notesCard?: NotesCard;
  /** Subject colour for the notes card and the answer's revise strip. */
  notesTone?: CourseTone;
}) {
  const [scopeOwner] = useState(() => typeof document === "undefined" ? null : cacheOwner());
  const activeScopeRef = useRef(true);
  useEffect(() => {
    activeScopeRef.current = true;
    return () => { activeScopeRef.current = false; };
  }, []);
  const scopeIsCurrent = useCallback(() => activeScopeRef.current && cacheOwner() === scopeOwner, [scopeOwner]);
  const [search, setSearch] = useState(initialState.search);
  const [catalogQuestions, setCatalogQuestions] = useState(questions);
  const [indexError, setIndexError] = useState("");
  const [indexAttempt, setIndexAttempt] = useState(0);
  const [indexLoaded, setIndexLoaded] = useState(!indexUrl);
  const [searchResult, setSearchResult] = useState<{ query: string; ids: Set<string> } | null>(null);
  // The query the server search last answered successfully. A failed search falls back to local
  // matching, which is not evidence of a content dead end, so it is never recorded here.
  const [searchAnsweredFor, setSearchAnsweredFor] = useState("");
  const [sort, setSort] = useState<QuestionSort>(initialState.sort);
  const [filters, setFilters] = useState<Pick<QuestionFilters, MultiKey>>(initialState.filters);
  const [visible, setVisible] = useState(initialState.visible);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [freeOnly, setFreeOnly] = useState(initialState.freeOnly);
  const [savedOnly, setSavedOnly] = useState(initialState.savedOnly);
  const [unseenOnly, setUnseenOnly] = useState(Boolean(initialState.unseenOnly));
  const [retryOnly, setRetryOnly] = useState(Boolean(initialState.retryOnly));
  // A topic page lists everything tagged with its topic; the bank page keeps to main topics.
  const topicPage = Boolean(routePreset?.topic);
  const [partialTopics, setPartialTopics] = useState(Boolean(initialState.partialTopics));
  const [courseRoute, setCourseRoute] = useState<CourseRouteSelection>(initialState.courseRoute);
  // The route highlight glides only after the student changes route; the route a page opens on (URL, memory) is drawn
  // in place, so it never slides in on load (or sticks mid-slide where animations are throttled).
  const [routeAnimated, setRouteAnimated] = useState(false);
  const [showAllSubtopics, setShowAllSubtopics] = useState(false);
  const [showMoreFilters, setShowMoreFilters] = useState(() => (
    SECONDARY_FILTER_KEYS.some((key) => Boolean(initialState.filters[key]?.length))
  ));
  const [selectedIds, setSelectedIds] = useState(new Set<string>());
  const [selectionIsExplicit, setSelectionIsExplicit] = useState(false);
  // Static bank HTML never sees the query string, so ignore it while hydrating (React #418)
  // and switch to it in the re-render straight after. Client navigations read it at once.
  const hydrated = useSyncExternalStore(subscribeToNothing, hydratedSnapshot, serverSnapshot);
  const [mountSearch] = useState(() => typeof window === "undefined" ? "" : window.location.search);
  const mountParams = useMemo(() => new URLSearchParams(hydrated ? mountSearch : ""), [hydrated, mountSearch]);
  const worksheetId = mountParams.get("worksheet") ?? "";
  const [worksheetRevision, setWorksheetRevision] = useState(0);
  const [chosenWorksheetMode, setWorksheetMode] = useState<"view" | "edit" | null>(null);
  const worksheetMode = chosenWorksheetMode ?? (mountParams.get("mode") === "edit" ? "edit" : "view");
  const [addingQuestions, setAddingQuestions] = useState(false);
  const [worksheetName, setWorksheetName] = useState("");
  const [worksheetStatus, setWorksheetStatus] = useState("");
  const [worksheetSaving, setWorksheetSaving] = useState(false);
  const [pendingWorksheetAction, setPendingWorksheetAction] = useState<{ kind: "view" | "link" | "back" | "pdf"; href?: string } | null>(null);
  const [failedLeaveSave, setFailedLeaveSave] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const allowWorksheetExitRef = useRef(false);
  const worksheetGuardUrlRef = useRef("");
  const worksheetGuardActiveRef = useRef(false);
  const [savedWorksheet, setSavedWorksheet] = useState<{ href: string; title: string; sets?: number } | null>(null);
  /** An edited set grew past the limit: offer to split it instead of failing the save. */
  const [splitPrompt, setSplitPrompt] = useState(false);
  const worksheetSavingRef = useRef(false);
  const [worksheetLoadFailed, setWorksheetLoadFailed] = useState(false);
  const [worksheetLoading, setWorksheetLoading] = useState(false);
  const [worksheetBaseline, setWorksheetBaseline] = useState("");
  const [loadedWorksheetReady, setWorksheetReady] = useState<boolean | null>(null);
  const worksheetReady = loadedWorksheetReady ?? !worksheetId;
  const [pdfOpen, setPdfOpen] = useState(false);
  const [pdfUpgradeOpen, setPdfUpgradeOpen] = useState(false);
  /** Signed-out visitors see study tools; using one asks them to sign in (and remembers a question to save). */
  const [signinPrompt, setSigninPrompt] = useState<null | { reason: "save"; questionId: string } | { reason: "saved-filter" } | { reason: "grade"; questionId: string; grade: Grade }>(null);
  const [pdfContent, setPdfContent] = useState<PdfContent>("both");
  // Questions-and-answers downloads ask where answers go once Download is pressed.
  const [placementPromptOpen, setPlacementPromptOpen] = useState(false);
  const [largeExportPlacement, setLargeExportPlacement] = useState<PdfAnswerPlacement | null>(null);
  const exportingRef = useRef(0); // run number of the export in progress, 0 when idle
  const [pdfStatus, setPdfStatus] = useState("");
  const [pdfStatusKind, setPdfStatusKind] = useState<"progress" | "success" | "error" | "cancelled">("progress");
  const shareButtonRef = useRef<HTMLButtonElement>(null);
  // Public free links live as long as an index read (signed-assets.ts), from this render on.
  const [signedAssets, setSignedAssets] = useState(() => new Map<string, SignedAsset>(initialAssets.map((asset) => [signedAssetKey(asset.questionId, asset.kind), { ...asset, expiresAt: Date.now() + FREE_PUBLIC_ASSET_LIFETIME_MS }])));
  const signingAssetKeysRef = useRef(new Set<string>());
  const [failedAssetKeys, setFailedAssetKeys] = useState(new Set<string>());
  const [assetError, setAssetError] = useState("");
  const [assetEpoch, setAssetEpoch] = useState(() => Date.now());
  // Signed URLs last 10 minutes. A lazy image scrolled into view after that fails, so re-sign
  // it once per expired URL instead of re-signing every visible question on a timer, which
  // would spend the daily signed-asset allowance on images that already loaded.
  const resignedExpiryRef = useRef(new Map<string, number>());
  // Questions whose still-valid link failed and already got their one automatic re-sign.
  const resignedAfterErrorRef = useRef(new Set<string>());
  // Signed links whose load failure was already handled (each page image reports its own).
  const handledFailedAssetsRef = useRef(new WeakSet<SignedAsset>());
  const [savedIds, setSavedIds] = useState(new Set(studyState.savedIds));
  const [studyStateLoaded, setStudyStateLoaded] = useState(false);
  const [attemptedIds, setAttemptedIds] = useState(new Set(studyState.attemptedIds));
  // "Not practised yet" lists what was unseen when the page opened (or the filter was switched on), so a question
  // doesn't vanish from the list the moment its answer is revealed.
  const [seenAtLoad, setSeenAtLoad] = useState(new Set(studyState.attemptedIds));
  // Latest result per question; null until the account's results load (or when they can't be read: grading hides).
  const [results, setResults] = useState<Record<string, QuestionResult> | null>(studyState.results ?? null);
  // "To retry" lists what needed a retry when it was switched on, so a card regraded "Yes" doesn't vanish mid-session.
  const [retryAtLoad, setRetryAtLoad] = useState<ReadonlySet<string>>(() => new Set(Object.entries(studyState.results ?? {}).filter(([, result]) => needsRetry(result)).map(([id]) => id)));
  const [gradingIds, setGradingIds] = useState<ReadonlySet<string>>(new Set());
  // Grades given on this page, so a member-state response that started earlier can't undo them.
  const gradedRef = useRef(new Map<string, QuestionResult>());
  const pendingGradeRef = useRef<{ questionId: string; grade: Grade } | null>(null);
  // The practised list failed to load (or the server couldn't read it): counts and "Not practised yet" wait for a retry.
  const [studyFailed, setStudyFailed] = useState(false);
  const [studyAttempt, setStudyAttempt] = useState(0);
  // Reveals saved on this page, so a member-state response that started earlier can't undo them.
  const revealedRef = useRef(new Set<string>());
  // Pages without a member read (tests, local previews) take the study state they were given.
  const studyKnown = !bootstrapUrl || (studyStateLoaded && !studyFailed);
  const [studyError, setStudyError] = useState("");
  const [shareStatus, setShareStatus] = useState("");
  const [sharedIds, setSharedIds] = useState<string[] | null>(null);
  const [sharedError, setSharedError] = useState("");
  /** Looking up shared ids this bank doesn't list among the retired ones (question-id-aliases). */
  const [sharedLookup, setSharedLookup] = useState<"idle" | "done" | "failed">("idle");
  const [resolvedAccess, setResolvedAccess] = useState(access);
  const [resolvedExportMarker, setResolvedExportMarker] = useState(exportMarker);
  const titleLookupRef = useRef(0);
  const nameTypedRef = useRef(false);
  const [locationHydrated, setLocationHydrated] = useState(!hydrateFromLocation);
  /** A question to scroll to and highlight once it's listed (a `focus` link from Pepper). */
  const [focusId, setFocusId] = useState<string | null>(null);
  const [bootstrapPending, setBootstrapPending] = useState(Boolean(bootstrapUrl));
  const [identityResolved, setIdentityResolved] = useState(!bootstrapUrl);
  // Server HTML assumes no session; the browser reads the real cookie without a hydration mismatch.
  const authCookiePresent = useSyncExternalStore(subscribeToNothing, readAuthCookiePresent, serverHasNoAuthCookie);
  const filterTriggerRef = useRef<HTMLButtonElement>(null);
  const filterDialogRef = useRef<HTMLElement>(null);
  const pdfTriggerRef = useRef<HTMLButtonElement>(null);
  // The control that opened a PDF dialog when it is not the toolbar button (a feed card), so focus returns there.
  const pdfOpenerRef = useRef<HTMLElement | null>(null);
  const pdfFocusTarget = () => (pdfOpenerRef.current?.isConnected ? pdfOpenerRef.current : pdfTriggerRef.current);
  const pdfBuildButtonRef = useRef<HTMLButtonElement>(null);
  const pdfStatusRef = useRef<HTMLElement>(null);
  // Bumped to start or cancel a download; a build whose number is stale stops at its next step.
  const pdfRunRef = useRef(0);
  const pdfDialogRef = useRef<HTMLElement>(null);
  const pdfUpgradeDialogRef = useRef<HTMLElement>(null);
  const signinPromptRef = useRef<HTMLElement>(null);
  const pendingSaveRef = useRef<string | null>(null);
  /** Saves confirmed since the page loaded; an older bootstrap snapshot must not undo them. */
  const savedEditsRef = useRef(new Map<string, boolean>());
  const worksheetUnsavedDialogRef = useRef<HTMLElement>(null);
  const worksheetSplitDialogRef = useRef<HTMLElement>(null);
  /** The split being saved and its operation id, kept while the plan is unchanged so a retry can be replayed safely. */
  const splitPlanRef = useRef<{ plan: string; operationId: string } | null>(null);
  const explorerRootRef = useRef<HTMLElement>(null);

  const bank = bankSlug ?? questions[0]?.bankSlug;
  // Bank cards elsewhere prefetch the banks a student opened last (recent-banks.ts).
  useEffect(() => { if (bank) rememberRecentBank(bank); }, [bank]);
  const routeConfig = routeConfigFor(bank);
  const routeSupported = Boolean(routeConfig);
  const effectiveCourseRoute: CourseRouteSelection = routeSupported ? courseRoute : "all";
  // Paper tabs (A Level) narrow the topic list too and make the paper filter redundant.
  const routeScopesTopics = Boolean(routeConfig?.scopesTopics);
  const hidePaperFilter = Boolean(routeConfig?.hidesPaperFilter) && effectiveCourseRoute !== "all";
  const isCambridge = bank === "igcse" || bank === "igcse-additional";
  // Cambridge papers come in variants (values "Variant 1/2/3"); only IB has real time zones; CBSE prints sets ("55/1/1").
  const board = bank ? qualificationIdOfSlug(bank) : undefined;
  const zoneLabel = board === "cbse" ? "Set" : board && board !== "ib" ? "Variant" : "Time zone";
  const pdfQuote = testimonialForBank(bank, PDF_TESTIMONIAL);
  const calculatorFilter = (CALCULATOR_FILTER_BANKS as readonly string[]).includes(bank);
  const plansHref = plansHrefFor(resolvedAccess.authenticated);
  // Static bank pages render the anonymous view (free filter, free strip) so nothing shifts for
  // most visitors. A browser holding a session cookie keeps the strip but withholds the
  // provisional free filter until its member bootstrap resolves; the filter never applies to an
  // entitled account (including manual/complimentary entitlements).
  const provisional = bootstrapPending && authCookiePresent;
  // A bank without a free tier has nothing to filter to; it always shows the full, locked bank.
  const bankHasFreeTier = bank ? hasFreeTier(bank as BankSlug) : true;
  const effectiveFreeOnly = freeOnly && bankHasFreeTier && !provisional && !resolvedAccess.bankAccess;
  const routeScopedQuestions = useMemo(
    () => catalogQuestions.filter((question) => matchesCourseRoute(question.syllabusRoute, effectiveCourseRoute)),
    [catalogQuestions, effectiveCourseRoute],
  );
  const topicSourceQuestions = routeScopesTopics ? routeScopedQuestions : catalogQuestions;
  const routeChapters = useMemo(() => {
    const chapters = routeConfig?.options.find((option) => option.id === effectiveCourseRoute)?.topics;
    return chapters ? new Set<string>(chapters) : null;
  }, [routeConfig, effectiveCourseRoute]);
  const subtopicGroups = useMemo(
    () => isCleanMathsBank(bank) ? getMathsPickerGroups(topicSourceQuestions, filters.topics ?? [], filters.subtopics ?? []) : getSubtopicGroups(topicSourceQuestions, filters.topics ?? [], filters.subtopics ?? []),
    [topicSourceQuestions, filters.topics, filters.subtopics, bank],
  );
  const cleanMaths = isCleanMathsBank(bank);
  const subtopicsCollapsed = !filters.topics?.length && !showAllSubtopics;
  const earlierGroup = useMemo(() => "earlier" in subtopicGroups && Array.isArray(subtopicGroups.earlier) ? subtopicGroups.earlier : [], [subtopicGroups]);
  // A topic's list can carry subtopics that only its partly-covering questions use (0610 "Plant nutrition" listed
  // "Heart"): with no question mainly on the picked topics they wait behind "Show other subtopics", unless picked.
  // Availability is judged on every course route (a Core student still sees Extended-only "Surds", whose empty list
  // offers the other tier) and only once the full index is in: the bounded first render would hide real subtopics.
  const offTopicSubtopics = useMemo(
    () => filters.topics?.length && indexLoaded
      ? emptySubtopics(catalogQuestions, { topics: filters.topics }, [...subtopicGroups.relevant, ...earlierGroup], !partialTopics)
      : new Set<string>(),
    [catalogQuestions, indexLoaded, filters.topics, subtopicGroups.relevant, earlierGroup, partialTopics],
  );
  const hideOffTopic = useCallback(
    (values: string[]) => showAllSubtopics ? values : values.filter((value) => !offTopicSubtopics.has(value) || (filters.subtopics ?? []).includes(value)),
    [showAllSubtopics, offTopicSubtopics, filters.subtopics],
  );
  const visibleSubtopicValues = useMemo(() => {
    const earlierSet = new Set(earlierGroup);
    const values = cleanMaths
      ? subtopicGroups.relevant.filter(value => !isMathsEarlierToken(value))
      : (filters.topics?.length
        ? showAllSubtopics ? subtopicGroups.all : [...subtopicGroups.relevant, ...subtopicGroups.selectedOutsideContext]
        : subtopicGroups.all).filter((value) => !earlierSet.has(value));
    return subtopicsCollapsed ? values.filter((value) => (filters.subtopics ?? []).includes(value)) : hideOffTopic(values);
  }, [cleanMaths, subtopicGroups, earlierGroup, filters.topics, filters.subtopics, showAllSubtopics, subtopicsCollapsed, hideOffTopic]);
  const earlierSubtopicValues = useMemo(
    () => subtopicsCollapsed ? earlierGroup.filter((value) => (filters.subtopics ?? []).includes(value)) : hideOffTopic(earlierGroup),
    [earlierGroup, subtopicsCollapsed, filters.subtopics, hideOffTopic],
  );
  const hasOtherSubtopics = subtopicGroups.other.length > 0 || [...offTopicSubtopics].some((value) => !(filters.subtopics ?? []).includes(value));
  // Subtopics nothing matches under the other filters (an earlier-syllabus label with only 2021+ years picked) are
  // greyed out and moved down, so a student can't build an empty list without knowing why.
  const emptySubtopicSet = useMemo(
    () => indexLoaded ? emptySubtopics(catalogQuestions, filters, [...new Set([...visibleSubtopicValues, ...earlierSubtopicValues])], !partialTopics) : new Set<string>(),
    [indexLoaded, catalogQuestions, filters, visibleSubtopicValues, earlierSubtopicValues, partialTopics],
  );
  const visibleSubtopics = orderByAvailability(visibleSubtopicValues, emptySubtopicSet, filters.subtopics ?? []);
  const earlierYears = useMemo(() => cleanMaths ? null : subtopicYearSpan(routeScopedQuestions, earlierGroup), [cleanMaths, routeScopedQuestions, earlierGroup]);
  const earlierAllEmpty = earlierSubtopicValues.length > 0
    && earlierSubtopicValues.every((value) => emptySubtopicSet.has(value) && !(filters.subtopics ?? []).includes(value));
  const earlierSubtopics = earlierAllEmpty ? [] : orderByAvailability(earlierSubtopicValues, emptySubtopicSet, filters.subtopics ?? []);
  // Picked subtopics that the other filters rule out: the empty list names them instead of a bare "no match".
  const emptyPickedSubtopics = (filters.subtopics ?? []).filter((value) => emptySubtopicSet.has(value));
  const emptyPickedEarlier = emptyPickedSubtopics.length > 0 && emptyPickedSubtopics.every((value) => earlierGroup.includes(value));
  // Earlier-syllabus names and the current subtopics that cover the same skills (src/lib/earlier-syllabus.ts).
  const earlierConfig = earlierSyllabusFor(bank);
  const currentNamesFor = useCallback((values: readonly string[]) => {
    const known = new Set(subtopicGroups.all);
    return [...new Set(values.flatMap((value) => { const mapping = earlierMappingFor(bank, value); return Array.isArray(mapping) ? mapping : []; }))].filter((name) => known.has(name));
  }, [bank, subtopicGroups.all]);
  const earlierRenamed = earlierConfig && earlierGroup.some((value) => currentNamesFor([value]).length > 0) ? earlierConfig.firstCurrentYear : null;
  const emptyPickedCurrentNames = emptyPickedEarlier ? currentNamesFor(emptyPickedSubtopics) : [];
  // A swap is only offered when the swapped filters still list questions on this route: with 2018 picked, an old name
  // works and its current names have nothing, so the current names are shown as information only.
  const swapWorks = useCallback((earlier: readonly string[], current: readonly string[]) => {
    if (!indexLoaded || !current.length) return false;
    const next = filtersWithCurrentNames(filters, earlier, current, (label) => primaryTopicOf(routeScopedQuestions, label));
    return filterQuestions(routeScopedQuestions, { ...next, search: undefined, sort: undefined, mainTopicOnly: !partialTopics }).length > 0;
  }, [indexLoaded, filters, routeScopedQuestions, partialTopics]);
  const swapNames = emptyPickedCurrentNames.filter((name) => swapWorks(emptyPickedSubtopics, [name]));
  const canSwapPicked = swapNames.length > 0 && swapWorks(emptyPickedSubtopics, swapNames);
  // Filter search looks through every subtopic, however the list is collapsed.
  const searchSubtopics = useMemo(() => cleanMaths ? subtopicGroups.all.filter((value) => !isMathsEarlierToken(value)) : subtopicGroups.all, [cleanMaths, subtopicGroups.all]);
  const searchEarlierSubtopics = useMemo(() => cleanMaths ? subtopicGroups.all.filter(isMathsEarlierToken) : [], [cleanMaths, subtopicGroups.all]);
  const options = useMemo(() => ({
    // A chapter tab (Class 10 Science, Class 12 Economics parts) lists only its own chapters, even where one of its
    // questions also carries a chapter of another part as a secondary topic.
    topics: isCleanMathsBank(bank) ? getMathsPickerTopics(catalogQuestions) : getTopicOptions(topicSourceQuestions).filter((topic) => !routeChapters || routeChapters.has(topic)),
    years: unique(catalogQuestions, (q) => String(q.year)).reverse(),
    papers: unique(routeScopedQuestions, (q) => String(q.paper)),
    sessions: unique(catalogQuestions, (q) => q.session),
    subjects: unique(catalogQuestions, (q) => q.subject),
    zones: routeZones(bank, routeScopedQuestions, effectiveCourseRoute),
    courseEras: unique(catalogQuestions, (q) => q.courseEra),
    options: unique(catalogQuestions, (q) => q.option),
    components: unique(routeScopedQuestions, (q) => q.component),
    granularLabels: unique(catalogQuestions, (q) => q.granularLabels ?? []),
    officialCodeRefs: unique(catalogQuestions, (q) => q.officialCodeRefs ?? []),
    retrievalFacets: unique(catalogQuestions, (q) => q.retrievalFacets ?? []),
  }), [catalogQuestions, routeScopedQuestions, topicSourceQuestions, bank, effectiveCourseRoute, routeChapters]);
  // A progress ring beside each started topic once a signed-in student has practised here: counted like the default topic filter.
  const topicCounts = useMemo(() => {
    // Only from complete reads: a failed index leaves a partial list, a failed practised list an empty one.
    if (!resolvedAccess.authenticated || !studyKnown || !attemptedIds.size || !indexLoaded || indexError) return undefined;
    return Object.fromEntries(topicProgress(routeScopedQuestions, options.topics, attemptedIds).map((row) => [row.topic, row]));
  }, [resolvedAccess.authenticated, studyKnown, attemptedIds, indexLoaded, indexError, routeScopedQuestions, options.topics]);

  const searchSelected = useMemo(() => ({ topics: filters.topics ?? [], subtopics: filters.subtopics ?? [], years: filters.years ?? [] }), [filters.topics, filters.subtopics, filters.years]);

  // Checkbox and search-box clicks paint straight away; the list re-filters and re-renders at
  // transition priority, which React can interrupt, instead of inside the click (INP).
  const listFilters = useDeferredValue(filters);
  const listSearch = useDeferredValue(search);
  // While the deferred list catches up it still shows the previous filters' questions; don't sign
  // links for those (paid signatures spend the member's daily allowance).
  const listPending = listFilters !== filters || listSearch !== search;
  // The list for a route with the current filters, search, free-only and saved-only choices.
  const listFor = useCallback((route: CourseRouteSelection, partial: boolean = partialTopics) => {
    const normalizedSearch = listSearch.trim().toLocaleLowerCase();
    const remoteSearch = Boolean(
      bankSlug && normalizedSearch && indexLoaded && searchResult?.query === normalizedSearch,
    );
    const routeQuestions = catalogQuestions.filter((question) => matchesCourseRoute(question.syllabusRoute, route));
    const matched = remoteSearch
      ? filterQuestions(routeQuestions, { ...listFilters, mainTopicOnly: !partial, search: undefined, sort })
        .filter((question) => searchResult!.ids.has(question.id))
      : filterQuestions(routeQuestions, { ...listFilters, mainTopicOnly: !partial, search: listSearch, sort });
    const accessible = effectiveFreeOnly ? matched.filter((question) => isPreviewQuestion(question.bankSlug, question.id)) : matched;
    const studied = savedOnly ? accessible.filter((question) => savedIds.has(question.id)) : accessible;
    // Until the practised list has loaded, "Not practised yet" lists nothing rather than treating every row as new.
    if ((unseenOnly && !studyKnown) || (retryOnly && !results)) return { matched, shown: [] };
    const unseen = unseenOnly ? studied.filter((question) => !seenAtLoad.has(question.id)) : studied;
    return { matched, shown: retryOnly ? unseen.filter((question) => retryAtLoad.has(question.id)) : unseen };
  }, [bankSlug, catalogQuestions, listFilters, indexLoaded, partialTopics, listSearch, searchResult, sort, effectiveFreeOnly, savedOnly, savedIds, unseenOnly, seenAtLoad, studyKnown, retryOnly, results, retryAtLoad]);
  const { matched: matching, shown: filtered } = useMemo(() => listFor(effectiveCourseRoute), [listFor, effectiveCourseRoute]);
  const savedWorksheetView = Boolean(worksheetId) && !addingQuestions;
  // A chapter no question is mainly about (Accountancy's "Use of Spreadsheet in Business Applications" is only ever a
  // secondary topic) lists nothing by main topic: offer the questions that partly cover it instead of a bare empty list.
  const partialTopicFallback = useMemo(() => {
    if (filtered.length || partialTopics || !filters.topics?.length) return 0;
    return listFor(effectiveCourseRoute, true).shown.length;
  }, [filtered.length, partialTopics, filters.topics, listFor, effectiveCourseRoute]);
  // Core/Extended has no "All". When the student's tier lists nothing but the other tier would with the same filters
  // (Maths 0580's free years are Extended papers; a link into the other tier's topics), offer that tier, keeping the filters.
  const otherTierFallback = useMemo(() => {
    if (filtered.length || !routeConfig || routeConfig.showAll) return null;
    const current = routeConfig.options.find((option) => option.id === effectiveCourseRoute);
    const other = routeConfig.options.find((option) => option.id !== effectiveCourseRoute && listFor(option.id).shown.length > 0);
    if (!current || !other) return null;
    const narrowed = Object.values(listFilters).some((picked) => Array.isArray(picked) && picked.length) || Boolean(listSearch.trim()) || savedOnly || unseenOnly || retryOnly;
    return { id: other.id, from: current.label, to: other.label, count: listFor(other.id).shown.length, narrowed };
  }, [filtered.length, routeConfig, effectiveCourseRoute, listFor, listFilters, listSearch, savedOnly, unseenOnly, retryOnly]);
  const sharedSetView = !worksheetId && (sharedIds !== null || Boolean(sharedError));
  const sharedSetQuestions = useMemo(() => {
    if (!sharedIds || (indexUrl && !indexLoaded) || indexError || bootstrapPending) return [];
    const byId = new Map(catalogQuestions.map((question) => [question.id, question]));
    // The set's own order for everyone; locked questions are marked in place by the card, never moved.
    return sharedIds.flatMap((id) => { const question = byId.get(id); return question ? [question] : []; });
  }, [sharedIds, indexUrl, indexLoaded, indexError, bootstrapPending, catalogQuestions]);
  const missingSharedCount = sharedIds && (!indexUrl || indexLoaded) && !indexError && !bootstrapPending ? sharedIds.length - sharedSetQuestions.length : 0;
  // The retired-id map is large and few links need it, so it loads only when a shared id is unknown here.
  const sharedLookupPending = missingSharedCount > 0 && sharedLookup === "idle";
  useEffect(() => {
    if (!sharedLookupPending || !sharedIds) return;
    let cancelled = false;
    import("@/lib/question-id-aliases").then(({ currentQuestionIds }) => {
      if (cancelled) return;
      setSharedIds(currentQuestionIds(bank ?? "", sharedIds));
      setSharedLookup("done");
    }).catch(() => { if (!cancelled) setSharedLookup("failed"); });
    return () => { cancelled = true; };
  }, [sharedLookupPending, sharedIds, bank]);
  const savedSetQuestions = useMemo(() => {
    if (!worksheetReady || worksheetLoadFailed || bootstrapPending || !resolvedAccess.bankAccess) return [];
    const byId = new Map(catalogQuestions.map((question) => [question.id, question]));
    return [...selectedIds].flatMap((id) => { const question = byId.get(id); return question ? [question] : []; });
  }, [worksheetReady, worksheetLoadFailed, bootstrapPending, resolvedAccess.bankAccess, catalogQuestions, selectedIds]);
  const resultQuestions = useMemo(() => sharedSetView
    ? sharedError || missingSharedCount ? [] : sharedSetQuestions
    : savedWorksheetView ? savedSetQuestions : filtered,
  [sharedSetView, sharedError, missingSharedCount, sharedSetQuestions, savedWorksheetView, savedSetQuestions, filtered]);
  const resultYears = useMemo(() => [...new Set(resultQuestions.map((question) => question.year))], [resultQuestions]);
  const anonymous = !resolvedAccess.authenticated && !resolvedAccess.bankAccess;
  const matchingFreeCount = useMemo(() => resultQuestions.filter((question) => isPreviewQuestion(question.bankSlug, question.id)).length, [resultQuestions]);
  // Dead ends: the student's own filter or search left nothing to practise. Only once the deferred
  // list has caught up and the full bank index and any server search have answered, outside saved/worksheet/shared lists, once per settled
  // state (800 ms). Carries the search text when a search is part of it.
  const [listInteracted, setListInteracted] = useState(false);
  const emptyReportedRef = useRef("");
  const normalizedListSearch = search.trim().toLocaleLowerCase();
  const activeFilterCount = Object.values(filters).reduce((count, values) => count + (Array.isArray(values) ? values.length : 0), 0);
  const listSettled = !listPending && (!indexUrl || indexLoaded) && !indexError && (!normalizedListSearch || !bankSlug || searchAnsweredFor === normalizedListSearch);
  const deadEnd = listInteracted && Boolean(bank) && listSettled && !savedOnly && !savedWorksheetView && !sharedSetView
    && (activeFilterCount > 0 || Boolean(normalizedListSearch)) && filtered.length === 0;
  useEffect(() => {
    if (!deadEnd || !bank) return;
    const key = JSON.stringify([filters, normalizedListSearch, effectiveFreeOnly]);
    if (emptyReportedRef.current === key) return;
    const timer = setTimeout(() => {
      emptyReportedRef.current = key;
      trackProductEvent("question_list_empty", { bank, filters: activeFilterCount, search: Boolean(normalizedListSearch), freeOnly: effectiveFreeOnly, ...(normalizedListSearch ? { query: searchQuery(normalizedListSearch) } : {}) });
    }, 800);
    return () => clearTimeout(timer);
  }, [deadEnd, bank, filters, normalizedListSearch, effectiveFreeOnly, activeFilterCount]);
  // Every finished search the student typed, with how many questions it found, so empty searches show as a rate.
  useSettledSearch("bank", listInteracted ? search : "", bank && listSettled && !savedOnly && !savedWorksheetView && !sharedSetView ? filtered.length : null, { bank: bank ?? "unknown", filters: activeFilterCount });
  const accessResolved = locationHydrated && !bootstrapPending;
  // Coming back to a long list lands on the question the student left, not on a shorter page's footer.
  const questionListRef = useRef<HTMLDivElement>(null);
  // Settled = the whole bank index is in (the prerender holds only the first page) and filters have caught up.
  useListScrollAnchor(questionListRef, accessResolved && listSettled);
  const freeGate = getFreeQuestionGate({ resolved: accessResolved, authenticated: resolvedAccess.authenticated, bankAccess: resolvedAccess.bankAccess, freeOnly, freeQuestionCount: matchingFreeCount });
  // "Revise this topic": lessons for the picked subtopic or topic (filters only, not saved or shared sets).
  // The 0580 fallback ranks the questions on screen (shownQuestions), so it is computed after them.
  const shownQuestions = useMemo(() => {
    if (!locationHydrated) {
      // Static HTML: the anonymous default (free filter, default sort) the server already computed.
      // A client navigation to a worksheet or shared set already knows the default list isn't it.
      const showsOtherSet = Boolean(worksheetId) || mountParams.has("set");
      return hydrateFromLocation && !localPreview && !showsOtherSet ? questions.slice(0, Math.min(visible, ANONYMOUS_FREE_QUESTION_LIMIT)) : [];
    }
    if (sharedSetView && (sharedError || Boolean(missingSharedCount))) return [];
    if (!anonymous) return savedWorksheetView || sharedSetView ? resultQuestions : resultQuestions.slice(0, visible);
    if (savedWorksheetView) return [];
    const freeLimit = freeGate.visibleCount;
    let freeShown = 0;
    const safeSample = resultQuestions.filter((question) => {
      if (!isPreviewQuestion(question.bankSlug, question.id)) return accessResolved;
      if (freeShown >= freeLimit) return false;
      freeShown += 1;
      return true;
    });
    return safeSample.slice(0, visible);
  }, [accessResolved, anonymous, freeGate.visibleCount, hydrateFromLocation, localPreview, locationHydrated, missingSharedCount, mountParams, questions, visible, resultQuestions, savedWorksheetView, sharedError, sharedSetView, worksheetId]);
  const topicNotes = useMemo(() => notesCardView(notesCard, filters, shownQuestions.map((question) => ({ href: notesLinkFor(notesLinks, question)?.href, subtopics: question.subtopics })), effectiveCourseRoute), [notesCard, filters, shownQuestions, notesLinks, effectiveCourseRoute]);
  const topicFrequency = useTopicFrequency(bank, indexLoaded && !indexError ? catalogQuestions : null, filters, effectiveCourseRoute);
  // A worksheet or shared set still loading: its results keep a screen of room, so the page below
  // doesn't rise into view and drop back when the questions arrive.
  const setViewPending = (sharedSetView && !sharedError && ((Boolean(indexUrl) && !indexLoaded) || bootstrapPending || sharedLookupPending))
    || (savedWorksheetView && !worksheetLoadFailed && (!worksheetReady || bootstrapPending));
  const returnPath = hydrated ? `${window.location.pathname}${window.location.search}` : "/";
  // Signing up from a bank prompt brings the student back to the question they'd reached (`focus`, plus the page of
  // the list it sits on), not the top of the list.
  // `freeList`: return into the free-only view of the same filters (the 20-question gate), so a mixed free and paid
  // list doesn't have to open hundreds of paid rows to reach the next free question.
  const returnPathAt = (questionId: string | undefined, base?: URLSearchParams, options: { freeList?: boolean } = {}) => {
    if (!hydrated) return "/";
    const params = new URLSearchParams(base ?? window.location.search);
    params.delete("focus");
    params.delete("page");
    if (options.freeList) params.set("free", "1");
    const list = options.freeList ? resultQuestions.filter((question) => isPreviewQuestion(question.bankSlug, question.id)) : resultQuestions;
    const index = questionId ? list.findIndex((question) => question.id === questionId) : -1;
    const page = Math.ceil((index + 1) / EXPLORER_PAGE_SIZE);
    // A question the list can't reach by link (not in it, or past the last linkable page) gets no focus.
    if (questionId && index >= 0 && page <= MAX_SHARED_PAGES) {
      params.set("focus", questionId);
      if (page > 1) params.set("page", String(page));
    }
    const query = params.toString();
    return `${window.location.pathname}${query ? `?${query}` : ""}`;
  };
  const authHrefsAt = (questionId: string | undefined, options: { freeList?: boolean } = {}) => {
    const next = encodeURIComponent(returnPathAt(questionId, undefined, options));
    return { signupHref: `/login?mode=sign-up&next=${next}`, signinHref: `/login?next=${next}` };
  };
  const promptReturnPath = (() => {
    if (!signinPrompt || !hydrated) return returnPath;
    const params = new URLSearchParams(window.location.search);
    if (signinPrompt.reason === "save") params.set("save", signinPrompt.questionId);
    else if (signinPrompt.reason === "grade") params.set("grade", `${signinPrompt.grade}:${signinPrompt.questionId}`);
    else params.set("saved", "1");
    return returnPathAt(signinPrompt.reason === "saved-filter" ? undefined : signinPrompt.questionId, params);
  })();
  const openSigninPrompt = (prompt: NonNullable<typeof signinPrompt>) => {
    // One modal at a time: Filters closes first, so it releases its scroll lock and Escape before the prompt takes them.
    setFiltersOpen(false);
    setSigninPrompt(prompt);
    trackProductEvent("study_signin_prompt", { bank: bank ?? "unknown", reason: prompt.reason });
  };
  // Upgrade nudges: only for people without this bank, on the normal bank view.
  // Years with free questions, tagged for students without this bank (guests and free accounts) so they can pick a
  // year that has questions (question_list_empty, 2026-12-10: a paid year was the commonest free-only dead end).
  const showFreeYearTags = Boolean(bank) && bankHasFreeTier && !provisional && !bootstrapPending && !resolvedAccess.bankAccess && !worksheetId && !sharedSetView;
  const freeYearTags = useMemo(() => showFreeYearTags
    ? new Set(catalogQuestions.filter((question) => isPreviewQuestion(question.bankSlug, question.id)).map((question) => String(question.year)))
    : undefined, [showFreeYearTags, catalogQuestions]);
  const nudgesActive = Boolean(bank) && !provisional && !resolvedAccess.bankAccess && hasFreeTier(bank as BankSlug) && !worksheetId && !sharedSetView;
  const nudgeBank = bank ?? "unknown";
  // Free-account prompts: guests only (no account). Signed-in free readers get the plan cards instead.
  const guestPrompts = nudgesActive && accessResolved && !resolvedAccess.authenticated;
  // After the 20-question gate a new account carries on at the next free question.
  const gateResumeId = freeGate.active ? resultQuestions.filter((question) => isPreviewQuestion(question.bankSlug, question.id))[freeGate.visibleCount]?.id ?? shownQuestions.at(-1)?.id : undefined;
  const yearFacts = useMemo(() => bank ? bankYearFacts(bank) : null, [bank]);
  const upgradeLink = (placement: UpgradePlacement) => bank ? upgradeHref(bank, placement) : upgradeHref("", placement);
  const bankShortName = BANK_CATALOG.find((entry) => entry.slug === bank)?.shortName ?? "bank";
  const paidCount = useMemo(() => catalogQuestions.filter((question) => !isPreviewQuestion(question.bankSlug, question.id)).length, [catalogQuestions]);
  // The catalogue starts as the server's first-page sample; only a fully loaded index is the whole bank.
  const bankFreeCount = indexLoaded && !indexError ? catalogQuestions.length - paidCount : undefined;
  // Before the full index loads only the server sample is known, so the only true teasers are the
  // ones the server picked for the page's own filters. Showing those from the first paint keeps the
  // feed cards from being inserted mid-list, under the reader, when the index arrives.
  const showsInitialResults = resultStateKey({ search, sort, filters, partialTopics, courseRoute: effectiveCourseRoute }) === resultStateKey(initialState);
  const serverTeasers = !indexLoaded && showsInitialResults && initialTeasers.length ? initialTeasers : null;
  const teaserPool = useMemo<FeedTeaser[]>(() => !nudgesActive || !effectiveFreeOnly ? [] : indexLoaded ? feedTeaserPool(matching) : serverTeasers ?? [],
    [nudgesActive, effectiveFreeOnly, indexLoaded, matching, serverTeasers]);
  const feedNudges = nudgesActive && effectiveFreeOnly && (indexLoaded || Boolean(serverTeasers));
  const [sentUpgradeViews] = useState(() => new Set<string>()); // stable for the page; views are recorded, not rendered
  const resultsHeadingRef = useRef<HTMLDivElement>(null);
  // A filter change swaps in a new, usually shorter list. Left alone, the window keeps its old
  // offset, so a reader deep in the list lands mid-list or at the page bottom. Bring the results
  // heading back into view, but only when it has scrolled above the viewport.
  const scrollToResultsRef = useRef(false);
  const restartResults = () => { scrollToResultsRef.current = true; setVisible(EXPLORER_PAGE_SIZE); };
  useLayoutEffect(() => {
    if (!scrollToResultsRef.current) return;
    scrollToResultsRef.current = false;
    const heading = resultsHeadingRef.current;
    if (!heading) return;
    const offset = parseFloat(getComputedStyle(heading).scrollMarginTop) || 0;
    if (heading.getBoundingClientRect().top >= offset) return;
    heading.scrollIntoView({ block: "start", behavior: "instant" });
  });
  // In-feed cards for free readers (owner, 2026-11-30): a rotation of upgrade and value cards, each kind once per pass.
  const saleLive = useAnnualSaleLive(); // re-checks each minute, so an open tab drops the card when the sale ends
  const feedFacts = useMemo(() => {
    if (!feedNudges || !indexLoaded) return null;
    const paid = matching.filter((question) => !isPreviewQuestion(question.bankSlug, question.id));
    const free = matching.length - paid.length;
    // The label comes from the same (deferred) filters as `matching`, so a new topic never shows the old counts.
    const subtopics = listFilters.subtopics ?? [];
    const topics = listFilters.topics ?? [];
    const label = subtopics.length === 1 ? subtopics[0] : !subtopics.length && topics.length === 1 ? topics[0] : null;
    const latest = paid.reduce((year, question) => Math.max(year, question.year), 0);
    const newest = latest >= new Date().getFullYear() ? paid.filter((question) => question.year === latest) : [];
    const sessions = [...new Set(newest.map((question) => question.session))];
    return {
      free, paid: paid.length, label, headline: label ? depthHeadline(free, paid.length) : null,
      yearsLabel: yearRangeLabel(paid.map((question) => question.year)),
      explained: paid.length > 0 && paid.every((question) => question.hasExplanation),
      newest: newest.length ? { year: latest, count: newest.length, title: sessions.length === 1 ? `The ${sessions[0]} ${latest} papers are in` : `The ${latest} papers are in` } : null,
    };
  }, [feedNudges, indexLoaded, matching, listFilters]);
  const feedOrder = useMemo<FeedCardKind[]>(() => {
    if (!feedNudges) return [];
    // The page's own first-paint teaser leads, keyed on the page's filters rather than the index, so the card under
    // question 3 never changes when the index arrives. It counts toward the two-upgrade cadence.
    const pinned = showsInitialResults && initialTeasers.length ? "teaser" : undefined;
    const order = feedCardOrder({
      sale: saleLive, depth: Boolean(feedFacts?.headline), new_papers: Boolean(feedFacts?.newest), teaser: teaserPool.length > 0,
      pdf: true, timeline: Boolean(yearFacts), notes: Boolean(notesCard) && !topicNotes, pepper: Boolean(bank) && helperEnabledForBank(bank!),
    }, pinned);
    return guestPrompts ? withSignupCards(order) : order;
  }, [feedNudges, saleLive, feedFacts, teaserPool.length, yearFacts, notesCard, topicNotes, bank, initialTeasers.length, showsInitialResults, guestPrompts]);
  const renderFeedSlot = (position: number, isLast: boolean) => {
    if (!feedNudges) return null;
    const slot = position === 3 ? 0 : position > 3 && (position - 3) % 5 === 0 ? (position - 3) / 5 : -1;
    if (slot < 0 || (isLast && position !== 3)) return null;
    const pick = feedCardAt(feedOrder, slot);
    if (!pick) return null;
    const common = { bank: nudgeBank, slot, sentViews: sentUpgradeViews };
    switch (pick.kind) {
      case "teaser": {
        // A later pass shows the next paid question; none left means the slot stays empty.
        const teaser = teaserPool[pick.round];
        return teaser ? <FeedTeaserCard {...common} question={teaser} topicLabel={formatQuestionTopic(nudgeBank, teaser.primaryTopic)} href={upgradeLink("feed_teaser")} /> : null;
      }
      case "timeline": return yearFacts ? <FeedTimelineCard {...common} shortName={bankShortName} facts={yearFacts} href={upgradeLink("feed_timeline")} /> : null;
      case "depth": return feedFacts?.headline && feedFacts.label ? <FeedDepthCard {...common} label={formatPublicLabel(feedFacts.label)} headline={feedFacts.headline} free={feedFacts.free} paid={feedFacts.paid} yearsLabel={feedFacts.yearsLabel} explained={feedFacts.explained} shortName={bankShortName} href={upgradeLink("feed_depth")} /> : null;
      case "new_papers": return feedFacts?.newest ? <FeedNewPapersCard {...common} title={feedFacts.newest.title} year={feedFacts.newest.year} count={feedFacts.newest.count} label={feedFacts.label ? formatPublicLabel(feedFacts.label) : undefined} href={upgradeLink("feed_new_papers")} /> : null;
      case "pdf": return <FeedPdfCard {...common} onBuild={openPdfFrom} />;
      case "notes": return notesCard ? <FeedNotesCard {...common} courseName={notesCard.courseName} lessons={notesCard.lessons.length} href={notesCard.courseHref} tone={notesTone} /> : null;
      case "pepper": return <FeedPepperCard {...common} tone={notesTone} />;
      case "sale": return <FeedSaleCard {...common} shortName={bankShortName} href={`${upgradeLink("feed_sale")}&interval=annual`} />;
      // Carries on from the question under the card.
      case "signup": return guestPrompts ? <FeedSignupCard {...common} bankName={bankShortName} bankFreeCount={bankFreeCount} {...authHrefsAt(shownQuestions[position]?.id ?? shownQuestions[position - 1]?.id)} /> : null;
    }
  };
  const [milestoneQuestionId, setMilestoneQuestionId] = useState("");
  // A guest's answer checks this visit (per bank). From the third, a small free-account bar returns them to the
  // latest question they checked. Closing it keeps it closed for the visit, on every bank. If a filter change takes
  // that question off the list, the bar hides until the next answer check, so its link never points at a missing question.
  const [signupBarQuestionId, setSignupBarQuestionId] = useState("");
  const recordGuestReveal = (questionId: string) => {
    if (!guestPrompts) return;
    try {
      if (window.sessionStorage.getItem(SIGNUP_BAR_DISMISSED_KEY)) return;
      const key = `ppp:guest-reveals:${nudgeBank}`;
      const revealed = new Set<string>(JSON.parse(window.sessionStorage.getItem(key) ?? "[]"));
      revealed.add(questionId);
      window.sessionStorage.setItem(key, JSON.stringify([...revealed]));
      if (revealed.size >= GUEST_REVEALS_BEFORE_SIGNUP_BAR) setSignupBarQuestionId(questionId);
    } catch { /* storage unavailable: no bar */ }
  };
  const dismissSignupBar = () => {
    setSignupBarQuestionId("");
    try { window.sessionStorage.setItem(SIGNUP_BAR_DISMISSED_KEY, "1"); } catch { /* closes for this page only */ }
  };
  const recordReveal = (questionId: string) => {
    if (!scopeIsCurrent()) return;
    recordGuestReveal(questionId);
    if (!nudgesActive) return;
    try {
      const revealedKey = `ppp:revealed:${nudgeBank}`;
      const shownKey = `ppp:milestone-shown:${nudgeBank}`;
      if (window.localStorage.getItem(shownKey)) return;
      const revealed = new Set<string>(JSON.parse(window.localStorage.getItem(revealedKey) ?? "[]"));
      if (revealed.has(questionId)) return;
      revealed.add(questionId);
      window.localStorage.setItem(revealedKey, JSON.stringify([...revealed]));
      if (revealed.size >= 10) {
        window.localStorage.removeItem(revealedKey);
        window.localStorage.setItem(shownKey, "1");
        setMilestoneQuestionId(questionId);
      }
    } catch { /* storage unavailable: no milestone */ }
  };
  const topNoteViewRef = useUpgradeView(nudgeBank, "top_note");
  // A free-only dead end where paid questions match: the clearest moment to offer the plan (question_list_empty, 2026-12-01).
  const emptyResultsViewRef = useUpgradeView(nudgeBank, "empty_results", sentUpgradeViews, JSON.stringify(filters));
  const lockedViewSentRef = useRef(false);
  const showsLockedCard = nudgesActive && shownQuestions.some((question) => !isPreviewQuestion(question.bankSlug, question.id));
  useEffect(() => {
    if (!showsLockedCard || lockedViewSentRef.current) return;
    lockedViewSentRef.current = true;
    trackUpgrade("view", nudgeBank, "locked_card");
  }, [showsLockedCard, nudgeBank]);
  const activeCount = Object.values(filters).reduce((count, values) => count + (values?.length ?? 0), (effectiveFreeOnly ? 1 : 0) + (savedOnly ? 1 : 0) + (unseenOnly ? 1 : 0) + (retryOnly ? 1 : 0));
  // Free-year questions sign through the cookie-less, CDN-cached route as soon as the URL state
  // is known; only locked questions wait for the member bootstrap.
  const freeAssetRequests = useMemo(() => !locationHydrated || localPreview || listPending ? [] : shownQuestions
    .filter((question) => isPreviewQuestion(question.bankSlug, question.id))
    .filter((question) => !failedAssetKeys.has(signedAssetKey(question.id, "question")))
    .filter((question) => !isSignedAssetFresh(signedAssets.get(signedAssetKey(question.id, "question")), assetEpoch))
    .map((question) => ({ questionId: question.id, kind: "question" as const })),
  [locationHydrated, localPreview, listPending, assetEpoch, failedAssetKeys, shownQuestions, signedAssets]);
  const questionAssetRequests = useMemo(() => bootstrapPending || !locationHydrated || listPending ? [] : shownQuestions
    .filter((question) => localPreview
      ? resolvedAccess.bankAccess || isPreviewQuestion(question.bankSlug, question.id)
      : resolvedAccess.bankAccess && !isPreviewQuestion(question.bankSlug, question.id))
    .filter((question) => !failedAssetKeys.has(signedAssetKey(question.id, "question")))
    .filter((question) => !isSignedAssetFresh(signedAssets.get(signedAssetKey(question.id, "question")), assetEpoch))
    .map((question) => ({ questionId: question.id, kind: "question" as const })),
  [bootstrapPending, locationHydrated, listPending, localPreview, resolvedAccess.bankAccess, assetEpoch, failedAssetKeys, shownQuestions, signedAssets]);

  /** Applies a bank URL's filters (on load, and when Pepper opens another view of this bank), then scrolls to `focus`. */
  const applyLocationParams = useEffectEvent((locationParams: URLSearchParams) => {
    const raw: ExplorerSearchParams = {};
    for (const [key, value] of locationParams) {
      const current = raw[key];
      raw[key] = current === undefined ? value : Array.isArray(current) ? [...current, value] : [current, value];
    }
    const next = parseExplorerState(routePreset && !locationParams.has("set") && !locationParams.has("worksheet") ? withRoutePreset(raw, routePreset) : raw, { defaultFreeOnly: !access.bankAccess && (bank ? hasFreeTier(bank as BankSlug) : true), defaultPartialTopics: Boolean(routePreset?.topic), bank, rememberedRoute: readRememberedRoute(bank) });
    if (locationParams.has("set") && !locationParams.has("worksheet")) {
      try { setSharedIds(parseSharedSet(locationParams.get("set") ?? "")); setSharedLookup("idle"); setSharedError(""); }
      catch { setSharedIds(null); setSharedError("This shared question link is invalid."); }
    }
    setSearch(next.search);
    setSort(next.sort);
    setFilters(next.filters);
    setVisible(next.visible);
    setFreeOnly(next.freeOnly);
    setSavedOnly(next.savedOnly);
    setUnseenOnly(Boolean(next.unseenOnly));
    // "To retry" from a link: fix the list now, like switching the box on.
    if (next.retryOnly && results) setRetryAtLoad(new Set(Object.keys(results).filter((id) => needsRetry(results[id]))));
    setRetryOnly(Boolean(next.retryOnly));
    setPartialTopics(Boolean(next.partialTopics));
    setCourseRoute(supportsCourseRoute(bank) ? next.courseRoute : defaultRouteSelection(bank));
    setShowMoreFilters(SECONDARY_FILTER_KEYS.some((key) => Boolean(next.filters[key]?.length)));
    const focus = locationParams.get("focus");
    setFocusId(focus && /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,159}$/.test(focus) ? focus : null);
    setLocationHydrated(true);
  });

  useEffect(() => {
    if (!hydrateFromLocation) return;
    let cancelled = false;
    const locationParams = new URLSearchParams(window.location.search);
    queueMicrotask(() => {
      if (!cancelled) applyLocationParams(locationParams);
    });
    return () => { cancelled = true; };
  }, [access.bankAccess, bank, hydrateFromLocation, routePreset]);

  // Pepper opening this same bank with other filters: applied here, since a link to the page we're on doesn't remount it.
  useEffect(() => {
    if (!hydrateFromLocation || !bank) return;
    const onOpen = (event: Event) => {
      const detail = (event as CustomEvent<BankOpenDetail>).detail;
      if (!detail || detail.bank !== bank || detail.handled) return;
      detail.handled = true;
      applyLocationParams(new URLSearchParams(detail.search));
    };
    window.addEventListener(BANK_OPEN_EVENT, onOpen);
    return () => window.removeEventListener(BANK_OPEN_EVENT, onOpen);
  }, [bank, hydrateFromLocation]);

  // Pepper opened a question by name: bring its card into view once it's listed, with a brief highlight.
  useEffect(() => {
    if (!focusId || !shownQuestions.some((question) => question.id === focusId)) return;
    const frame = requestAnimationFrame(() => {
      setFocusId(null);
      const card = document.querySelector<HTMLElement>(`[data-question-id="${CSS.escape(focusId)}"]`);
      if (!card) return;
      card.classList.add("is-pepper-focus");
      card.scrollIntoView({ block: "start", behavior: "smooth" });
      window.setTimeout(() => card.classList.remove("is-pepper-focus"), 2600);
    });
    return () => cancelAnimationFrame(frame);
  }, [focusId, shownQuestions]);

  const applySignedAssets = (assets: Map<string, SignedAsset>, owner: string | null) => {
    if (!scopeIsCurrent() || !assets.size) return;
    if (bank && owner) rememberAssets(owner, bank, assets);
    setSignedAssets((current) => new Map([...current, ...assets]));
    const detailsById = new Map([...assets.values()].flatMap((asset) => asset.details ? [[asset.questionId, asset.details] as const] : []));
    if (detailsById.size) {
      setCatalogQuestions((current) => current.map((question) => {
        const details = detailsById.get(question.id);
        return details ? mergeQuestionRichDetails(question, details) : question;
      }));
    }
  };

  useEffect(() => {
    if (!bootstrapUrl) return;
    let cancelled = false;
    if (!documentHasSupabaseAuthCookie(document.cookie)) {
      // No session cookie: the server would answer "anonymous" without touching Supabase.
      queueMicrotask(() => {
        if (cancelled || !scopeIsCurrent()) return;
        setResolvedAccess({ authenticated: false, bankAccess: false, canExportPdf: false });
        setIdentityResolved(true);
        setResolvedExportMarker(undefined);
        setBootstrapPending(false);
      });
      return () => { cancelled = true; };
    }
    // A member's access for this bank, remembered by this tab: show and sign straight away,
    // then confirm in the background. The server still checks every paid request.
    const owner = privateCacheOwner();
    const cached = bank && owner ? readCachedAccess(bank, owner) : null;
    if (cached) {
      queueMicrotask(() => {
        if (cancelled || !scopeIsCurrent()) return;
        setResolvedAccess(cached.access);
        setResolvedExportMarker(cached.exportMarker);
        if (cached.access.bankAccess) setFreeOnly(false);
        setBootstrapPending(false);
      });
    }
    // First visit in this tab (nothing cached) on the bank's default view: the bootstrap also signs the first screen
    // of paid questions, so a member's images don't wait for a second request after it (and the page makes one call
    // fewer). With URL filters the first screen isn't known yet, so those pages sign as usual.
    const sign = !cached && !localPreview && !window.location.search ? (memberFirstScreenIds ?? []).slice(0, FIRST_SCREEN_SIGN_LIMIT) : [];
    const signRequests = sign.map((questionId) => ({ questionId, kind: "question" as const }));
    fetch(bootstrapUrl, { cache: "no-store", credentials: "same-origin", ...(sign.length ? { headers: { [FIRST_SCREEN_HEADER]: sign.join(",") } } : {}) })
      .then(async (response) => {
        if (!response.ok) throw new Error("Member state unavailable");
        return response.json() as Promise<{ access: ExplorerAccess; exportMarker?: string; studyState: ExplorerStudyState; studyStateUnavailable?: boolean; firstAssets?: Record<string, unknown> }>;
      })
      .then((payload) => {
        if (cancelled || !scopeIsCurrent()) return;
        if (!payload?.access || !payload?.studyState || !Array.isArray(payload.studyState.savedIds) || !Array.isArray(payload.studyState.attemptedIds)) {
          throw new Error("Invalid member state");
        }
        setIdentityResolved(true);
        setResolvedAccess(payload.access);
        setResolvedExportMarker(payload.exportMarker);
        if (bank && owner) writeCachedAccess(bank, owner, { access: payload.access, ...(payload.exportMarker ? { exportMarker: payload.exportMarker } : {}) });
        const snapshot = new Set(payload.studyState.savedIds);
        for (const [questionId, saved] of savedEditsRef.current) if (saved) snapshot.add(questionId); else snapshot.delete(questionId);
        setSavedIds(snapshot);
        setStudyStateLoaded(true);
        const practised = new Set(payload.studyState.attemptedIds);
        setSeenAtLoad(new Set([...practised].filter((id) => !revealedRef.current.has(id))));
        for (const questionId of revealedRef.current) practised.add(questionId);
        setAttemptedIds(practised);
        setStudyFailed(Boolean(payload.studyStateUnavailable));
        const loadedResults = payload.studyState.results && typeof payload.studyState.results === "object" && !Array.isArray(payload.studyState.results) ? { ...payload.studyState.results } : null;
        if (loadedResults) {
          setRetryAtLoad(new Set(Object.keys(loadedResults).filter((id) => needsRetry(loadedResults[id]))));
          for (const [questionId, result] of gradedRef.current) loadedResults[questionId] = result;
        }
        setResults(loadedResults);
        if (payload.studyStateUnavailable) {
          setStudyError("Saved and attempted question state could not load. Your bank access is unaffected.");
        }
        if (payload.access.bankAccess) setFreeOnly(false);
        if (signRequests.length && payload.firstAssets) {
          try { applySignedAssets(parseSignedAssets(payload.firstAssets, signRequests), owner); }
          catch { /* malformed: the page signs these as usual */ }
        }
      })
      .catch(() => {
        if (cancelled || !scopeIsCurrent()) return;
        setStudyFailed(true);
        setIdentityResolved(true);
        setResolvedAccess({ authenticated: false, bankAccess: false, canExportPdf: false });
        setResolvedExportMarker(undefined);
        setFreeOnly(bank ? hasFreeTier(bank as BankSlug) : true);
      })
      .finally(() => {
        if (!cancelled && scopeIsCurrent()) setBootstrapPending(false);
      });
    return () => { cancelled = true; };
  // studyAttempt re-runs the member read when the student retries a failed practised list. applySignedAssets only
  // calls setters and scope checks, and localPreview is fixed for the page: neither should re-run the member read.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bank, bootstrapUrl, scopeIsCurrent, studyAttempt]);

  useEffect(() => {
    if (!bank || !indexUrl) return;
    let cancelled = false;
    let fallbackTimer: number | undefined;
    const loadIndex = () => {
      if (cancelled) return;
      fetch(indexUrl, { cache: "force-cache" })
        .then(async (response) => {
          if (!response.ok) throw new Error("Question index unavailable");
          const payload = await response.json() as Partial<PublicBankIndex>;
          if (payload.version !== 1 || payload.bank !== bank || !Array.isArray(payload.questions)) {
            throw new Error("Invalid question index");
          }
          return payload.questions.map((metadata) => publicMetadataToQuestion(metadata, bank));
        })
        .then((metadataQuestions) => {
          if (cancelled) return;
          const richInitial = new Map(questions.map((question) => [question.id, question]));
          setCatalogQuestions(metadataQuestions.map((metadataQuestion) => {
            const initialQuestion = richInitial.get(metadataQuestion.id);
            return initialQuestion ? mergeQuestionRichDetails(metadataQuestion, {
              summary: initialQuestion.summary,
              accessibleText: initialQuestion.accessibleText,
              solution: initialQuestion.solution,
              sourceQuestionUrl: initialQuestion.sourceQuestionUrl,
              sourceMarkSchemeUrl: initialQuestion.sourceMarkSchemeUrl,
            }) : metadataQuestion;
          }));
          setIndexLoaded(true);
        })
        .catch(() => {
          if (!cancelled) {
            setIndexError("The full question index could not load.");
            setIndexLoaded(true);
          }
        });
    };

    // Visitors already have their first questions in the HTML, so the full index waits for idle
    // time. A signed-in member's paid questions only exist in the index, so load it now.
    const member = readAuthCookiePresent();
    const idleId = !member && typeof window.requestIdleCallback === "function"
      ? window.requestIdleCallback(loadIndex, { timeout: 800 })
      : undefined;
    if (member) loadIndex();
    else if (idleId === undefined) fallbackTimer = window.setTimeout(loadIndex, 200);

    return () => {
      cancelled = true;
      if (idleId !== undefined && typeof window.cancelIdleCallback === "function") window.cancelIdleCallback(idleId);
      if (fallbackTimer !== undefined) window.clearTimeout(fallbackTimer);
    };
  }, [bank, indexAttempt, indexUrl, questions]);

  useEffect(() => {
    const normalizedSearch = search.trim().toLocaleLowerCase();
    if (!bankSlug || !bank || !normalizedSearch) {
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      fetch(`/api/questions/search?bank=${encodeURIComponent(bank)}&q=${encodeURIComponent(search.trim())}`, {
        signal: controller.signal,
        cache: "no-store",
      })
        .then(async (response) => {
          if (!response.ok) throw new Error("Question search unavailable");
          const payload = await response.json() as { ids?: unknown };
          if (!Array.isArray(payload.ids) || payload.ids.some((id) => typeof id !== "string")) {
            throw new Error("Invalid question search response");
          }
          return payload.ids as string[];
        })
        .then((ids) => {
          if (!controller.signal.aborted) { setSearchResult({ query: normalizedSearch, ids: new Set(ids) }); setSearchAnsweredFor(normalizedSearch); }
        })
        .catch((error: unknown) => {
          if (error instanceof DOMException && error.name === "AbortError") return;
          if (!controller.signal.aborted) setSearchResult(null);
        });
    }, 250);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [bank, bankSlug, search]);

  // Declared before the focus trap on purpose: effect cleanups run in declaration order, so the page
  // (including the Filters trigger) is un-inerted before the trap's cleanup returns focus to the trigger.
  useEffect(() => {
    const root = explorerRootRef.current;
    if (!root) return;
    const underlying = [...root.querySelectorAll<HTMLElement>(".explorer-toolbar, .access-notice, .free-value-strip, .explorer-results")];
    underlying.forEach((element) => { element.inert = filtersOpen; });
    return () => underlying.forEach((element) => { element.inert = false; });
  }, [filtersOpen]);

  useEffect(() => {
    if (!filtersOpen) return;
    const dialog = filterDialogRef.current;
    const trigger = filterTriggerRef.current;
    const focusable = () => [...(dialog?.querySelectorAll<HTMLElement>("button:not([disabled]), input:not([disabled]), select:not([disabled]), a[href]") ?? [])]
      .filter((element) => element.tabIndex >= 0 && !element.closest("[inert], [aria-hidden='true'], [hidden]"));
    focusable()[0]?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setFiltersOpen(false);
        return;
      }
      if (event.key !== "Tab") return;
      const items = focusable();
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      trigger?.focus();
    };
  }, [filtersOpen]);

  useEffect(() => {
    if (!filtersOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = previousOverflow; };
  }, [filtersOpen]);


  useEffect(() => {
    if (!pdfOpen) return;
    const dialog = pdfDialogRef.current;
    const trigger = pdfFocusTarget();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const focusable = () => [...(dialog?.querySelectorAll<HTMLElement>("button:not([disabled]), input:not([disabled]), select:not([disabled]), a[href]") ?? [])];
    focusable()[0]?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setPdfOpen(false);
        return;
      }
      if (event.key !== "Tab") return;
      const items = focusable();
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      trigger?.focus();
    };
  }, [pdfOpen]);

  useEffect(() => {
    if (!pdfUpgradeOpen) return;
    const trigger = pdfFocusTarget();
    const release = trapDialogFocus(pdfUpgradeDialogRef.current, () => setPdfUpgradeOpen(false));
    return () => { release(); trigger?.focus(); };
  }, [pdfUpgradeOpen]);

  useEffect(() => {
    if (!signinPrompt) return;
    const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const release = trapDialogFocus(signinPromptRef.current, () => setSigninPrompt(null));
    return () => { release(); trigger?.focus(); };
  }, [signinPrompt]);

  // Opening a bank makes its board the remembered one, so home, notes and pricing open on it next time.
  useEffect(() => { if (hydrateFromLocation && bank) rememberBoardOfBank(bank); }, [bank, hydrateFromLocation]);

  useEffect(() => {
    const questionId = new URLSearchParams(window.location.search).get("save");
    if (questionId && /^[A-Za-z0-9._:-]{1,120}$/.test(questionId)) pendingSaveRef.current = questionId;
    // Back from signing in to grade a question ("grade=got:<id>"): recorded once results load.
    const graded = /^(got|partly|missed):([A-Za-z0-9._:-]{1,120})$/.exec(new URLSearchParams(window.location.search).get("grade") ?? "");
    if (graded && isGrade(graded[1])) pendingGradeRef.current = { grade: graded[1], questionId: graded[2] };
  }, []);


  useEffect(() => {
    if (!locationHydrated || bootstrapPending) return;
    const query = sharedSetView ? withoutOneShotParams(new URLSearchParams(window.location.search)) : serializeExplorerState({ search, sort, filters, freeOnly: effectiveFreeOnly, savedOnly, unseenOnly, retryOnly, courseRoute: effectiveCourseRoute, visible, partialTopics }, { persistFreeChoice: !resolvedAccess.bankAccess, defaultPartialTopics: topicPage, bank });
    const params = routePreset && !sharedSetView && !worksheetId ? stripRoutePreset(preserveClearedRoutePreset(new URLSearchParams(query), routePreset), routePreset) : new URLSearchParams(query);
    if (worksheetId) { params.set("worksheet", worksheetId); if (worksheetMode === "edit") params.set("mode", "edit"); }
    const nextUrl = `${window.location.pathname}${params.size ? `?${params}` : ""}${window.location.hash}`;
    window.history.replaceState(window.history.state, "", nextUrl);
  }, [bootstrapPending, effectiveCourseRoute, effectiveFreeOnly, filters, locationHydrated, partialTopics, resolvedAccess.bankAccess, routePreset, savedOnly, unseenOnly, retryOnly, search, sharedSetView, sort, topicPage, visible, worksheetId, worksheetMode, bank]);

  /**
   * Signs what isn't signed yet: links this session already holds are reused (no request, no
   * allowance spent), free-year assets use the CDN-cached route, and the rest use the paid signer.
   */
  const signAssets = (requests: readonly AssetRequest[], route: "free" | "paid", speculative = false) => {
    if (!bank || !scopeIsCurrent()) return;
    const owner = privateCacheOwner();
    const remembered = owner ? readCachedAssets(owner, bank) : new Map<string, SignedAsset>();
    const pending = requests.filter((request) => !signingAssetKeysRef.current.has(signedAssetKey(request.questionId, request.kind)));
    const reused = new Map(pending.flatMap((request) => {
      const key = signedAssetKey(request.questionId, request.kind);
      const asset = remembered.get(key);
      return asset ? [[key, asset] as const] : [];
    }));
    applySignedAssets(reused, owner);
    const toSign = pending.filter((request) => !reused.has(signedAssetKey(request.questionId, request.kind)));
    if (!toSign.length) return;
    const pendingKeys = toSign.map((request) => signedAssetKey(request.questionId, request.kind));
    for (const key of pendingKeys) signingAssetKeysRef.current.add(key);
    const finished = () => { if (!scopeIsCurrent()) return; for (const key of pendingKeys) signingAssetKeysRef.current.delete(key); };
    if (route === "free") {
      let failedPrefetch = false;
      fetchFreeAssets(bank, toSign)
        .then(({ assets, failedKeys }) => {
          if (!scopeIsCurrent()) return;
          applySignedAssets(assets, owner);
          failedPrefetch = speculative && failedKeys.length > 0;
          if (failedKeys.length && !speculative) {
            setFailedAssetKeys((current) => new Set([...current, ...failedKeys]));
            setAssetError("Some question images could not load.");
          }
        })
        .finally(() => {
          if (!scopeIsCurrent()) return;
          finished();
          // Activation may have happened while the speculative request was pending.
          // Release its keys and re-evaluate visible demand; offscreen failures stay quiet.
          if (failedPrefetch) setAssetEpoch((current) => Math.max(Date.now(), current + 1));
        });
      return;
    }
    // Each batch shows as it lands; only a failed batch's keys are marked for retry.
    const delivered = new Set<string>();
    signAssetBatches(bank, toSign, { localPreview, isCurrent: scopeIsCurrent, onBatch: (assets) => {
      if (!scopeIsCurrent()) return;
      for (const key of assets.keys()) delivered.add(key);
      applySignedAssets(assets, owner);
    } })
      .then(({ failedKeys, error }) => {
        if (!scopeIsCurrent()) return;
        if (!failedKeys.length) { setAssetError(""); return; }
        setFailedAssetKeys((current) => new Set([...current, ...failedKeys]));
        setAssetError(assetFailureMessage(error, "Some question images could not load."));
      })
      .catch(() => {
        if (!scopeIsCurrent()) return;
        setFailedAssetKeys((current) => new Set([...current, ...pendingKeys.filter((key) => !delivered.has(key))]));
        setAssetError("Some question images could not load.");
      })
      .finally(finished);
  };

  // signAssets only reads refs and calls state setters.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { signAssets(questionAssetRequests, "paid"); }, [bank, localPreview, questionAssetRequests]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { signAssets(freeAssetRequests, "free"); }, [bank, freeAssetRequests]);

  /** A member about to press "Show 24 more": sign that page now so it appears signed. */
  const prefetchNextPage = () => {
    if (!locationHydrated || bootstrapPending || anonymous || localPreview) return;
    const unsigned = resultQuestions.slice(visible, visible + EXPLORER_PAGE_SIZE)
      .filter((question) => !failedAssetKeys.has(signedAssetKey(question.id, "question")))
      .filter((question) => !isSignedAssetFresh(signedAssets.get(signedAssetKey(question.id, "question"))));
    const toRequest = (questions: UnifiedQuestion[]) => questions.map((question) => ({ questionId: question.id, kind: "question" as const }));
    // Paid signatures consume a daily allowance: acquire them only on activation.
    // Free links are quota-neutral and can safely be warmed on intent.
    signAssets(toRequest(unsigned.filter((question) => isPreviewQuestion(question.bankSlug, question.id))), "free", true);
  };

  const worksheetDefinition = () => JSON.stringify({ name: worksheetName.trim(), ids: [...selectedIds], content: pdfContent });
  const worksheetDirty = worksheetId ? Boolean(worksheetMode === "edit" && worksheetBaseline && worksheetBaseline !== worksheetDefinition()) : Boolean(selectionIsExplicit && worksheetName.trim() && (worksheetBaseline ? worksheetBaseline !== worksheetDefinition() : selectedIds.size));
  useEffect(() => {
    if (!pendingWorksheetAction) return;
    const dialog = worksheetUnsavedDialogRef.current;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialog?.querySelector<HTMLButtonElement>("button")?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !worksheetSavingRef.current) { event.preventDefault(); setPendingWorksheetAction(null); setFailedLeaveSave(false); setConfirmDiscard(false); return; }
      if (event.key !== "Tab" || !dialog) return;
      const buttons = [...dialog.querySelectorAll<HTMLButtonElement>("button:not(:disabled)")];
      if (event.shiftKey && document.activeElement === buttons[0]) { event.preventDefault(); buttons.at(-1)?.focus(); }
      else if (!event.shiftKey && document.activeElement === buttons.at(-1)) { event.preventDefault(); buttons[0]?.focus(); }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => { document.removeEventListener("keydown", onKeyDown); previousFocus?.focus(); };
  }, [pendingWorksheetAction]);
  useEffect(() => {
    if (!splitPrompt) return;
    const dialog = worksheetSplitDialogRef.current;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialog?.querySelector<HTMLButtonElement>("button")?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !worksheetSavingRef.current) { event.preventDefault(); setSplitPrompt(false); setPendingWorksheetAction(null); setFailedLeaveSave(false); setConfirmDiscard(false); setWorksheetStatus(""); return; }
      if (event.key !== "Tab" || !dialog) return;
      const buttons = [...dialog.querySelectorAll<HTMLButtonElement>("button:not(:disabled)")];
      if (event.shiftKey && document.activeElement === buttons[0]) { event.preventDefault(); buttons.at(-1)?.focus(); }
      else if (!event.shiftKey && document.activeElement === buttons.at(-1)) { event.preventDefault(); buttons[0]?.focus(); }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => { document.removeEventListener("keydown", onKeyDown); previousFocus?.focus(); };
  }, [splitPrompt]);
  useEffect(() => {
    if (!worksheetId || !indexLoaded || indexError || bootstrapPending || !identityResolved || worksheetReady) return;
    let cancelled = false;
    queueMicrotask(() => { if (!cancelled) setWorksheetLoading(true); });
    fetch(`/api/worksheets/${encodeURIComponent(worksheetId)}`, { cache: "no-store" }).then(async (response) => {
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Saved worksheet unavailable");
      return payload.worksheet as { bank_slug: string; title: string; question_ids: string[]; content_mode: PdfContent; revision: number };
    }).then((worksheet) => {
      if (cancelled) return;
      if (worksheet.bank_slug !== bank) throw new Error("This worksheet belongs to another bank.");
      const missing = worksheet.question_ids.filter((id) => !catalogQuestions.some((question) => question.id === id));
      if (missing.length) throw new Error(`Some saved questions are no longer available (${missing.join(", ")}).`);
      setSelectedIds(new Set(worksheet.question_ids)); setSelectionIsExplicit(true);
      setWorksheetName(worksheet.title); setWorksheetRevision(worksheet.revision); setPdfContent(worksheet.content_mode);
      setWorksheetBaseline(JSON.stringify({ name: worksheet.title, ids: worksheet.question_ids, content: worksheet.content_mode }));
      setWorksheetLoadFailed(false);
      setWorksheetReady(true);
    }).catch((error: unknown) => { if (!cancelled) { setWorksheetStatus(error instanceof Error ? error.message : "Saved worksheet unavailable"); setWorksheetLoadFailed(true); setWorksheetReady(true); } })
      .finally(() => { if (!cancelled) setWorksheetLoading(false); });
    return () => { cancelled = true; };
  }, [worksheetId, indexLoaded, indexError, bootstrapPending, identityResolved, worksheetReady, worksheetBaseline, bank, catalogQuestions]);
  useEffect(() => {
    if (!worksheetDirty) return;
    const warn = (event: BeforeUnloadEvent) => { if (allowWorksheetExitRef.current) return; event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    if (worksheetId && !worksheetGuardActiveRef.current) {
      worksheetGuardUrlRef.current = window.location.href;
      window.history.pushState({ ...window.history.state, worksheetGuard: true }, "", worksheetGuardUrlRef.current);
      worksheetGuardActiveRef.current = true;
    }
    const onBack = () => {
      if (!worksheetId || allowWorksheetExitRef.current || !worksheetGuardActiveRef.current) return;
      window.history.pushState({ ...window.history.state, worksheetGuard: true }, "", worksheetGuardUrlRef.current);
      setPendingWorksheetAction({ kind: "back" });
    };
    const guard = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest("a[href]") as HTMLAnchorElement | null : null;
      if (!link || link.target && link.target !== "_self" || link.hasAttribute("download") || link.href === window.location.href) return;
      if (!worksheetId) { if (!window.confirm("You have unsaved worksheet changes. Leave this page?")) event.preventDefault(); return; }
      event.preventDefault();
      event.stopPropagation();
      setPendingWorksheetAction({ kind: "link", href: link.href });
    };
    window.addEventListener("popstate", onBack);
    document.addEventListener("click", guard, true);
    return () => { window.removeEventListener("beforeunload", warn); window.removeEventListener("popstate", onBack); document.removeEventListener("click", guard, true); };
  }, [worksheetDirty, worksheetId]);
  useEffect(() => {
    if (worksheetDirty || !worksheetGuardActiveRef.current) return;
    const skipGuardEntry = () => { worksheetGuardActiveRef.current = false; window.history.back(); };
    window.addEventListener("popstate", skipGuardEntry);
    return () => window.removeEventListener("popstate", skipGuardEntry);
  }, [worksheetDirty]);

  const finishWorksheetAction = (action: NonNullable<typeof pendingWorksheetAction>) => {
    if (!scopeIsCurrent()) return;
    setPendingWorksheetAction(null);
    setFailedLeaveSave(false);
    setConfirmDiscard(false);
    if (action.kind === "view") { setAddingQuestions(false); setWorksheetMode("view"); }
    if (action.kind === "pdf") setPdfOpen(true);
    if (action.kind === "link" && action.href) { allowWorksheetExitRef.current = true; window.location.assign(action.href); }
    if (action.kind === "back") { allowWorksheetExitRef.current = true; window.history.go(-2); }
  };
  const discardWorksheetChanges = () => {
    if (!pendingWorksheetAction) return;
    if (failedLeaveSave && !confirmDiscard) { setConfirmDiscard(true); return; }
    if (worksheetId && worksheetBaseline) {
      const baseline = JSON.parse(worksheetBaseline) as { name: string; ids: string[]; content: PdfContent };
      setWorksheetName(baseline.name); setSelectedIds(new Set(baseline.ids)); setPdfContent(baseline.content);
      setWorksheetStatus("");
    }
    finishWorksheetAction(pendingWorksheetAction);
  };

  const saveWorksheet = async (): Promise<boolean> => {
    titleLookupRef.current += 1; // a lookup still in flight must not rename what is being saved
    if (!scopeIsCurrent()) return false;
    // canExportPdf, not bankAccess: a parent pay link's 3-day pass opens practice but not saved PDFs.
    if (!bank || !resolvedAccess.canExportPdf || !exportQuestions.length || !worksheetName.trim() || !worksheetReady || worksheetLoadFailed || worksheetSavingRef.current) return false;
    if (splitParts) {
      if (!worksheetId) return saveSplitSets();
      setWorksheetStatus("");
      setSplitPrompt(true);
      return false;
    }
    worksheetSavingRef.current = true;
    setWorksheetSaving(true);
    const editingExisting = Boolean(worksheetId);
    const orderedIds = exportQuestions.map((question) => question.id);
    setWorksheetStatus("Saving worksheet…");
    try {
      const response = await fetch(worksheetId ? `/api/worksheets/${encodeURIComponent(worksheetId)}` : "/api/worksheets", {
        method: worksheetId ? "PATCH" : "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ bank, name: worksheetName, questionIds: orderedIds, contentMode: pdfContent, ...(worksheetId ? { revision: worksheetRevision } : {}) }),
      });
      if (!scopeIsCurrent()) return false;
      const payload = await response.json();
      if (!scopeIsCurrent()) return false;
      if (!response.ok) throw new Error(payload.error || "Worksheet could not be saved. Try again.");
      const saved = payload.worksheet;
      setWorksheetName(saved.title);
      setWorksheetRevision(saved.revision);
      if (editingExisting) {
        setSelectedIds(new Set(saved.question_ids)); setSelectionIsExplicit(true);
        setWorksheetBaseline(JSON.stringify({ name: saved.title, ids: saved.question_ids, content: saved.content_mode }));
        setWorksheetStatus("Changes saved.");
      } else {
        setSavedWorksheet({ href: `/banks/${encodeURIComponent(bank)}?worksheet=${encodeURIComponent(saved.id)}`, title: saved.title });
        setSelectedIds(new Set()); setSelectionIsExplicit(false);
        setWorksheetName(""); setWorksheetBaseline("");
        setWorksheetStatus("");
        setPdfOpen(false);
      }
      return true;
    } catch (error) {
      if (scopeIsCurrent()) setWorksheetStatus(error instanceof Error ? error.message : "Worksheet could not be saved. Try again.");
      return false;
    } finally {
      worksheetSavingRef.current = false;
      if (scopeIsCurrent()) setWorksheetSaving(false);
    }
  };

  const keepEditingAfterSplitPrompt = () => {
    setSplitPrompt(false);
    setPendingWorksheetAction(null); setFailedLeaveSave(false); setConfirmDiscard(false);
    setWorksheetStatus("");
  };
  /**
   * Saves a selection bigger than one set as even sets named "(1 of 2)", in one all-or-nothing request; an
   * edited set becomes part 1 at its loaded revision. Nothing here changes until the server confirms, so a
   * failure leaves the selection, name and unsaved state as they were. The same plan keeps the same operation
   * id, so retrying after a lost response returns the sets already made instead of duplicating them.
   */
  const saveSplitSets = async (): Promise<boolean> => {
    titleLookupRef.current += 1;
    if (!scopeIsCurrent()) return false;
    if (!bank || !splitParts || !resolvedAccess.canExportPdf || !worksheetName.trim() || !worksheetReady || worksheetLoadFailed || worksheetSavingRef.current) return false;
    const editingId = worksheetId;
    const parts = splitParts.map((part) => part.map((question) => question.id));
    const plan = JSON.stringify({ bank, editingId, revision: editingId ? worksheetRevision : null, name: worksheetName.trim(), content: pdfContent, parts });
    if (splitPlanRef.current?.plan !== plan) splitPlanRef.current = { plan, operationId: crypto.randomUUID() };
    const { operationId } = splitPlanRef.current;
    worksheetSavingRef.current = true;
    setWorksheetSaving(true);
    setWorksheetStatus(`Saving ${parts.length} sets…`);
    try {
      const response = await fetch("/api/worksheets/split", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ bank, name: worksheetName, contentMode: pdfContent, parts, operationId, ...(editingId ? { source: { id: editingId, revision: worksheetRevision } } : {}) }),
      });
      if (!scopeIsCurrent()) return false;
      const payload = await response.json();
      if (!scopeIsCurrent()) return false;
      if (!response.ok) throw new Error(payload.error || "Worksheets could not be saved. Try again.");
      const saved = payload.worksheets as { id: string; title: string; question_ids: string[]; content_mode: PdfContent; revision: number }[];
      const first = saved[0];
      splitPlanRef.current = null;
      trackProductEvent("worksheet_split_save", { bank, questionCount: pickedQuestions.length, sets: saved.length, source: editingId ? "edit" : "save_dialog" });
      setSplitPrompt(false);
      if (editingId) {
        setWorksheetName(first.title);
        setWorksheetRevision(first.revision);
        setSelectedIds(new Set(first.question_ids)); setSelectionIsExplicit(true);
        setWorksheetBaseline(JSON.stringify({ name: first.title, ids: first.question_ids, content: first.content_mode }));
        setWorksheetStatus(`Saved as ${saved.length} sets. The ${saved.length === 2 ? "other one is" : "others are"} in My Worksheets.`);
        if (pendingWorksheetAction) finishWorksheetAction(pendingWorksheetAction);
      } else {
        setSavedWorksheet({ href: `/banks/${encodeURIComponent(bank)}?worksheet=${encodeURIComponent(first.id)}`, title: worksheetName.trim(), sets: saved.length });
        setSelectedIds(new Set()); setSelectionIsExplicit(false);
        setWorksheetName(""); setWorksheetBaseline("");
        setWorksheetStatus("");
        setPdfOpen(false);
      }
      return true;
    } catch (error) {
      if (scopeIsCurrent()) setWorksheetStatus(error instanceof Error ? error.message : "Worksheets could not be saved. Try again.");
      return false;
    } finally {
      worksheetSavingRef.current = false;
      if (scopeIsCurrent()) setWorksheetSaving(false);
    }
  };

  /** Swaps earlier-syllabus subtopics for their current names, adding the topic a current name sits under if needed. */
  const swapToCurrentNames = (earlier: readonly string[], current: readonly string[]) => {
    setListInteracted(true);
    setFilters((filtersNow) => filtersWithCurrentNames(filtersNow, earlier, current, (label) => primaryTopicOf(routeScopedQuestions, label)));
    restartResults();
  };
  const toggle = (key: MultiKey, value: string) => {
    setListInteracted(true);
    if (key === "topics") setShowAllSubtopics(false);
    setFilters((current) => {
      const values = (current[key] ?? []) as string[];
      const next = values.includes(value) ? values.filter((item) => item !== value) : [...values, value];
      return { ...current, [key]: next };
    });
    restartResults();
    trackProductEvent("question_filter_change", { bank: bank ?? "unknown", filter: key });
  };

  const clearFilters = () => {
    setSearch("");
    setFilters({});
    setFreeOnly(false);
    setSavedOnly(false);
    setUnseenOnly(false);
    setRetryOnly(false);
    setPartialTopics(topicPage);
    // A paper tab is the student's paper, not a filter: Clear filters keeps it.
    if (!routeConfig?.remember) setCourseRoute("all");
    setShowAllSubtopics(false);
    restartResults();
  };

  // `remember: false` looks at the other tier once (the free-years fallback) without changing the student's saved tier.
  const changeCourseRoute = (value: CourseRouteSelection, { remember = true }: { remember?: boolean } = {}) => {
    setCourseRoute(value);
    setRouteAnimated(true);
    if (remember) rememberRoute(bank, value);
    // Route is the broad course-level scope. Paper/component filters stay optional
    // refinements, so discard stale refinements rather than mirroring hidden checkbox state.
    // Paper tabs also scope topics: keep only picked topics the new paper has.
    const keepTopics = (picked: string[] | undefined, inRoute: (topic: string) => boolean) => routeScopesTopics ? (picked ?? []).filter(inRoute) : picked;
    const nextQuestions = catalogQuestions.filter((question) => matchesCourseRoute(question.syllabusRoute, value));
    const routeTopics = new Set(nextQuestions.flatMap((question) => [question.primaryTopic, ...question.secondaryTopics]));
    const routeSubtopics = new Set(nextQuestions.flatMap((question) => question.subtopics));
    // A set belongs to one level: keep only sets the new route prints (a Standard 30/1/1 would empty the Basic list).
    const nextZones = new Set(routeZones(bank, nextQuestions, value));
    setFilters((current) => ({ ...current, papers: [], components: [], topics: keepTopics(current.topics, (topic) => routeTopics.has(topic)), subtopics: keepTopics(current.subtopics, (subtopic) => routeSubtopics.has(subtopic)), zones: (current.zones ?? []).filter((zone) => nextZones.has(zone)) }));
    restartResults();
    if (!worksheetId) { setSelectionIsExplicit(false); setSelectedIds(new Set()); }
  };

  const shareWorkspace = async () => {
    setShareStatus("");
    if (!locationHydrated || bootstrapPending || (indexUrl && (!indexLoaded || indexError)) || (worksheetId && (!worksheetReady || worksheetLoadFailed))) {
      setShareStatus("Couldn't share yet — wait for the questions to load and try again.");
      return;
    }
    if (!worksheetId && !selectionIsExplicit && search.trim() && bankSlug && searchResult?.query !== search.trim().toLocaleLowerCase()) {
      setShareStatus("Couldn't share yet — wait for search results and try again.");
      return;
    }
    const ids = worksheetId || selectionIsExplicit ? [...selectedIds] : filtered.map((question) => question.id);
    let shareUrl: string;
    try {
      const shareLink = new URL(window.location.pathname, window.location.origin);
      shareLink.searchParams.set("set", encodeSharedSet(ids));
      if (shareLink.href.length > 8000) throw new Error("Link too long");
      shareUrl = shareLink.href;
    } catch {
      setShareStatus("Couldn't share this set — narrow the filters or select fewer questions first.");
      return;
    }
    if (typeof navigator.share === "function" && navigator.canShare?.({ url: shareUrl })) {
      try {
        await navigator.share({ url: shareUrl, title: document.title });
        setShareStatus("Question link shared");
        pulseSuccess(shareButtonRef.current);
      } catch {
        /* the visitor dismissed the share sheet — nothing to announce */
      }
      return;
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      setShareStatus("Question link copied");
      pulseSuccess(shareButtonRef.current);
    } catch {
      setShareStatus("Couldn't copy — try again.");
      shakeElement(shareButtonRef.current);
    }
  };

  const retryQuestionAssets = () => {
    if (bank) resetFreeAssetRecovery(bank, catalogQuestions
      .filter((question) => question.bankSlug === bank && isPreviewQuestion(bank, question.id) && failedAssetKeys.has(signedAssetKey(question.id, "question")))
      .map((question) => ({ questionId: question.id, kind: "question" as const })));
    resignedAfterErrorRef.current.clear();
    setAssetError("");
    setFailedAssetKeys(new Set());
    setAssetEpoch(Date.now());
  };

  const markAnswerAssetFailed = (questionId: string, asset: SignedAsset | undefined) => {
    if (!scopeIsCurrent() || !asset || handledFailedAssetsRef.current.has(asset)) return;
    handledFailedAssetsRef.current.add(asset);
    const publicLinkFailed = isFreePublicAssetUrl(asset.urls[0]);
    // Attribute the failed host before removing the link. Public links retain automatic fallback.
    trackAssetLoadFailure(bank ?? "unknown", questionId, "answer", publicLinkFailed ? "public_fallback" : "failed", asset.urls[0]);
    if (publicLinkFailed) return;
    const key = signedAssetKey(questionId, "answer");
    if (bank) forgetAsset(bank, key, asset.urls[0] ?? "");
    setSignedAssets((current) => {
      if (current.get(key) !== asset) return current;
      const next = new Map(current);
      next.delete(key);
      return next;
    });
  };

  const markQuestionAssetFailed = (questionId: string, asset: SignedAsset | undefined) => {
    // Every page of a question shares one link and fails with it: only the first error counts.
    // Before this, page 2 of an expired link marked the question failed while page 1 re-signed it.
    if (!scopeIsCurrent() || !asset || handledFailedAssetsRef.current.has(asset)) return;
    handledFailedAssetsRef.current.add(asset);
    const key = signedAssetKey(questionId, "question");
    const url = asset.urls[0];
    const expiredAt = lapsedSignedAssetExpiry(asset);
    const expiredRetry = expiredAt !== undefined && resignedExpiryRef.current.get(key) !== expiredAt;
    // A failed public free link re-queues only this question for transient signed rescue;
    // other questions keep their public links unless a second one fails (host unreachable).
    const publicLinkFailed = Boolean(bank && isFreePublicAssetUrl(url));
    // A valid link can still fail once (dropped connection, tab waking from sleep): sign it again before giving up.
    const errorRetry = !expiredRetry && !publicLinkFailed && !resignedAfterErrorRef.current.has(key);
    trackAssetLoadFailure(bank ?? "unknown", questionId, "question", expiredRetry ? "expired_resign" : publicLinkFailed ? "public_fallback" : errorRetry ? "error_resign" : "failed", url);
    if (bank && publicLinkFailed) preferSignedFreeAssets(bank, { questionId, kind: "question" });
    if (bank) forgetAsset(bank, key, url ?? "");
    setSignedAssets((current) => {
      if (current.get(key) !== asset) return current;
      const next = new Map(current);
      next.delete(key);
      return next;
    });
    // Dropping the entry puts the question back in the signing queue.
    if (publicLinkFailed) return;
    if (expiredRetry) {
      resignedExpiryRef.current.set(key, expiredAt);
      return;
    }
    if (errorRetry) {
      resignedAfterErrorRef.current.add(key);
      return;
    }
    setFailedAssetKeys((current) => new Set(current).add(key));
    setAssetError("Some question images could not load.");
  };

  // Retry stays while any shown question is still failed; another question's successful signing can't clear it.
  const showsAssetRetry = Boolean(assetError) || shownQuestions.some((question) => failedAssetKeys.has(signedAssetKey(question.id, "question")));

  const updateStudyState = async (questionId: string, action: "save" | "unsave" | "attempt") => {
    if (!scopeIsCurrent() || !bank || !resolvedAccess.authenticated) return;
    const response = await fetch("/api/study-state", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ bank, questionId, action }),
    });
    if (!response.ok) throw new Error("Study progress could not be updated");
  };

  const toggleSaved = async (questionId: string) => {
    const saving = !savedIds.has(questionId);
    setStudyError("");
    try {
      await updateStudyState(questionId, saving ? "save" : "unsave");
      if (!scopeIsCurrent()) return;
      savedEditsRef.current.set(questionId, saving);
      setSavedIds((current) => {
        const next = new Set(current);
        if (saving) next.add(questionId); else next.delete(questionId);
        return next;
      });
    } catch {
      setStudyError("Could not update saved questions. Try again.");
    }
  };

  // Back from signing in to save a question: save it once the account's study state has loaded.
  useEffect(() => {
    const questionId = pendingSaveRef.current;
    // Wait for the account's real study state, not the cached access that can resolve first.
    if (!questionId || !studyStateLoaded || !resolvedAccess.authenticated) return;
    pendingSaveRef.current = null;
    if (savedIds.has(questionId)) return;
    void updateStudyState(questionId, "save").then(() => {
      if (!scopeIsCurrent()) return;
      savedEditsRef.current.set(questionId, true);
      setSavedIds((current) => new Set(current).add(questionId));
    }).catch(() => setStudyError("Could not update saved questions. Try again."));
  // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once, when the signed-in study state first loads
  }, [studyStateLoaded, resolvedAccess.authenticated]);

  const recordAttempt = async (questionId: string) => {
    if (!scopeIsCurrent() || attemptedIds.has(questionId)) return;
    try {
      await updateStudyState(questionId, "attempt");
      if (!scopeIsCurrent()) return;
      revealedRef.current.add(questionId);
      setAttemptedIds((current) => new Set(current).add(questionId));
    } catch {
      setStudyError("Your answer opened, but progress could not be saved.");
    }
  };

  const setResult = (questionId: string, result: QuestionResult) => {
    gradedRef.current.set(questionId, result);
    setResults((current) => current ? { ...current, [questionId]: result } : current);
  };
  useResultSaved(bank, (questionId, result) => {
    if (!scopeIsCurrent()) return;
    setResult(questionId, result);
    revealedRef.current.add(questionId);
    setAttemptedIds((current) => new Set(current).add(questionId));
  });

  const gradeQuestion = async (questionId: string, grade: Grade, { idempotent = false }: { idempotent?: boolean } = {}) => {
    if (!scopeIsCurrent() || !bank) return;
    if (!resolvedAccess.authenticated) { openSigninPrompt({ reason: "grade", questionId, grade }); return; }
    if (gradingIds.has(questionId)) return;
    const previous = results?.[questionId];
    // A grade carried back from sign-in sets, never toggles: the account may already hold it.
    if (idempotent && previous?.grade === grade) return;
    if (previous?.grade === grade) {
      // Tapping your own pick again takes it back; a Pepper mark stays (it's shown as Pepper's).
      if (previous.source === "self") void clearGrade(questionId, previous);
      return;
    }
    setResult(questionId, { grade, source: "self" });
    setGradingIds((current) => new Set(current).add(questionId));
    try {
      const response = await fetch("/api/study-state", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ bank, questionId, action: "grade", grade }) });
      if (!response.ok) throw new Error("Grade not saved");
      const saved = await response.json().catch(() => null) as { result?: QuestionResult | null } | null;
      if (!scopeIsCurrent()) return;
      // The saved row carries the stamp a later clear needs.
      if (saved?.result && isGrade(saved.result.grade)) setResult(questionId, saved.result);
      revealedRef.current.add(questionId);
      setAttemptedIds((current) => new Set(current).add(questionId));
      trackProductEvent("practice_grade", { bank, grade, freePreview: isPreviewQuestion(bank, questionId) });
    } catch {
      if (!scopeIsCurrent()) return;
      if (previous) setResult(questionId, previous); else {
        gradedRef.current.delete(questionId);
        setResults((current) => { if (!current) return current; const next = { ...current }; delete next[questionId]; return next; });
      }
      setStudyError("Your answer is still open, but that result couldn't be saved. Try again.");
    } finally {
      if (scopeIsCurrent()) setGradingIds((current) => { const next = new Set(current); next.delete(questionId); return next; });
    }
  };

  const dropResult = (questionId: string) => {
    gradedRef.current.delete(questionId);
    setResults((current) => { if (!current) return current; const next = { ...current }; delete next[questionId]; return next; });
  };

  const clearGrade = async (questionId: string, previous: QuestionResult) => {
    if (!bank) return;
    dropResult(questionId);
    setGradingIds((current) => new Set(current).add(questionId));
    try {
      const response = await fetch("/api/study-state", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ bank, questionId, action: "ungrade", grade: previous.grade, stamp: previous.stamp }) });
      if (!response.ok) throw new Error("Grade not cleared");
      const body = await response.json() as { result?: QuestionResult | null };
      if (!scopeIsCurrent()) return;
      // The server's answer is what's saved now: the result before the cleared pick, or a newer one from another tab.
      if (body.result && isGrade(body.result.grade)) setResult(questionId, body.result); else dropResult(questionId);
      const kept = body.result?.source === "self" && body.result.grade === previous.grade && body.result.stamp === previous.stamp;
      if (!kept) trackProductEvent("practice_grade", { bank, grade: "cleared", freePreview: isPreviewQuestion(bank, questionId) });
    } catch {
      if (!scopeIsCurrent()) return;
      setResult(questionId, previous);
      setStudyError("That result couldn't be changed. Try again.");
    } finally {
      if (scopeIsCurrent()) setGradingIds((current) => { const next = new Set(current); next.delete(questionId); return next; });
    }
  };

  // Back from signing in to grade a question: record it once the account's results have loaded.
  useEffect(() => {
    const pending = pendingGradeRef.current;
    if (!pending || !results || !resolvedAccess.authenticated) return;
    pendingGradeRef.current = null;
    void gradeQuestion(pending.questionId, pending.grade, { idempotent: true });
  // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once, when the signed-in results first load
  }, [results, resolvedAccess.authenticated]);

  const toggleQuestion = (id: string) => {
    setSelectionIsExplicit(true);
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  /** Every question the save would hold, before the one-set limit. */
  const pickedQuestions = sharedSetView ? [] : worksheetId ? savedSetQuestions : (() => {
    if (!selectionIsExplicit) return filtered.slice(0, MAX_PDF_QUESTIONS);
    const byId = new Map(catalogQuestions.map((question) => [question.id, question]));
    return [...selectedIds].map((id) => byId.get(id)).filter((question): question is UnifiedQuestion => Boolean(question));
  })();
  /** More than one set holds: the save offers to split them into even sets instead of dropping the rest. */
  const splitParts = pickedQuestions.length > MAX_SET_QUESTIONS ? splitIntoSets(pickedQuestions) : null;
  const exportQuestions = worksheetId ? pickedQuestions : pickedQuestions.slice(0, MAX_PDF_QUESTIONS);
  const openPdfBuilder = () => {
    pdfOpenerRef.current = null;
    if (bootstrapPending) return; // access is still unknown: a payer must not see the upgrade prompt
    if (worksheetId && (!worksheetReady || worksheetLoadFailed || !exportQuestions.length)) return;
    if (worksheetId && worksheetDirty) { setPendingWorksheetAction({ kind: "pdf" }); return; }
    if (!resolvedAccess.canExportPdf) { showPdfUpgrade(); return; }
    if (!worksheetId && !worksheetName.trim()) {
      const suggested = suggestWorksheetTitle(pickedQuestions);
      setWorksheetName(suggested);
      // Number the default past the student's saved titles ("Atoms 2"). Only this dialog's own lookup
      // may apply, and never once the student has typed in the name field.
      const lookup = ++titleLookupRef.current;
      nameTypedRef.current = false;
      void fetch("/api/worksheets").then(async (response) => {
        const payload = response.ok ? await response.json() : null;
        const titles = Array.isArray(payload?.worksheets) ? payload.worksheets.map((item: { title?: unknown }) => item.title).filter((title: unknown): title is string => typeof title === "string") : [];
        if (titles.length && lookup === titleLookupRef.current && !nameTypedRef.current) setWorksheetName(suggestWorksheetTitle(pickedQuestions, titles));
      }).catch(() => {});
    }
    trackProductEvent("pdf_builder_open", { bank: bank ?? "unknown", questionCount: pickedQuestions.length });
    if (pdfStatusKind !== "progress") setPdfStatus(""); // drop a finished download's message, keep one still running
    setPlacementPromptOpen(false);
    setPdfOpen(true);
  };
  const requestDownload = () => {
    if (pdfContent === "both") setPlacementPromptOpen((open) => !open);
    else void handleDownload("all-answers-last");
  };
  const cancelDownload = () => {
    pdfRunRef.current += 1;
    exportingRef.current = 0;
    trackProductEvent("pdf_export_cancel", { bank: bank ?? "unknown", questionCount: exportQuestions.length, content: pdfContent, source: worksheetId ? "worksheet" : "save_dialog" });
    setPdfStatusKind("cancelled");
    setPdfStatus("Download cancelled.");
  };
  const handleDownload = async (answerPlacement: PdfAnswerPlacement, confirmedLarge = false) => {
    titleLookupRef.current += 1;
    setPlacementPromptOpen(false);
    // One export at a time: extra clicks while one is building are ignored.
    if (exportingRef.current) return;
    if (!scopeIsCurrent() || !resolvedAccess.canExportPdf || !bank || !exportQuestions.length || Boolean(worksheetId && (worksheetLoadFailed || !worksheetReady))) return;
    if (!confirmedLarge && exportQuestions.length >= LARGE_PDF_QUESTIONS) { setLargeExportPlacement(answerPlacement); return; }
    setLargeExportPlacement(null);
    // Where answers go only matters when they are included.
    const exportEvent = { bank, questionCount: exportQuestions.length, content: pdfContent, source: worksheetId ? "worksheet" : "save_dialog",
      ...(pdfContent === "both" ? { answerPlacement } : {}) };
    trackProductEvent("pdf_export_attempt", exportEvent);
    const run = ++pdfRunRef.current;
    exportingRef.current = run;
    const live = () => scopeIsCurrent() && pdfRunRef.current === run;
    setPdfStatusKind("progress");
    setPdfStatus(`Preparing ${exportQuestions.length} questions...`);
    try {
      const [{ attachPdfAssetMetadata, downloadQuestionPdf, pdfHeldNotice }, assets] = await Promise.all([
        import("@/lib/pdf-export"),
        fetchPdfAssets(bank, exportQuestions.map((question) => question.id), pdfContent, fetch, localPreview, live),
      ]);
      if (!live()) return;
      const securedQuestions = attachPdfAssetMetadata(exportQuestions, assets);
      const result = await downloadQuestionPdf(
        securedQuestions,
        pdfContent,
        (complete, total) => {
          // The exporter reports progress before its final synchronous save; throwing
          // here also cancels a build whose image loads outlive the captured scope.
          if (!live()) throw new DOMException("PDF request scope expired", "AbortError");
          setPdfStatus(`Preparing ${complete} of ${total}...`);
        },
        resolvedExportMarker,
        answerPlacement,
        { title: worksheetName.trim() || suggestWorksheetTitle(exportQuestions), bankSlug: bank },
        live,
      );
      if (!live()) return;
      setPdfStatusKind("success");
      trackProductEvent("pdf_export_success", exportEvent);
      if (result.heldRows.length) {
        setPdfStatus(pdfHeldNotice(result.heldRows));
      } else {
        setPdfStatus(`Worksheet ready — ${exportQuestions.length} question${exportQuestions.length === 1 ? "" : "s"} downloaded.`);
        pulseSuccess(pdfBuildButtonRef.current);
        window.setTimeout(() => {
          if (!live()) return;
          setPdfOpen(false);
          setPdfStatus("");
        }, 1400);
      }
    } catch (error) {
      if (!live()) return;
      const reason = pdfFailureReason(error);
      // Hitting the daily limit is a block, not a failure; it is counted separately.
      trackProductEvent(reason === "daily_limit" ? "pdf_export_blocked" : "pdf_export_error", { ...exportEvent, reason, status: error instanceof PdfSignError ? error.status : undefined });
      setPdfStatusKind("error");
      setPdfStatus(error instanceof Error ? error.message : "The worksheet could not be built. Check your connection and try again.");
      shakeElement(pdfBuildButtonRef.current);
      shakeElement(pdfStatusRef.current);
    } finally {
      if (exportingRef.current === run) exportingRef.current = 0;
    }
  };

  /** A feed card's "Build a worksheet": the same flow as Save PDF, with focus returning to the card's button. */
  const openPdfFrom = (opener: HTMLElement) => {
    openPdfBuilder();
    pdfOpenerRef.current = opener;
  };
  const showPdfUpgrade = () => {
    trackProductEvent("pdf_upgrade_view", { bank: bank ?? "unknown" });
    if (bank && !sentUpgradeViews.has("pdf_dialog:")) { sentUpgradeViews.add("pdf_dialog:"); trackUpgrade("view", bank, "pdf_dialog"); }
    shakeElement(pdfTriggerRef.current);
    setPdfUpgradeOpen(true);
  };
  const closeWorksheetEditor = () => {
    if (worksheetDirty) { setPendingWorksheetAction({ kind: "view" }); return; }
    setAddingQuestions(false);
    setWorksheetMode("view");
  };

  return (
    <section ref={explorerRootRef} className={`explorer${savedWorksheetView || sharedSetView ? " is-worksheet-view" : ""}`} aria-label="Question explorer">
      {worksheetId && <div className="worksheet-workspace"><IntentPrefetchLink href="/worksheets">← My worksheets</IntentPrefetchLink>{worksheetReady && !worksheetLoadFailed && <div className="worksheet-workspace-heading"><div><h2>{worksheetName}</h2><span>{selectedIds.size} {selectedIds.size === 1 ? "question" : "questions"}</span></div><div className="worksheet-workspace-actions">{worksheetMode === "view" ? <button className="button secondary" type="button" onClick={() => setWorksheetMode("edit")}>Edit worksheet</button> : <button className="button secondary" type="button" onClick={closeWorksheetEditor}>View worksheet</button>}<button ref={shareButtonRef} className="share-view-button toolbar-icon-button" type="button" title="Share this view" aria-label="Copy link to this view" onClick={shareWorkspace}><ShareNetwork aria-hidden="true" /></button><button ref={pdfTriggerRef} className="button secondary worksheet-download-button" type="button" onClick={openPdfBuilder}><DownloadSimple aria-hidden="true" /> Download PDF</button></div></div>}</div>}
      {splitPrompt && splitParts && <div className="worksheet-unsaved-backdrop" role="presentation"><section ref={worksheetSplitDialogRef} className="worksheet-unsaved-dialog" role="dialog" aria-modal="true" aria-labelledby="worksheet-split-title" aria-describedby="worksheet-split-body"><p className="eyebrow">Too big for one set</p><h2 id="worksheet-split-title">Split into {splitParts.length} sets?</h2><p id="worksheet-split-body">This set has {pickedQuestions.length} questions, and a set holds up to {MAX_SET_QUESTIONS}. We&apos;ll save it as {splitParts.length} sets of {partSizesInWords(splitParts)}, keeping your order. The new {splitParts.length === 2 ? "one goes" : "ones go"} to My Worksheets.</p>{worksheetStatus && !worksheetSaving && <p role="alert">{worksheetStatus}</p>}<div className="worksheet-unsaved-actions"><button type="button" className="button primary" disabled={worksheetSaving || !worksheetName.trim()} onClick={() => void saveSplitSets()}>{worksheetSaving ? "Saving…" : `Split into ${splitParts.length} sets`}</button><button type="button" className="text-button" disabled={worksheetSaving} onClick={keepEditingAfterSplitPrompt}>Keep editing</button></div></section></div>}
      {pendingWorksheetAction && !splitPrompt && <div className="worksheet-unsaved-backdrop" role="presentation"><section ref={worksheetUnsavedDialogRef} className="worksheet-unsaved-dialog" role="dialog" aria-modal="true" aria-labelledby="worksheet-unsaved-title"><p className="eyebrow">Before you go</p><h2 id="worksheet-unsaved-title">Unsaved worksheet changes</h2><p>Save your changes before continuing, or discard them.</p>{worksheetStatus && !worksheetSaving && worksheetStatus !== "Changes saved." && <p role="alert">{worksheetStatus}</p>}{confirmDiscard && <p className="worksheet-discard-warning">Discard unsaved changes? This cannot be undone.</p>}<div className="worksheet-unsaved-actions"><button type="button" className="button primary" disabled={worksheetSaving || !worksheetName.trim() || !selectedIds.size} onClick={async () => { const action = pendingWorksheetAction; if (action) { setConfirmDiscard(false); if (await saveWorksheet()) finishWorksheetAction(action); else setFailedLeaveSave(true); } }}>{worksheetSaving ? "Saving…" : "Save changes"}</button><button type="button" className="button secondary" disabled={worksheetSaving} onClick={discardWorksheetChanges}>{confirmDiscard ? "Confirm discard" : "Discard changes"}</button><button type="button" className="text-button" disabled={worksheetSaving} onClick={() => { setPendingWorksheetAction(null); setFailedLeaveSave(false); setConfirmDiscard(false); }}>Keep editing</button></div></section></div>}
      {worksheetId && worksheetMode === "edit" && worksheetReady && !worksheetLoadFailed && <WorksheetEditCard title={worksheetName} ids={[...selectedIds]} content={pdfContent} adding={addingQuestions} busy={worksheetSaving} dirty={worksheetDirty} status={worksheetStatus} onTitle={setWorksheetName} onContent={setPdfContent} onMove={(id, direction) => setSelectedIds((current) => { const ids = [...current]; const index = ids.indexOf(id); const next = index + direction; if (index < 0 || next < 0 || next >= ids.length) return current; [ids[index], ids[next]] = [ids[next], ids[index]]; return new Set(ids); })} onRemove={(id) => setSelectedIds((current) => { const next = new Set(current); next.delete(id); return next; })} onAdd={() => { clearFilters(); setAddingQuestions(true); }} onDoneAdding={() => setAddingQuestions(false)} onSave={() => void saveWorksheet()} />}
      {worksheetId && worksheetLoadFailed && <div className="access-notice" role="alert" aria-label="Worksheet unavailable"><span>{worksheetStatus}</span><button className="button secondary" type="button" onClick={() => { setWorksheetStatus(""); setWorksheetLoadFailed(false); setWorksheetReady(false); }}>Retry loading worksheet</button></div>}
      {sharedSetView && <div className="worksheet-workspace"><div className="worksheet-workspace-heading"><div><h2>Shared question set</h2><span>Access depends on your bank plan. Free questions stay free.</span></div><a className="button secondary" href={`/banks/${bank}`}>Browse full bank</a></div></div>}
      {sharedSetView && (sharedError || (missingSharedCount > 0 && sharedLookup === "done")) && <div className="access-notice" role="alert">{sharedError || `${missingSharedCount} shared question${missingSharedCount === 1 ? " is" : "s are"} no longer available. The set cannot be shown in full.`}</div>}
      {sharedSetView && !sharedError && missingSharedCount > 0 && sharedLookup === "failed" && <div className="access-notice" role="alert"><span>This question set could not load.</span><button className="text-button" type="button" onClick={() => setSharedLookup("idle")}>Try again</button></div>}
      {(!savedWorksheetView || worksheetLoadFailed) && !sharedSetView && <div className="explorer-toolbar">
        <label className="search-field">
          <span className="sr-only">Search questions</span>
          <MagnifyingGlass aria-hidden="true" />
          <input value={search} onChange={(event) => { setListInteracted(true); setSearch(event.target.value); setVisible(EXPLORER_PAGE_SIZE); }} placeholder="Search questions, topics, or methods" aria-label="Search questions" />
        </label>
        {/* The layout follows the buttons shown, All included: two (Core | Extended) is the tier picker, three
            (All | Standard | Basic) the three-part segmented control, more the paper tabs. */}
        {routeConfig && <fieldset className={`course-route-picker${routeConfig.options.length > 2 ? " is-paper-tabs" : routeConfig.options.length + (routeConfig.showAll ? 1 : 0) === 2 ? " is-tier-picker" : " is-segmented"}${routeConfig.options.length > 3 ? " is-wrapping-tabs" : ""}`} role="radiogroup" aria-label={routeConfig.name}>
          <legend className="sr-only">{routeConfig.name}</legend>
          <div className="course-route-options" data-animate={routeAnimated ? "" : undefined}>
            {([
              // Core/Extended has no "All": students sit one tier. Accountancy lists its two routes first (allLast).
              ...(routeConfig.showAll && !routeConfig.allLast ? [["all", routeConfig.allLabel, routeConfig.allDetail]] : []),
              ...routeConfig.options.map((option) => [option.id, option.label, option.detail]),
              ...(routeConfig.showAll && routeConfig.allLast ? [["all", routeConfig.allLabel, routeConfig.allDetail]] : []),
            ] as Array<[CourseRouteSelection, string, string]>).map(([value, label, detail]) => <label key={value}>
              <input type="radio" name="course-route" value={value} checked={courseRoute === value} onChange={() => changeCourseRoute(value)} />
              <span title={detail}><strong>{label}</strong><small>{detail}</small></span>
            </label>)}
          </div>
        </fieldset>}
        <button ref={filterTriggerRef} className={`mobile-filter-button${activeCount ? " is-active" : ""}`} type="button" aria-haspopup="dialog" aria-expanded={filtersOpen} onClick={() => setFiltersOpen(true)}><Funnel weight="bold" aria-hidden="true" /> Filters{activeCount ? ` (${activeCount})` : ""}</button>
        <SortSelector value={sort} onChange={setSort} />
        {!worksheetId && <button ref={shareButtonRef} className="share-view-button toolbar-icon-button" type="button" title="Share this view" aria-label="Copy link to this view" onClick={shareWorkspace}><ShareNetwork aria-hidden="true" /></button>}
        {(!worksheetId || worksheetLoadFailed) && <button ref={pdfTriggerRef} className="save-pdf-button" type="button" aria-label={worksheetId ? "Download PDF" : selectionIsExplicit && selectedIds.size ? `Save PDF (${selectedIds.size} selected)` : "Save PDF"} onClick={openPdfBuilder}>{worksheetId ? <DownloadSimple aria-hidden="true" /> : <FilePlus aria-hidden="true" />}<span>{worksheetId ? "Download PDF" : "Save PDF"}</span>{!worksheetId && selectionIsExplicit && selectedIds.size > 0 && <span key={selectedIds.size} className="save-pdf-count" aria-hidden="true">{selectedIds.size}</span>}</button>}
      </div>}
      {savedWorksheet && <div className="worksheet-saved-notice" role="status"><Check aria-hidden="true" weight="bold" /><strong>{savedWorksheet.sets ? `Saved “${savedWorksheet.title}” as ${savedWorksheet.sets} sets in My Worksheets` : `Saved “${savedWorksheet.title}” to My Worksheets`}</strong><a href={savedWorksheet.href}>Open</a><IntentPrefetchLink href="/worksheets">My Worksheets</IntentPrefetchLink><button type="button" aria-label="Dismiss saved confirmation" onClick={() => setSavedWorksheet(null)}><X aria-hidden="true" /></button></div>}
      {shareStatus && <p className={`toolbar-status${shareStatus.startsWith("Couldn't") ? " is-error" : " is-success"}`} role="status">{shareStatus}</p>}


      {indexError && <div className="access-notice" role="alert"><span>{indexError}</span><button className="text-button" type="button" onClick={() => { setIndexError(""); setIndexLoaded(false); setIndexAttempt((attempt) => attempt + 1); }}>Retry question index</button></div>}
      {showsAssetRetry && <div className="access-notice" role="alert"><span>{assetError || "Some question images could not load."}</span><button className="text-button" type="button" onClick={retryQuestionAssets}>Retry images</button></div>}
      {studyError && <div className="access-notice" role="alert">{studyError}</div>}
      {unseenOnly && !studyKnown && (studyFailed
        ? <div className="access-notice" role="alert"><span>We couldn&apos;t load what you&apos;ve practised, so &ldquo;Not practised yet&rdquo; can&apos;t filter yet.</span><button className="text-button" type="button" onClick={() => { setStudyFailed(false); setStudyError(""); setStudyAttempt((attempt) => attempt + 1); }}>Retry</button></div>
        : <p className="sr-only" role="status">Loading what you&apos;ve practised</p>)}
      {/* One fixed slot: the visitor and member versions are stacked, so the strip keeps its height while access
          resolves and the cards below never move (bank CLS, 2026-12-01). Only the active version is visible. */}
      <div className="free-value-strip">
        <div className={`free-value-variant${!resolvedAccess.bankAccess && nudgesActive && yearFacts ? " is-upgrade" : ""}`} aria-hidden={resolvedAccess.bankAccess || undefined} data-active={!resolvedAccess.bankAccess}><p>{nudgesActive && yearFacts ? (effectiveFreeOnly ? <><strong>You’re practising {yearFacts.freeLabel} papers.</strong> <span>The {yearFacts.newerPaidLabel} papers, including {yearFacts.latestYear}, need a plan.</span></> : <strong>Locked questions include the {yearFacts.newerPaidLabel} papers.</strong>) : <><strong>{sharedSetView ? "Free questions in this set are open." : effectiveFreeOnly ? "Free exam years are open." : "You’re browsing the full bank."}</strong> <span>{sharedSetView ? "Questions outside your plan stay locked; signing in unlocks every free question in the set." : effectiveFreeOnly ? "Practise now, or clear the Free questions only filter to preview the rest." : "Locked questions show what a paid bank plan unlocks."}</span></>}</p>{nudgesActive ? <IntentPrefetchLink ref={topNoteViewRef} className="free-value-link" href={upgradeLink("top_note")} onClick={() => trackUpgrade("click", nudgeBank, "top_note")}>Unlock from {UPGRADE_PRICE_LABEL}<span aria-hidden="true"> →</span></IntentPrefetchLink> : <IntentPrefetchLink className="free-value-link" href={plansHref}>{PLANS_LABEL}<span aria-hidden="true"> →</span></IntentPrefetchLink>}</div>
        <div className="free-value-variant is-member" aria-hidden={!resolvedAccess.bankAccess || undefined} data-active={resolvedAccess.bankAccess}><p>{resolvedAccess.canExportPdf || !resolvedAccess.bankAccess ? <><strong>Your plan includes every {bankShortName} question.</strong> <span>Pick any of them for a printable paper.</span></> : <><strong>Every {bankShortName} question is open for now.</strong> <span>PDFs come with your plan.</span></>}</p>{resolvedAccess.canExportPdf && bank ? <IntentPrefetchLink className="free-value-link" href={buildPaperPath(bank)} tabIndex={resolvedAccess.bankAccess ? undefined : -1}>Build a paper<span aria-hidden="true"> →</span></IntentPrefetchLink> : null}</div>
      </div>

      <div className="explorer-layout">
        {filtersOpen && <button className="filter-backdrop" type="button" tabIndex={-1} aria-hidden="true" onClick={() => setFiltersOpen(false)} />}
        <aside ref={filterDialogRef} className={`filter-sidebar ${filtersOpen ? "is-open" : ""}`} role={filtersOpen ? "dialog" : undefined} aria-modal={filtersOpen ? true : undefined} aria-labelledby={filtersOpen ? "filter-sidebar-title" : undefined} aria-label={filtersOpen ? undefined : "Question filters"}>
          <div className="filter-sidebar-heading"><strong id="filter-sidebar-title">Filters</strong><button className="filter-close" type="button" aria-label="Close filters" onClick={() => setFiltersOpen(false)}><X /></button></div>
          <FilterSearch bank={bank} topics={options.topics} subtopics={searchSubtopics} earlier={searchEarlierSubtopics} years={options.years} selected={searchSelected} onToggle={toggle} questions={topicSourceQuestions}>
          {!resolvedAccess.bankAccess && bankHasFreeTier && <div className="filter-group" role="group" aria-labelledby="filter-access"><h3 id="filter-access">Access</h3><div className="filter-options"><label><input aria-label="Free questions only" type="checkbox" checked={effectiveFreeOnly} onChange={() => { setFreeOnly((current) => !current); restartResults(); }} /><span>Free questions only</span></label></div></div>}
          {/* Always in the sidebar, so it never pops in under the reader; it waits for the account before it answers a click. */}
          <div className="filter-group" role="group" aria-labelledby="filter-study"><h3 id="filter-study">Study</h3><div className="filter-options"><label><input aria-label="Saved questions only" type="checkbox" checked={savedOnly} disabled={bootstrapPending && !resolvedAccess.authenticated} onChange={() => { if (!resolvedAccess.authenticated) { openSigninPrompt({ reason: "saved-filter" }); return; } setSavedOnly((current) => !current); restartResults(); }} /><span>Saved questions only</span></label>{resolvedAccess.authenticated && <label><input aria-label="Not practised yet" type="checkbox" checked={unseenOnly} onChange={() => { if (!unseenOnly) setSeenAtLoad(new Set(attemptedIds)); setUnseenOnly((current) => !current); restartResults(); }} /><span>Not practised yet</span></label>}{resolvedAccess.authenticated && results && <label><input aria-label="To retry" type="checkbox" checked={retryOnly} onChange={() => { if (!retryOnly) setRetryAtLoad(new Set(Object.keys(results).filter((id) => needsRetry(results[id])))); setRetryOnly((current) => !current); restartResults(); }} /><span>To retry</span></label>}</div></div>
          <FilterGroup label="Topics" filterKey="topics" values={options.topics} selected={filters.topics ?? []} onToggle={toggle} progress={topicCounts} />
          {!!filters.topics?.length && <div className="filter-group filter-partial"><div className="filter-options"><label><input type="checkbox" checked={partialTopics} onChange={() => { setPartialTopics((current) => !current); restartResults(); }} /><span>Include questions that partly cover a topic</span></label></div></div>}
          <FilterGroup label="Subtopics" filterKey="subtopics" values={visibleSubtopics} selected={filters.subtopics ?? []} onToggle={toggle} bank={bank} empty={emptySubtopicSet} emptyNote={filters.years?.length ? "Greyed out: no questions in the years you picked." : "Greyed out: no questions with your other filters."} />
          <FilterGroup label="Earlier syllabus" caption={earlierYears ? `${earlierYears} papers` : undefined} note={earlierRenamed ? `Renamed in ${earlierRenamed}. The same skills are in the subtopics above.` : undefined} filterKey="subtopics" values={earlierSubtopics} selected={filters.subtopics ?? []} onToggle={toggle} bank={bank} empty={emptySubtopicSet} emptyNote={filters.years?.length ? "Greyed out: no questions in the years you picked." : "Greyed out: no questions with your other filters."}
            hint={(value) => {
              // Only under the old names a student has ticked; the group note covers the rest.
              if (!(filters.subtopics ?? []).includes(value)) return null;
              const mapping = earlierMappingFor(bank, value);
              const names = currentNamesFor([value]);
              if (names.length) return <>Now called:{names.map((name) => swapWorks([value], [name])
                ? <button key={name} type="button" className="text-button filter-hint-link" onClick={() => swapToCurrentNames([value], [name])}>{formatPublicLabel(name)}</button>
                : <span key={name} className="filter-hint-name">{formatPublicLabel(name)}</span>)}</>;
              return mapping === "removed" ? "Not in the current syllabus" : null;
            }} />
          {earlierAllEmpty && <p className="filter-note">{earlierRenamed ? `Older subtopic names${earlierYears ? ` (${earlierYears} papers)` : ""} are hidden for the years you picked. The same skills are in the subtopics above.` : `Earlier-syllabus subtopics${earlierYears ? ` (${earlierYears} papers)` : ""} are hidden for the years you picked.`}</p>}
          {!filters.topics?.length && subtopicGroups.all.length > 0 && <button className="text-button subtopic-more" type="button" aria-expanded={showAllSubtopics} onClick={() => setShowAllSubtopics((show) => !show)}>{showAllSubtopics ? "Hide subtopics" : "Show all subtopics"}</button>}
          {!cleanMaths && !!filters.topics?.length && hasOtherSubtopics && <button className="text-button subtopic-more" aria-expanded={showAllSubtopics} onClick={() => setShowAllSubtopics((show) => !show)}>{showAllSubtopics ? "Hide other subtopics" : "Show other subtopics"}</button>}
          <FilterGroup label="Years" filterKey="years" values={options.years} selected={filters.years ?? []} onToggle={toggle} free={freeYearTags} />
          {/* A one-paper CBSE subject has nothing to filter by paper. */}
          {!hidePaperFilter && !(board === "cbse" && options.papers.length <= 1) && <FilterGroup label="Papers" filterKey="papers" values={options.papers} selected={filters.papers ?? []} onToggle={toggle} />}
          <button className="more-filters-button" type="button" aria-expanded={showMoreFilters} onClick={() => setShowMoreFilters((show) => !show)}><Funnel aria-hidden="true" /> {showMoreFilters ? "Fewer filters" : "More filters"}</button>
          <div className={`secondary-filters${showMoreFilters ? " is-open" : ""}`} aria-hidden={!showMoreFilters} inert={showMoreFilters ? undefined : true}>
            <div className="secondary-filters-inner">
              <FilterGroup label="Sessions" filterKey="sessions" values={options.sessions} selected={filters.sessions ?? []} onToggle={toggle} />
              {isCambridge && <FilterGroup label="Components" filterKey="components" values={options.components} selected={filters.components ?? []} onToggle={toggle} />}
              {isCambridge && <FilterGroup label={zoneLabel} filterKey="zones" values={options.zones} selected={filters.zones ?? []} onToggle={toggle} />}
              {calculatorFilter && <FilterGroup label="Calculator" filterKey="calculator" values={["calculator", "non-calculator"]} selected={filters.calculator ?? []} onToggle={toggle} />}
              {options.granularLabels.length > 0 && <FilterGroup label="Granular labels" filterKey="granularLabels" values={options.granularLabels} selected={filters.granularLabels ?? []} onToggle={toggle} />}
              {bank === "ib-economics-hl" || bank === "ib-economics-sl" ? <>
                {options.officialCodeRefs.length > 0 && <FilterGroup label="Official units / codes" filterKey="officialCodeRefs" values={options.officialCodeRefs} selected={filters.officialCodeRefs ?? []} onToggle={toggle} />}
                {options.retrievalFacets.length > 0 && <FilterGroup label="Retrieval facets" filterKey="retrievalFacets" values={options.retrievalFacets} selected={filters.retrievalFacets ?? []} onToggle={toggle} />}
              </> : null}
              {bank === "ib-hl" && <FilterGroup label="Course era" filterKey="courseEras" values={options.courseEras} selected={filters.courseEras ?? []} onToggle={toggle} />}
              {bank === "ib-hl" && <FilterGroup label="Paper 3 option" filterKey="options" values={options.options} selected={filters.options ?? []} onToggle={toggle} />}
              {!isCambridge && <FilterGroup label={zoneLabel} filterKey="zones" values={options.zones} selected={filters.zones ?? []} onToggle={toggle} />}
            </div>
          </div>
          </FilterSearch>
        </aside>

        <div className={`explorer-results${setViewPending ? " is-set-pending" : ""}`} inert={filtersOpen || undefined}>
          <div ref={resultsHeadingRef} className="results-heading" tabIndex={-1}>
            <div><strong key={resultQuestions.length} className="results-count">{resultQuestions.length.toLocaleString("en-US")} {savedWorksheetView ? "saved " : !sharedSetView && effectiveFreeOnly ? "free " : ""}{resultQuestions.length === 1 ? "question" : "questions"}</strong>{selectionIsExplicit && !savedWorksheetView && !sharedSetView && <span>{selectedIds.size} selected for PDF</span>}</div>
            <div>{selectionIsExplicit && !worksheetId && !sharedSetView && <button className="text-button" onClick={() => { setSelectionIsExplicit(false); setSelectedIds(new Set()); }}>Clear selection</button>}{!savedWorksheetView && !sharedSetView && (search || activeCount > 0 || (courseRoute !== "all" && !routeConfig?.remember)) && <button className="text-button" onClick={clearFilters}>Clear filters</button>}</div>
          </div>
          {nudgesActive && <p className="sr-only" role="status">{milestoneQuestionId ? "10 practised. Nice. Unlock the newer papers from a plan." : ""}</p>}
          {!savedWorksheetView && !sharedSetView && activeCount > 0 && <div className="active-filters">
            {effectiveFreeOnly && <button aria-label="Remove free questions only filter" onClick={() => setFreeOnly(false)}>Free only <X /></button>}
            {savedOnly && <button aria-label="Remove saved questions only filter" onClick={() => setSavedOnly(false)}>Saved only <X /></button>}
            {unseenOnly && <button aria-label="Remove not practised yet filter" onClick={() => setUnseenOnly(false)}>Not practised yet <X /></button>}
            {retryOnly && <button aria-label="Remove to retry filter" onClick={() => setRetryOnly(false)}>To retry <X /></button>}
            {Object.entries(filters).flatMap(([key, values]) => (values ?? []).map((value) => <button key={`${key}-${value}`} onClick={() => toggle(key as MultiKey, value)}>{key === "officialItems" ? `Syllabus ${value}` : formatPublicLabel(bank === "igcse" || bank === "igcse-additional" ? formatMathsPickerLabel(bank, value) : value)} <X /></button>))}
          </div>}
          {!savedWorksheetView && !sharedSetView && <TopicFrequencyFallback bank={bank ?? ""} sentence={topicFrequency} cardShown={Boolean(topicNotes && notesCard && resultQuestions.length > 0)} />}
          {!savedWorksheetView && !sharedSetView && topicNotes && notesCard && resultQuestions.length > 0 && <NotesTopicCard key={topicNotes.key} bank={bank ?? ""} tone={notesTone} view={topicNotes} courseHref={notesCard.courseHref} sentViews={sentUpgradeViews} onClosed={() => resultsHeadingRef.current?.focus()} frequency={topicFrequency && <TopicFrequencyLine sentence={topicFrequency} />} />}
          <div className="question-list" ref={questionListRef}>
            {shownQuestions.map((question, index) => {
              const unlocked = resolvedAccess.bankAccess || isPreviewQuestion(question.bankSlug, question.id);
              const questionAsset = signedAssets.get(signedAssetKey(question.id, "question"));
              const answerAsset = signedAssets.get(signedAssetKey(question.id, "answer"));
              return <Fragment key={question.id}><QuestionCard question={question} notesLink={notesLinkFor(notesLinks, question)} notesLesson={notesCardLesson(notesCard, notesLinkFor(notesLinks, question)?.href)} notesTone={notesTone} sentViews={sentUpgradeViews} fullPaperHref={fullPaperQuestionHref(fullPaperHrefs, question.id, question.number)} unlocked={unlocked} authenticated={resolvedAccess.authenticated} localPreview={localPreview} scopeIsCurrent={scopeIsCurrent} freeAnswer={!localPreview && isPreviewQuestion(question.bankSlug, question.id)} priority={index === 0} questionAsset={isSignedAssetFresh(questionAsset, assetEpoch) ? questionAsset : undefined} answerAsset={isSignedAssetFresh(answerAsset, assetEpoch) ? answerAsset : undefined} onQuestionAssetError={() => markQuestionAssetFailed(question.id, questionAsset)} onAnswerAssetError={() => markAnswerAssetFailed(question.id, answerAsset)} onAnswerAsset={(asset) => {
                if (!scopeIsCurrent()) return;
                setSignedAssets((current) => new Map(current).set(signedAssetKey(question.id, "answer"), asset));
                if (asset.details) setCatalogQuestions((current) => current.map((item) => item.id === question.id ? mergeQuestionRichDetails(item, asset.details!) : item));
              }} selected={selectedIds.has(question.id)} selectable={!savedWorksheetView && !sharedSetView} onSelect={() => toggleQuestion(question.id)} saved={savedIds.has(question.id)} attempted={attemptedIds.has(question.id)} result={results?.[question.id]} grading={gradingIds.has(question.id)} onGrade={results || !resolvedAccess.authenticated ? (grade) => void gradeQuestion(question.id, grade) : undefined} onToggleSaved={() => { if (bootstrapPending) return; if (resolvedAccess.authenticated) void toggleSaved(question.id); else openSigninPrompt({ reason: "save", questionId: question.id }); }} onAttempt={() => recordAttempt(question.id)} onReveal={() => recordReveal(question.id)} locked={nudgesActive ? { title: `${question.year} paper · on any plan`, body: indexLoaded ? `Unlock ${paidCount.toLocaleString("en-US")} more ${bankShortName} questions with mark schemes and PDFs.` : `Unlock every ${bankShortName} question with mark schemes and PDFs.`, href: upgradeLink("locked_card"), onClick: () => trackUpgrade("click", nudgeBank, "locked_card") } : undefined} />{nudgesActive && milestoneQuestionId === question.id && <PracticeMilestone bank={nudgeBank} facts={yearFacts} href={upgradeLink("practice_milestone")} onDismiss={() => setMilestoneQuestionId("")} />}{renderFeedSlot(index + 1, index === shownQuestions.length - 1)}</Fragment>;
            })}
            {guestPrompts && signupBarQuestionId && shownQuestions.some((question) => question.id === signupBarQuestionId) && !signinPrompt && <GuestSignupBar bank={nudgeBank} bankName={bankShortName} bankFreeCount={bankFreeCount} {...authHrefsAt(signupBarQuestionId)} onDismiss={dismissSignupBar} />}
          </div>
          {!savedWorksheetView && !sharedSetView && filtered.length === 0 && (otherTierFallback
            ? <div className="empty-state">{otherTierFallback.narrowed || !effectiveFreeOnly
              ? <><strong>No {otherTierFallback.from} questions match.</strong><span>{otherTierFallback.count.toLocaleString("en-US")} {otherTierFallback.to} {otherTierFallback.count === 1 ? "question does" : "questions do"}.</span></>
              : <><strong>No free {otherTierFallback.from} questions here yet.</strong><span>The free years are {otherTierFallback.to} papers.</span></>}
              <button type="button" className="text-button" onClick={() => changeCourseRoute(otherTierFallback.id, { remember: false })}>Show {effectiveFreeOnly ? "free " : ""}{otherTierFallback.to} questions</button></div>
            : partialTopicFallback
              ? <div className="empty-state"><strong>No questions are mainly on {filters.topics!.length === 1 ? filters.topics![0] : "these topics"}.</strong><span>{partialTopicFallback.toLocaleString("en-US")} {partialTopicFallback === 1 ? "question partly covers" : "questions partly cover"} {filters.topics!.length === 1 ? "it" : "them"}.</span>
                <button type="button" className="text-button" onClick={() => { setPartialTopics(true); restartResults(); }}>Show {partialTopicFallback === 1 ? "it" : "them"}</button></div>
              : effectiveFreeOnly && matching.length > 0
                // The commonest dead end (question_list_empty, 2026-12-01): the filters match questions, just none in the free years.
                ? <div className="empty-state"><strong>No free questions match these filters.</strong><span>{matching.length.toLocaleString("en-US")} {matching.length === 1 ? "question outside the free years matches" : "questions outside the free years match"}{nudgesActive ? <>, in a plan from {UPGRADE_PRICE_MONTH}</> : null}.</span>
                  <div className="empty-state-actions">{nudgesActive && <IntentPrefetchLink ref={emptyResultsViewRef} className="button primary" href={upgradeLink("empty_results")} onClick={() => trackUpgrade("click", nudgeBank, "empty_results")}>Unlock {matching.length === 1 ? "it" : "them"}</IntentPrefetchLink>}
                  <button type="button" className="text-button" onClick={() => { setFreeOnly(false); restartResults(); }}>{nudgesActive ? "Preview" : "Show"} {matching.length === 1 ? "it" : "them"}</button></div></div>
                : emptyPickedSubtopics.length
                  ? <div className="empty-state"><strong>No questions match that combination.</strong><span>{listInWords(emptyPickedSubtopics.map((value) => `“${formatPublicLabel(bank === "igcse" || bank === "igcse-additional" ? formatMathsPickerLabel(bank, value) : value)}”`))} {emptyPickedCurrentNames.length && earlierRenamed
                      ? <>{emptyPickedSubtopics.length === 1 ? "is a" : "are"} {earlierYears ?? "earlier"} {emptyPickedSubtopics.length === 1 ? "name" : "names"}. From {earlierRenamed}, the same skills are under {listInWords(emptyPickedCurrentNames.map((name) => `“${formatPublicLabel(name)}”`))}.</>
                      : <>{emptyPickedSubtopics.length === 1 ? "has" : "have"} no questions {filters.years?.length ? "in the years you picked" : "with your other filters"}{emptyPickedEarlier ? `: ${emptyPickedSubtopics.length === 1 ? "it's" : "they're"} from the earlier syllabus${earlierYears ? ` (${earlierYears} papers)` : ""}` : ""}.</>}</span>
                    <div className="empty-state-actions">{canSwapPicked && earlierRenamed
                      ? <><button type="button" className="button primary" onClick={() => swapToCurrentNames(emptyPickedSubtopics, swapNames)}>Use the current names</button><button type="button" className="text-button" onClick={() => { for (const value of emptyPickedSubtopics) toggle("subtopics", value); }}>Remove {emptyPickedSubtopics.length === 1 ? "it" : "them"}</button></>
                      : <button type="button" className="button primary" onClick={() => { for (const value of emptyPickedSubtopics) toggle("subtopics", value); }}>Remove {emptyPickedSubtopics.length === 1 ? "it" : "them"}</button>}
                    <button type="button" className="text-button" onClick={clearFilters}>Clear filters</button></div></div>
                  : <div className="empty-state"><strong>No questions match that combination.</strong><span>Clear a filter and try again.</span>
                  {(search || activeCount > 0) && <button type="button" className="text-button" onClick={clearFilters}>Clear filters</button>}</div>)}
          {!savedWorksheetView && !sharedError && !missingSharedCount && freeGate.active && bankSlug && <FreeQuestionSignupGate bankSlug={bankSlug} sentViews={sentUpgradeViews} bankFreeCount={bankFreeCount} bankName={bankShortName} remainingCount={freeGate.remainingCount} {...authHrefsAt(gateResumeId, { freeList: true })} plansHref={upgradeLink("signup_gate")} plansLine={yearFacts ? `Want ${yearFacts.newerPaidLabel} too? Plans start at ${UPGRADE_PRICE_MONTH}.` : `Want every year? Plans start at ${UPGRADE_PRICE_MONTH}.`} />}
          {!savedWorksheetView && !sharedSetView && !freeGate.active && visible < filtered.length && <button className="load-more" onPointerEnter={prefetchNextPage} onFocus={prefetchNextPage} onTouchStart={prefetchNextPage} onClick={() => { setVisible((count) => count + EXPLORER_PAGE_SIZE); trackProductEvent("question_list_more", { bank: bank ?? "unknown", shown: Math.min(visible + EXPLORER_PAGE_SIZE, filtered.length) }); }}>Show 24 more questions</button>}
        </div>
      </div>

      {pdfOpen && <div className="pdf-backdrop" role="presentation"><section ref={pdfDialogRef} className={`pdf-dialog${worksheetId ? "" : " is-save"}`} role="dialog" aria-modal="true" aria-labelledby="pdf-title"><button className="pdf-close" aria-label="Close PDF options" onClick={() => setPdfOpen(false)}><X /></button>
        {worksheetId ? <>
          <p className="eyebrow">Worksheet builder</p>
          <h2 id="pdf-title">Download {exportQuestions.length.toLocaleString("en-US")} {exportQuestions.length === 1 ? "question" : "questions"}</h2>
          <p>Only the questions in this worksheet are included.</p>
          <div className="pdf-options">{(["questions", "answers", "both"] as PdfContent[]).map((value) => <label key={value}><input type="radio" name="pdf-content" checked={pdfContent === value} onChange={() => setPdfContent(value)} /> {value === "both" ? "Questions and answers" : value[0].toUpperCase() + value.slice(1)}</label>)}</div>
          <div className="worksheet-actions only-download"><button ref={pdfBuildButtonRef} className="button secondary pdf-download" disabled={!exportQuestions.length || (pdfStatusKind === "progress" && Boolean(pdfStatus))} onClick={requestDownload}><DownloadSimple /> {pdfStatusKind === "success" ? "PDF downloaded" : "Download PDF"}</button></div>
          {placementPromptOpen && pdfContent === "both" && <AnswerPlacementPrompt onChoose={(placement) => void handleDownload(placement)} />}
          {largeExportPlacement && <LargeExportConfirm count={exportQuestions.length} onConfirm={() => void handleDownload(largeExportPlacement, true)} onCancel={() => setLargeExportPlacement(null)} />}
          {worksheetStatus && <p role={worksheetLoadFailed || worksheetStatus.includes("could not") || worksheetStatus.includes("required") || worksheetStatus.includes("unavailable") ? "alert" : "status"}>{worksheetStatus}</p>}
          {worksheetLoadFailed && <button type="button" onClick={() => { setWorksheetStatus(""); setWorksheetLoadFailed(false); setWorksheetReady(false); }}>Retry loading worksheet</button>}
          {worksheetDirty && <small>Unsaved worksheet changes</small>}
          {pdfStatus && <small ref={pdfStatusRef} role="status" aria-live="polite" className={pdfStatusKind === "progress" || pdfStatusKind === "cancelled" ? "" : pdfStatusKind === "error" ? "is-error" : "is-success"}>{pdfStatus}</small>} {pdfStatusKind === "progress" && pdfStatus && <button type="button" className="text-button pdf-cancel" onClick={cancelDownload}>Cancel download</button>}
        </> : <>
          <p className="eyebrow">Save PDF</p>
          <h2 id="pdf-title">{splitParts ? `Save ${pickedQuestions.length.toLocaleString("en-US")} questions as ${splitParts.length} sets` : <>Save {exportQuestions.length.toLocaleString("en-US")} {exportQuestions.length === 1 ? "question" : "questions"} as a PDF</>}</h2>
          <p>{splitParts ? `A set holds up to ${MAX_SET_QUESTIONS} questions, so we'll split these into ${splitParts.length} sets of ${partSizesInWords(splitParts)}, keeping your order.` : selectionIsExplicit ? "Using your selected questions." : filtered.length > MAX_PDF_QUESTIONS ? `PDFs are limited to ${MAX_PDF_QUESTIONS} questions. Narrow your filters or select questions.` : "Nothing selected, so this uses every current result."}</p>
          <label className="worksheet-name-field">Name<input aria-label="PDF name" maxLength={80} value={worksheetName} onChange={(event) => { nameTypedRef.current = true; setWorksheetName(event.target.value); }} placeholder="e.g. Algebra revision" /></label>
          <div className="pdf-options">{(["questions", "answers", "both"] as PdfContent[]).map((value) => <label key={value}><input type="radio" name="pdf-content" checked={pdfContent === value} onChange={() => setPdfContent(value)} /> {value === "both" ? "Questions and answers" : value[0].toUpperCase() + value.slice(1)}</label>)}</div>
          <div className={`worksheet-actions only-save${splitParts ? " is-split" : ""}`}><button type="button" className="button primary" disabled={!resolvedAccess.canExportPdf || !worksheetReady || worksheetLoading || worksheetSaving || !exportQuestions.length || !worksheetName.trim()} onClick={saveWorksheet}>{worksheetSaving ? "Saving…" : splitParts ? `Save ${splitParts.length} sets` : "Save PDF"}</button>{!splitParts && <button ref={pdfBuildButtonRef} type="button" className="pdf-direct-download" aria-label="Download PDF without saving" title="Download PDF" disabled={!resolvedAccess.canExportPdf || !exportQuestions.length || (pdfStatusKind === "progress" && Boolean(pdfStatus))} onClick={requestDownload}><DownloadSimple aria-hidden="true" weight="bold" /></button>}</div>
          {placementPromptOpen && pdfContent === "both" && <AnswerPlacementPrompt onChoose={(placement) => void handleDownload(placement)} />}
          {largeExportPlacement && <LargeExportConfirm count={exportQuestions.length} onConfirm={() => void handleDownload(largeExportPlacement, true)} onCancel={() => setLargeExportPlacement(null)} />}
          {pdfStatus ? <small ref={pdfStatusRef} role="status" aria-live="polite" className={pdfStatusKind === "progress" || pdfStatusKind === "cancelled" ? "" : pdfStatusKind === "error" ? "is-error" : "is-success"}>{pdfStatus}</small> : <small className="pdf-save-note">{splitParts ? "Each set gets its own PDF in My Worksheets." : "Saved to My Worksheets."}</small>} {pdfStatusKind === "progress" && pdfStatus && <button type="button" className="text-button pdf-cancel" onClick={cancelDownload}>Cancel download</button>}
          {worksheetStatus && <p role={worksheetStatus.endsWith("…") ? "status" : "alert"}>{worksheetStatus}</p>}
        </>}
      </section></div>}
      {signinPrompt && <div className="pdf-backdrop" role="presentation" onClick={(event) => { if (event.target === event.currentTarget) setSigninPrompt(null); }}><section ref={signinPromptRef} className="pdf-dialog access-upgrade-dialog" role="dialog" aria-modal="true" aria-labelledby="signin-prompt-title"><button className="pdf-close" aria-label="Close" onClick={() => setSigninPrompt(null)}><X /></button><span className="access-upgrade-icon"><BookmarkSimple aria-hidden="true" weight="bold" /></span><h2 id="signin-prompt-title">{signinPrompt.reason === "save" ? "Save this question" : signinPrompt.reason === "grade" ? "Track your results" : "Your saved questions"}</h2><p>{signinPrompt.reason === "grade" ? "Create a free account to see what you got right and retry the rest." : "Create a free account to save questions and come back to them anytime."}</p><IntentPrefetchLink className="button primary" href={`/login?mode=sign-up&next=${encodeURIComponent(promptReturnPath)}`} onClick={() => trackProductEvent("study_signin_prompt_click", { bank: bank ?? "unknown", reason: signinPrompt.reason, action: "sign_up" })}>Create free account</IntentPrefetchLink><p className="signin-prompt-alt">Have an account? <IntentPrefetchLink href={`/login?next=${encodeURIComponent(promptReturnPath)}`} onClick={() => trackProductEvent("study_signin_prompt_click", { bank: bank ?? "unknown", reason: signinPrompt.reason, action: "sign_in" })}>Sign in</IntentPrefetchLink></p></section></div>}
      {pdfUpgradeOpen && <div className="pdf-backdrop" role="presentation"><section ref={pdfUpgradeDialogRef} className="pdf-dialog access-upgrade-dialog" role="dialog" aria-modal="true" aria-labelledby="pdf-upgrade-title"><button className="pdf-close" aria-label="Close PDF access message" onClick={() => setPdfUpgradeOpen(false)}><X /></button><span className="access-upgrade-icon"><DownloadSimple aria-hidden="true" weight="bold" /></span><h2 id="pdf-upgrade-title">Saving PDFs needs paid access</h2><p>Save and download PDFs with paid access to this question bank.</p>{pdfQuote && <Testimonial testimonial={pdfQuote} variant="inline" signedOutOnly />}<IntentPrefetchLink className="button primary" href={upgradeLink("pdf_dialog")} onClick={() => { if (bank) trackUpgrade("click", bank, "pdf_dialog"); }}>{PLANS_LABEL}</IntentPrefetchLink></section></div>}
      {hasPeriodicTable(bank) && <PeriodicTableButton variant="floating" source="bank" />}
      {/* The sheet follows the eras of the questions listed: 2020-21 only, 2022+ only, or both, labelled. */}
      <FormulaListButton bank={bank} years={resultYears} variant="floating" source="bank" />
    </section>
  );
}

function FilterGroup({ label, caption, note, hint, filterKey, values, selected, onToggle, bank, progress, empty, emptyNote, free }: { label: string; /** Small text after the heading, e.g. "2017–2020 papers". */ caption?: string; /** One line under the heading. */ note?: string; /** A line under one value, e.g. the current names of an earlier-syllabus subtopic. */ hint?: (value: string) => ReactNode; filterKey: MultiKey; values: string[]; selected: string[]; onToggle: (key: MultiKey, value: string) => void; bank?: string; /** Practised / total per value (topics, signed in). */ progress?: Readonly<Record<string, TopicProgress>>; /** Values no question matches under the other filters: greyed out and not pickable unless already picked. */ empty?: ReadonlySet<string>; emptyNote?: string; /** Values with free questions: a small "Free" tag (only passed to students without this bank). */ free?: ReadonlySet<string> }) {
  const progressId = useId();
  if (!values.length) return null;
  const headingId = label === "Earlier syllabus" ? `filter-${filterKey}-earlier` : `filter-${filterKey}`;
  const noteId = `${headingId}-empty-note`;
  const hasEmpty = Boolean(empty && values.some((value) => empty.has(value)));
  return <div className="filter-group" role="group" aria-labelledby={headingId}><h3 id={headingId}>{label}{caption && <span className="filter-caption"> · {caption}</span>}</h3>{note && <p className="filter-group-note">{note}</p>}<div className="filter-options">{values.map((value, index) => { const publicLabel = formatPublicLabel(bank === "igcse" || bank === "igcse-additional" ? formatMathsPickerLabel(bank, value) : value); const row = progress?.[value]; const ringId = row && row.done > 0 && row.total > 0 ? `${progressId}-${index}` : undefined; const isEmpty = Boolean(empty?.has(value)); const checked = selected.includes(value); return <Fragment key={value}><label className={isEmpty ? "is-empty" : undefined}><input aria-label={`${label}: ${publicLabel}`} aria-describedby={[ringId, isEmpty && emptyNote ? noteId : undefined].filter(Boolean).join(" ") || undefined} type="checkbox" checked={checked} disabled={isEmpty && !checked} onChange={() => onToggle(filterKey, value)} /><span>{publicLabel}</span>{free?.has(value) && <span className="filter-free-tag">Free</span>}{row && ringId && <TopicRing done={row.done} total={row.total} id={ringId} />}</label>{(() => { const line = hint?.(value); return line ? <p key={`${value}-hint`} className="filter-hint">{line}</p> : null; })()}</Fragment>; })}</div>{hasEmpty && emptyNote && <p className="filter-note" id={noteId}>{emptyNote}</p>}</div>;
}

/** "a", "a and b", "a, b and c". */
function listInWords(items: readonly string[]): string {
  return items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}

/** Resolves once every image is decoded (failures included), or after `timeoutMs`. */
/** Median rendered mark-scheme crop shape (46,561 crops, 2026-12-09): the answer's loading box. */
const TYPICAL_MARK_SCHEME_BOX: [number, number] = [900, 400];
/** One-mark answers (every multiple-choice letter, and short mark-scheme lines): a short box. */
const ONE_MARK_ANSWER_BOX: [number, number] = [900, 110];
/** A short explanation's height at panel width: its loading box. */
const TYPICAL_EXPLANATION_BOX: [number, number] = [900, 260];

function decodeImages(urls: readonly string[], timeoutMs = 1500): Promise<void> {
  if (!urls.length || typeof window === "undefined") return Promise.resolve();
  const decoded = Promise.all(urls.map((url) => {
    const image = new window.Image();
    image.src = url;
    return typeof image.decode === "function" ? image.decode().catch(() => {}) : undefined;
  }));
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([decoded, new Promise<void>((resolve) => { timer = setTimeout(resolve, timeoutMs); })])
    .then(() => clearTimeout(timer));
}

/**
 * Lesson for a question's first tagged syllabus item that has one, else its first AA subtopic group that has one,
 * else its first official section code that has one (IGCSE 0580); undefined without notes or while the course is hidden.
 */
function QuestionCard({ question, notesLink, notesLesson, notesTone, sentViews, fullPaperHref, unlocked, authenticated, localPreview, scopeIsCurrent, freeAnswer, priority = false, questionAsset, answerAsset, onQuestionAssetError, onAnswerAssetError, onAnswerAsset, selected, selectable, onSelect, saved, attempted, result, grading, onGrade, onToggleSaved, onAttempt, onReveal, locked }: {
  question: UnifiedQuestion;
  notesLink?: { href: string; label: string };
  notesLesson?: NotesCardLesson;
  notesTone?: CourseTone;
  sentViews?: Set<string>;
  fullPaperHref?: string;
  unlocked: boolean;
  authenticated: boolean;
  localPreview: boolean;
  freeAnswer: boolean;
  scopeIsCurrent: () => boolean;
  priority?: boolean;
  questionAsset?: SignedAsset;
  answerAsset?: SignedAsset;
  onQuestionAssetError: () => void;
  onAnswerAssetError: () => void;
  onAnswerAsset: (asset: SignedAsset) => void;
  selected: boolean;
  selectable: boolean;
  onSelect: () => void;
  saved: boolean;
  attempted: boolean;
  /** The latest result; onGrade is absent when results can't be read (grading then hides). */
  result?: QuestionResult;
  grading?: boolean;
  onGrade?: (grade: Grade) => void;
  onToggleSaved: () => void;
  onAttempt: () => void;
  onReveal: () => void;
  locked?: { title: string; body: string; href: string; onClick: () => void };
}) {
  const [answerOpen, setAnswerOpen] = useState(false);
  // The enlarged question: the width it has on the page when opened, so the zoom % is relative to it.
  const [zoom, setZoom] = useState<{ pageWidth: number; startPage: number } | null>(null);
  const questionImagesRef = useRef<HTMLDivElement>(null);
  const openZoom = (via: "icon" | "image", startPage = 0) => {
    if (!questionAsset) return;
    trackProductEvent("question_image_zoom", { bank: question.bankSlug, question_id: question.id, via });
    setZoom({ pageWidth: questionImagesRef.current?.querySelector("img")?.getBoundingClientRect().width ?? 0, startPage });
  };
  const [solutionOpen, setSolutionOpen] = useState(false);
  const [answerLoading, setAnswerLoading] = useState(false);
  const [answerError, setAnswerError] = useState("");
  const answerRequestRef = useRef<{ promise: Promise<SignedAsset>; expiresAt: number } | null>(null);
  const [explanation, setExplanation] = useState<Explanation | null>(null);
  const [explanationOpen, setExplanationOpen] = useState(false);
  const [explanationLoading, setExplanationLoading] = useState(false);
  const [explanationError, setExplanationError] = useState("");
  const explanationRequestRef = useRef(false);
  const showExplanationButton = unlocked && Boolean(question.hasExplanation) && !localPreview;
  const toggleExplanation = () => {
    if (explanationRequestRef.current || !scopeIsCurrent()) return;
    if (explanationOpen) { setExplanationOpen(false); return; }
    void openExplanation();
  };
  // Also the inline "Try again": a failure keeps the panel open at its reserved height.
  const openExplanation = async () => {
    // React's disabled state is not synchronous; protect quota before starting the request.
    if (explanationRequestRef.current || !scopeIsCurrent()) return;
    trackProductEvent("explanation_open", { bank: question.bankSlug, freePreview: isPreviewQuestion(question.bankSlug, question.id) });
    rememberRecentQuestion(question.bankSlug, question.id);
    if (!explanation) {
      if (explanationError && freeAnswer) resetFreeAssetRecovery(question.bankSlug, [{ questionId: question.id, kind: "explanation" }]);
      explanationRequestRef.current = true;
      setExplanationLoading(true);
      setExplanationError("");
      // Open now, inside the tap's layout-shift grace window, with a loading block; opening after
      // the fetch moved every card below as an unprompted shift (most of the bank page's poor CLS).
      setExplanationOpen(true);
      try {
        const [loaded] = await Promise.all([fetchExplanation(question.bankSlug, question.id, { free: freeAnswer, isCurrent: scopeIsCurrent }), loadExplanationPanel()]);
        if (!scopeIsCurrent()) return;
        setExplanation(loaded);
      } catch (error) {
        if (!scopeIsCurrent()) return;
        // Only surface this known public error, not arbitrary storage/API details.
        setExplanationError(error instanceof Error && error.message === "Daily explanation limit reached. Try again tomorrow."
          ? error.message : "The explanation could not load. Try again.");
        return;
      } finally {
        explanationRequestRef.current = false;
        if (scopeIsCurrent()) setExplanationLoading(false);
      }
    }
    if (!scopeIsCurrent()) return;
    setExplanationOpen(true);
    onReveal();
    if (authenticated) void onAttempt();
  };
  const hasFreshAnswerAsset = () => isSignedAssetFresh(answerAsset);
  const loadAnswer = () => {
    if (hasFreshAnswerAsset()) return Promise.resolve(answerAsset!);
    if (answerRequestRef.current && answerRequestRef.current.expiresAt <= Date.now()) answerRequestRef.current = null;
    if (!answerRequestRef.current) {
      const request = (freeAnswer
        ? fetchFreeAssets(question.bankSlug, [{ questionId: question.id, kind: "answer" }]).then(({ assets }) => assets.get(signedAssetKey(question.id, "answer")))
        : fetchSignedAssets(question.bankSlug, [{ questionId: question.id, kind: "answer" }], fetch, localPreview, scopeIsCurrent).then((assets) => assets.get(signedAssetKey(question.id, "answer"))))
        .then((asset) => {
          if (!scopeIsCurrent()) throw new DOMException("Answer request scope expired", "AbortError");
          if (!asset) throw new Error("Missing answer asset");
          if (answerRequestRef.current?.promise === request) answerRequestRef.current.expiresAt = asset.expiresAt;
          onAnswerAsset(asset);
          return asset;
        })
        .catch((error: unknown) => {
          if (answerRequestRef.current?.promise === request) answerRequestRef.current = null;
          throw error;
        });
      answerRequestRef.current = { promise: request, expiresAt: Number.POSITIVE_INFINITY };
    }
    return answerRequestRef.current.promise;
  };
  // A public free answer link that fails: rescue only this answer and load it again.
  const answerAssetFailed = () => {
    if (!scopeIsCurrent()) return;
    onAnswerAssetError();
    if (!isFreePublicAssetUrl(answerAsset?.urls[0])) {
      answerRequestRef.current = null;
      setAnswerError("The answer could not load. Try again.");
      return;
    }
    if (!freeAnswer) return;
    preferSignedFreeAssets(question.bankSlug, { questionId: question.id, kind: "answer" });
    answerRequestRef.current = null;
    void fetchFreeAssets(question.bankSlug, [{ questionId: question.id, kind: "answer" }]).then(({ assets }) => {
      const asset = assets.get(signedAssetKey(question.id, "answer"));
      if (asset && scopeIsCurrent()) onAnswerAsset(asset);
    });
  };
  // Free answers are public and CDN-cached, so warm them on intent; paid answers sign on click
  // only, because each signature spends the member's daily allowance.
  const prefetchAnswer = () => {
    if (!freeAnswer || answerOpen || hasFreshAnswerAsset() || question.markschemeImageCount < 1) return;
    void loadAnswer().then((asset) => {
      if (scopeIsCurrent() && asset.urls[0]) new window.Image().src = asset.urls[0];
    }).catch(() => {});
  };

  const toggleAnswer = () => {
    if (!scopeIsCurrent()) return;
    if (answerOpen) { setAnswerOpen(false); return; }
    void revealAnswer();
  };
  // Also the inline "Try again": a failure keeps the panel open at its reserved height.
  const revealAnswer = async () => {
    if (!scopeIsCurrent() || answerLoading) return;
    if (answerError && freeAnswer) {
      resetFreeAssetRecovery(question.bankSlug, [{ questionId: question.id, kind: "answer" }]);
      answerRequestRef.current = null;
    }
    trackProductEvent("answer_reveal", { bank: question.bankSlug, freePreview: isPreviewQuestion(question.bankSlug, question.id) });
    rememberRecentQuestion(question.bankSlug, question.id);
    if (question.markschemeImageCount > 0 && !hasFreshAnswerAsset()) {
      setAnswerLoading(true);
      setAnswerError("");
      // Open now, inside the tap's layout-shift grace window, with mark-scheme-shaped loading boxes;
      // opening after the fetch moved every card below as an unprompted shift (most bank-page CLS).
      setAnswerOpen(true);
      try {
        const asset = await loadAnswer();
        if (!scopeIsCurrent()) return;
        // Sized images reserve their box, so they show at once; unsized ones keep the loading
        // boxes until decoded, so the panel grows once instead of image by image.
        if (!asset.urls.every((_, index) => asset.sizesPx?.[index])) await decodeImages(asset.urls);
        if (!scopeIsCurrent()) return;
      } catch (error) {
        if (!scopeIsCurrent()) return;
        setAnswerError(assetFailureMessage(error, "The answer could not load. Try again."));
        setAnswerLoading(false);
        return;
      }
      setAnswerLoading(false);
    }
    setAnswerOpen(true);
    onReveal();
    if (authenticated) void onAttempt();
  };

  return (
    <article className={`question-card question-paper${selected && selectable ? " is-selected" : ""}`} data-question-id={question.id}>
      <header className="question-card-header"><div className="question-meta"><span>{question.year} {question.session}</span>{isNotSatSeries(question.bankSlug, question.year, question.session) && <span>Not sat</span>}{qualificationIdOfSlug(question.bankSlug) === "cbse"
        // CBSE: one theory paper per subject (Class 10 Maths' level is its tab), printed as sets: cite the set once.
        ? <><span>Question {question.number}</span>{question.zone && <span>Set {question.zone}</span>}</>
        : <><span>Paper {question.paper}</span><span>Question {question.number}</span>{question.component && <span>Component {question.component}</span>}{question.zone && <span>{question.zone}</span>}</>}{question.marks !== null && <span>{question.marks} {question.marks === 1 ? "mark" : "marks"}</span>}</div>{unlocked && selectable && <label className="pdf-select"><input aria-label={`Add question ${question.number} to PDF`} type="checkbox" checked={selected} onChange={onSelect} /> Add to PDF</label>}</header>
      <div className="question-topic"><strong>{formatPublicLabel(question.bankSlug === "igcse" || question.bankSlug === "igcse-additional" ? formatMathsPickerLabel(question.bankSlug, question.primaryTopic) : question.primaryTopic)}</strong>{displayedQuestionSubtopics(question).slice(0, 4).map((topic) => <span key={topic}>{formatPublicLabel(question.bankSlug === "igcse" || question.bankSlug === "igcse-additional" ? formatMathsPickerLabel(question.bankSlug, topic) : topic)}</span>)}{unlocked && questionAsset ? <button type="button" className="question-zoom-open" aria-label={`Enlarge question ${question.number}`} title="Enlarge" onClick={() => openZoom("icon")}><MagnifyingGlassPlus weight="bold" aria-hidden="true" /></button> : null}</div>
      {unlocked ? <div ref={questionImagesRef} className="question-images" data-zoomable={questionAsset ? "" : undefined} onClick={(event) => {
        const target = event.target as HTMLElement;
        if (target.tagName !== "IMG") return;
        // Each page is one child of the images box (a crop may wrap its img), so the tapped page opens in view.
        const page = [...event.currentTarget.children].findIndex((child) => child.contains(target));
        openZoom("image", Math.max(0, page));
      }}>{questionAsset ? questionAsset.urls.map((source, index) => <SourceCropImage key={source} bankSlug={question.bankSlug} questionId={question.id} src={source} signedUntil={questionAsset.expiresAt} priority={priority && index === 0} crop={questionAsset.displayCrops?.[index]} size={questionAsset.sizesPx?.[index] ?? question.imageSizes?.[index]} visibleHeight={question.imageTrims?.[index]} alt={`Original question ${question.number}${questionAsset.urls.length > 1 ? ` page ${index + 1}` : ""}`} onError={onQuestionAssetError} />) : <><AssetPlaceholder size={trimmedSize(visiblePlaceholderSize(question.bankSlug, question.id, question.imageSizes?.[0]), question.imageTrims?.[0])} label="Loading original question" />{Array.from({ length: Math.max(0, question.questionImageCount - 1) }, (_, index) => <AssetPlaceholder key={index} size={trimmedSize(question.imageSizes?.[index + 1], question.imageTrims?.[index + 1])} />)}</>}{question.accessibleText ? <p className="sr-only question-transcript">{question.accessibleText}</p> : null}</div> : <div className="question-locked"><strong>{locked?.title ?? "Paid plan required"}</strong><span>{locked?.body ?? "Unlock this bank’s full question set, answers, and PDF export."}</span><IntentPrefetchLink className={locked ? "button primary question-locked-upgrade" : "question-locked-action"} href={locked?.href ?? plansHrefFor(authenticated)} onClick={locked?.onClick}>{locked ? `Unlock from ${UPGRADE_PRICE_LABEL}` : PLANS_LABEL}</IntentPrefetchLink></div>}
      <div className="question-actions">
        <div className="question-action-buttons">{unlocked ? ((question.solution || question.markschemeImageCount > 0) ? <button className="answer-toggle" disabled={answerLoading} aria-expanded={answerOpen} onClick={toggleAnswer} onPointerEnter={prefetchAnswer} onFocus={prefetchAnswer} onTouchStart={prefetchAnswer}>{answerLoading ? "Loading answer..." : answerOpen ? "Hide answer" : "Show answer"}</button> : <span className="muted">Answer coming soon</span>) : null}{showExplanationButton && <button className="answer-toggle" disabled={explanationLoading} aria-expanded={explanationOpen} onClick={toggleExplanation}>{explanationLoading ? "Loading explanation..." : explanationOpen ? "Hide explanation" : "Explanation"}</button>}{unlocked && !localPreview && helperEnabledForBank(question.bankSlug) && <HelperLauncher bank={question.bankSlug} questionId={question.id} questionLabel={`${question.year} ${question.session} · Paper ${question.paper} · Question ${question.number}`} authenticated={authenticated} freePreview={freeAnswer} />}{answerError && !answerOpen && <span className="muted" role="alert">{answerError}</span>}{explanationError && !explanationOpen && <span className="muted" role="alert">{explanationError}</span>}</div>
        <div className="source-links"><ResultBadge result={result} attempted={attempted} />{notesLink && <IntentPrefetchLink className="notes-link" href={notesLink.href} title={notesLink.label} onClick={() => trackProductEvent("question_notes_click", { bank: question.bankSlug })}><BookOpenText aria-hidden="true" weight="bold" /><span className="action-label">Learn this topic</span></IntentPrefetchLink>}{unlocked && fullPaperHref && <IntentPrefetchLink className="full-paper-button" href={fullPaperHref} title="Open the whole paper at this question, with its mark scheme" onClick={() => trackProductEvent("question_full_paper_click", { bank: question.bankSlug })}><FileText aria-hidden="true" weight="bold" /><span className="action-label">Full paper</span></IntentPrefetchLink>}{unlocked && <button className={`study-icon-button ${saved ? "is-saved" : ""}`} title={saved ? "Remove from saved" : "Save question"} aria-label={saved ? `Remove question from saved ${question.id}` : `Save question ${question.id}`} onClick={onToggleSaved}><BookmarkSimple weight={saved ? "fill" : "regular"} aria-hidden="true" /></button>}{unlocked && <QuestionReport bank={question.bankSlug} questionId={question.id} hasExplanation={Boolean(question.hasExplanation)} freePreview={isPreviewQuestion(question.bankSlug, question.id)} />}</div>
      </div>
      {answerOpen && answerLoading && <div className="answer-panel answer-panel-loading"><p className="answer-panel-label">Mark scheme</p>{Array.from({ length: Math.min(3, Math.max(1, question.markschemeImageCount)) }, (_, index) => <AssetPlaceholder key={index} size={question.marks === 1 ? ONE_MARK_ANSWER_BOX : TYPICAL_MARK_SCHEME_BOX} label={index === 0 ? "Loading answer" : undefined} />)}</div>}
      {answerOpen && !answerLoading && answerError && <div className="answer-panel answer-panel-loading"><p className="answer-panel-label">Mark scheme</p><AssetPlaceholder size={question.marks === 1 ? ONE_MARK_ANSWER_BOX : TYPICAL_MARK_SCHEME_BOX}><p className="muted" role="alert">{answerError}</p><button type="button" className="answer-toggle" onClick={() => void revealAnswer()}>Try again</button></AssetPlaceholder></div>}
      {answerOpen && !answerLoading && !answerError && <div className="answer-panel">{answerAsset?.mcqAnswer ? <McqAnswerView answer={answerAsset.mcqAnswer} /> : <>{answerAsset?.urls.length ? <p className="answer-panel-label">Mark scheme</p> : null}{answerAsset?.urls.map((source, index) => <MarkSchemeImage key={source} src={source} signedUntil={answerAsset.expiresAt} size={answerAsset.sizesPx?.[index]} alt={`Official mark scheme page ${index + 1}`} onError={answerAssetFailed} />)}</>}{question.solution && (answerAsset?.urls.length || answerAsset?.mcqAnswer ? <div className="solution-wrap"><button className="text-button" aria-expanded={solutionOpen} onClick={() => setSolutionOpen((open) => !open)}>{solutionOpen ? "Hide worked text" : "Show worked text"}</button>{solutionOpen && <p>{question.solution}</p>}</div> : <p>{question.solution}</p>)}{notesLink && <AnswerReviseLink bank={question.bankSlug} tone={notesTone} href={notesLink.href} label={notesLink.label} lesson={notesLesson} questionId={question.id} sentViews={sentViews} />}{onGrade && <GradeControl result={result} pending={grading} onGrade={onGrade} />}</div>}
      {explanationOpen && !explanation && <div className="answer-panel explanation-panel answer-panel-loading"><p className="answer-panel-label">Explanation</p>{explanationLoading || !explanationError
        ? <AssetPlaceholder size={TYPICAL_EXPLANATION_BOX} label="Loading explanation" />
        : <AssetPlaceholder size={TYPICAL_EXPLANATION_BOX}><p className="muted" role="alert">{explanationError}</p>{explanationError.startsWith("Daily explanation limit") ? null : <button type="button" className="answer-toggle" onClick={() => void openExplanation()}>Try again</button>}</AssetPlaceholder>}</div>}
      {explanationOpen && explanation && <div className="answer-panel explanation-panel"><p className="answer-panel-label">Explanation</p><ExplanationPanel explanation={explanation} revise={notesLink} />{onGrade && !answerOpen && <GradeControl result={result} pending={grading} onGrade={onGrade} />}</div>}
      {/* Stays open while a failed or expired link is signed again: blank pages, then the new images at the same zoom. */}
      {zoom ? <QuestionImageZoom bankSlug={question.bankSlug} questionId={question.id} label={`Question ${question.number}, enlarged`} pageWidth={zoom.pageWidth} startPage={zoom.startPage} onClose={() => setZoom(null)}
        images={questionAsset
          ? questionAsset.urls.map((src, index) => ({ src, crop: questionAsset.displayCrops?.[index], size: questionAsset.sizesPx?.[index] ?? question.imageSizes?.[index], visibleHeight: question.imageTrims?.[index], alt: `Original question ${question.number}${questionAsset.urls.length > 1 ? ` page ${index + 1}` : ""}` }))
          : Array.from({ length: Math.max(1, question.questionImageCount) }, (_, index) => ({ src: "", size: question.imageSizes?.[index], visibleHeight: question.imageTrims?.[index], alt: `Original question ${question.number}${question.questionImageCount > 1 ? ` page ${index + 1}` : ""}` }))} /> : null}
    </article>
  );
}