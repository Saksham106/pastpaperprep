"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DownloadSimple } from "@phosphor-icons/react/dist/ssr";
import type { BankSlug } from "@/lib/banks";
import { BuilderChoices, type SizeTarget } from "@/components/BuilderChoices";
import { BuilderSheet } from "@/components/BuilderSheet";
import { PaperPreview } from "@/components/PaperPreview";
import { buildTopicIndex, countNodes, knownKeys, partlyCovered, selectionMatcher, toggleKey, type BuilderQuestion, type TopicIndex } from "@/lib/builder-topics";
import { parseBuilderState, serializeBuilderState } from "@/lib/builder-url";
import { defaultRouteSelection, deriveCourseRoute, matchesCourseRoute, readRememberedRoute, rememberRoute, routeConfigFor, supportsCourseRoute, type CourseRouteSelection } from "@/lib/course-route";
import { paperCalculator } from "@/lib/paper-builder";
import { sessionLifecycleOwner } from "@/lib/member-session-cache";
import { lowerTarget, reconcileDraft, swapCandidate, type DraftResult, type DraftTarget, type PaperDraftTarget } from "@/lib/paper-draft";
import { trackProductEvent } from "@/lib/product-analytics";
import type { PublicBankIndex } from "@/lib/question-index";
import type { PdfAnswerPlacement } from "@/lib/pdf-export";
import { exportWorksheetPdf } from "@/lib/worksheet-export";
import { AnswerPlacementPrompt } from "@/components/AnswerPlacementPrompt";
import { LargeExportConfirm } from "@/components/LargeExportConfirm";
import { LARGE_PDF_QUESTIONS } from "@/lib/export-limits";
import { PdfSignError, pdfFailureReason } from "@/lib/signed-assets";
import { suggestWorksheetTitle } from "@/lib/worksheet-title";
import "./paper-builder.css";

type BuilderBank = { slug: BankSlug; label: string; indexUrl: string };
type Saved = { id: string; revision: number; title: string; ids: string };
type DraftState = { pool: readonly BuilderQuestion[] | null; target: DraftTarget | null; seed: number; manualOrder: boolean; draft: DraftResult };

const EMPTY_DRAFT: DraftResult = { ids: [], totalMarks: 0, exact: true, shortBy: 0 };
const EMPTY_INDEX: TopicIndex = { tree: [], keysById: new Map(), mainKeysById: new Map() };
/** Students sit Core or Extended, so there is no "All papers" (as on the bank page). */
const ROUTES = [["core", "Core"], ["extended", "Extended"]] as const;
const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];

export function PaperBuilder({ banks, initialBank, existingTitles = [], exportMarker }: { banks: BuilderBank[]; initialBank?: BankSlug; existingTitles?: string[]; exportMarker?: string }) {
  const startBank = banks.find((item) => item.slug === initialBank) ?? banks[0];
  const [bank, setBank] = useState<BankSlug | "">(startBank?.slug ?? "");
  const [questions, setQuestions] = useState<BuilderQuestion[]>([]);
  const [loading, setLoading] = useState(Boolean(banks.length));
  const [loadError, setLoadError] = useState("");
  const [placementPromptOpen, setPlacementPromptOpen] = useState(false);
  const [largeExportPlacement, setLargeExportPlacement] = useState<PdfAnswerPlacement | null>(null);
  // Bumped to start or cancel a download; a build whose number is stale stops at its next step.
  const exportRunRef = useRef(0);
  const [reload, setReload] = useState(0);
  const [route, setRoute] = useState<CourseRouteSelection>("all");
  const [from, setFrom] = useState<number>();
  const [to, setTo] = useState<number>();
  const [selection, setSelection] = useState<Set<string>>(() => new Set());
  const [partial, setPartial] = useState(false);
  const [pendingKeys, setPendingKeys] = useState<string[] | null>(null);
  const [size, setSize] = useState<SizeTarget>({ kind: "questions", amount: 10 });
  const [paperTargets, setPaperTargets] = useState<PaperDraftTarget[]>([]);
  const [paperMode, setPaperMode] = useState<"questions" | "marks">("questions");
  const [seed, setSeed] = useState(randomSeed);
  const [manualOrder, setManualOrder] = useState(false);
  const [removed, setRemoved] = useState<Set<string>>(() => new Set());
  const [swaps, setSwaps] = useState(0);
  const [title, setTitle] = useState("");
  const [titleEdited, setTitleEdited] = useState(false);
  const [takenTitles, setTakenTitles] = useState(existingTitles);
  const [saved, setSaved] = useState<Saved | null>(null);
  const [busy, setBusy] = useState<"" | "saving" | "exporting">("");
  const [message, setMessage] = useState<{ kind: "error" | "info"; text: string } | null>(null);
  const [reader, setReader] = useState<number | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const readerOpener = useRef<HTMLElement | null>(null);
  const readerRef = useRef<HTMLDivElement>(null);
  // A download belongs to this page and this signed-in session; late results after either ends are dropped.
  const [scopeOwner] = useState(() => typeof document === "undefined" ? null : sessionLifecycleOwner(document.cookie));
  const mountedRef = useRef(true);
  useEffect(() => { mountedRef.current = true; return () => { mountedRef.current = false; }; }, []);
  const selectedBank = banks.find((item) => item.slug === bank);

  // The query this page last wrote, so a link followed while here (Pepper's sets, a shared link) can be told apart.
  const writtenRef = useRef<string | null>(null);
  // Set when a followed link is adopted: the state on screen is still the old paper until the next render.
  const skipWriteRef = useRef(false);
  const searchParams = useSearchParams();
  const currentBankRef = useRef(bank);
  currentBankRef.current = bank;

  // What the last link asked for (its paper targets and questions), so settling a tier never drops any of it.
  const linkContent = useRef<{ papers: number[]; ids: string[] }>({ papers: [], ids: [] });
  // Restore the choices from a link: once after hydration, and again when a different link is followed while here.
  const restoreFromLink = useCallback((query: string, again: boolean) => {
    const state = parseBuilderState(new URLSearchParams(query));
    const fromBank = again ? currentBankRef.current : startBank?.slug;
    if (state.bank && state.bank !== fromBank && banks.some((item) => item.slug === state.bank)) {
      setBank(state.bank as BankSlug); setQuestions([]); setLoading(true);
    }
    setRoute(state.route); setFrom(state.from); setTo(state.to);
    linkContent.current = { papers: state.target.kind === "papers" ? state.target.targets.map((item) => item.paper) : [], ids: state.ids };
    if (state.target.kind === "papers") { setPaperTargets(state.target.targets); setPaperMode(state.target.targets[0].mode); } else { setPaperTargets([]); setSize(state.target); }
    if (state.seed !== undefined) setSeed(state.seed);
    // Topics apply once the bank's topic tree is ready; until then every topic counts, so the listed questions fit.
    setSelection(new Set());
    setPendingKeys(state.selection.length ? state.selection : null);
    // The paper itself: kept as-is by the first reconcile, since every listed question still fits.
    if (again) {
      setDraftState((current) => ({ ...current, pool: null, draft: { ...EMPTY_DRAFT, ids: state.ids } }));
      setSaved(null); setTitle(""); setTitleEdited(false); setSwaps(0); setMessage(null);
    } else if (state.ids.length) setDraftState((current) => ({ ...current, draft: { ...current.draft, ids: state.ids } }));
    setRemoved(new Set(state.removed));
    setManualOrder(state.reordered);
    setPartial(state.partial);
  }, [banks, startBank?.slug]);

  useEffect(() => {
    const query = window.location.search.slice(1);
    writtenRef.current = query;
    /* eslint-disable react-hooks/set-state-in-effect -- one-off restore from the URL */
    restoreFromLink(query, false);
    setHydrated(true);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [restoreFromLink]);

  // A link followed while the builder is open: rebuild from it rather than writing the old paper over it.
  // Null outside the app router (tests): nothing to follow then.
  const linkQuery = searchParams ? searchParams.toString() : null;
  useEffect(() => {
    if (!hydrated || linkQuery === null || writtenRef.current === null || linkQuery === writtenRef.current) return;
    writtenRef.current = linkQuery;
    skipWriteRef.current = true;
    restoreFromLink(linkQuery, true);
  }, [hydrated, linkQuery, restoreFromLink]);

  useEffect(() => {
    if (!selectedBank) return;
    const controller = new AbortController();
    fetch(selectedBank.indexUrl, { cache: "force-cache", signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("Index unavailable");
        return response.json() as Promise<PublicBankIndex>;
      })
      .then((index) => {
        if (index.version !== 1 || index.bank !== selectedBank.slug || !Array.isArray(index.questions)) throw new Error("Index unavailable");
        if (controller.signal.aborted) return;
        setQuestions(index.questions.filter((question) => question.questionImageCount > 0 && Number.isInteger(question.marks) && question.marks! > 0)
          .map((question) => ({ ...question, bankSlug: selectedBank.slug })));
        setLoadError("");
      })
      .catch(() => { if (!controller.signal.aborted) setLoadError("Could not load this bank’s questions."); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [selectedBank, reload]);

  const topicIndex = useMemo(() => questions.length && bank ? buildTopicIndex(questions, bank) : EMPTY_INDEX, [questions, bank]);
  if (pendingKeys && topicIndex.tree.length) {
    setSelection(knownKeys(topicIndex.tree, pendingKeys));
    setPendingKeys(null);
  }
  // Core/Extended only: where the route is the paper (A Level tabs), the paper targets already choose it; where it is
  // the chapter (Class 10 Science), the chapter picker already does.
  const routeConfig = routeConfigFor(bank || undefined);
  const routed = supportsCourseRoute(bank || undefined) && !routeConfig?.hidesPaperFilter && !routeConfig?.options.some((option) => option.topics);
  // "All" (a new bank, or an older link) settles on a tier once the bank's questions are in. A link's own content
  // decides first: its paper targets and picked questions name the tier (a link mixing both keeps "All", so nothing
  // it holds is dropped); only an empty start takes the student's remembered tier, else Extended.
  useEffect(() => {
    if (!hydrated || !routed || route !== "all") return;
    const { papers: linkPapers, ids: linkIds } = linkContent.current;
    // A link's questions name their papers only once the bank's questions are in.
    if (linkIds.length && !questions.length) return;
    const papersInLink = [...linkPapers, ...linkIds.flatMap((id) => { const paper = questions.find((question) => question.id === id)?.paper; return paper === undefined ? [] : [paper]; })];
    if (papersInLink.length) {
      const tiers = new Set(papersInLink.map((paper) => deriveCourseRoute(bank as BankSlug, paper)).filter((tier) => tier && tier !== "both"));
      if (tiers.size === 1) setRoute([...tiers][0]);
      return;
    }
    setRoute(readRememberedRoute(bank || undefined) ?? defaultRouteSelection(bank || undefined));
  }, [hydrated, routed, route, bank, questions]);
  const inRoute = (paper: number) => !routed || route === "all" || matchesCourseRoute(deriveCourseRoute(bank as BankSlug, paper), route);
  const basePool = useMemo(() => questions.filter((question) => inRoute(question.paper) && (!from || question.year >= from) && (!to || question.year <= to)),
    // inRoute only reads bank, route and routed, which are listed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [questions, bank, route, routed, from, to]);
  const scope = partial ? "any" : "main";
  const counts = useMemo(() => countNodes(topicIndex, basePool.map((question) => question.id), scope), [topicIndex, basePool, scope]);
  const matching = useMemo(() => {
    const match = selectionMatcher(topicIndex, selection, scope);
    return basePool.filter((question) => match(question.id));
  }, [topicIndex, selection, basePool, scope]);
  const pool = useMemo(() => matching.filter((question) => !removed.has(question.id)), [matching, removed]);
  // A link may name papers this bank lacks or this route excludes; they would leave an empty, uneditable paper.
  const usablePapers = useMemo(() => new Set(questions.map((question) => question.paper).filter(inRoute)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [questions, bank, route, routed]);
  if (questions.length && paperTargets.some((item) => !usablePapers.has(item.paper))) {
    setPaperTargets(paperTargets.filter((item) => usablePapers.has(item.paper)));
  }
  const target = useMemo<DraftTarget>(() => paperTargets.length ? { kind: "papers", targets: paperTargets } : size, [paperTargets, size]);

  // The paper follows the choices: rework it whenever they change, keeping what still fits.
  const [draftState, setDraftState] = useState<DraftState>({ pool: null, target: null, seed, manualOrder, draft: EMPTY_DRAFT });
  let draft = draftState.draft;
  if (questions.length && (draftState.pool !== pool || draftState.target !== target || draftState.seed !== seed || draftState.manualOrder !== manualOrder)) {
    draft = reconcileDraft(draftState.draft.ids, pool, target, seed, manualOrder);
    setDraftState({ pool, target, seed, manualOrder, draft });
  }
  const setIds = (ids: string[]) => setDraftState((current) => ({ ...current, draft: { ...current.draft, ids, totalMarks: ids.reduce((sum, id) => sum + (byId.get(id)?.marks ?? 0), 0) } }));

  const byId = useMemo(() => new Map(questions.map((question) => [question.id, question])), [questions]);
  const sheet = useMemo(() => draft.ids.map((id) => byId.get(id)).filter((question): question is BuilderQuestion => Boolean(question)), [draft.ids, byId]);
  // Picked topics name the paper in the order they appear in the tree; otherwise its content does.
  const pickedLabels = useMemo(() => topicIndex.tree.flatMap((node) => [node, ...node.subtopics])
    .filter((node) => selection.has(node.key)).map((node) => node.label), [topicIndex, selection]);
  const suggestion = useMemo(() => suggestWorksheetTitle(sheet, takenTitles, pickedLabels), [sheet, takenTitles, pickedLabels]);
  const shownTitle = titleEdited ? title : suggestion;
  const years = useMemo(() => [...new Set(questions.map((question) => question.year))].sort((a, b) => a - b), [questions]);
  const papers = useMemo(() => [...new Set(questions.map((question) => question.paper))].sort((a, b) => a - b).filter(inRoute)
    .map((paper) => ({ paper, available: pool.filter((question) => question.paper === paper).length, calculator: paperCalculator(basePool, paper) })),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [questions, pool, basePool, bank, route, routed]);
  const dirty = Boolean(saved && (saved.title !== shownTitle.trim() || saved.ids !== draft.ids.join(",")));

  // Keep the link shareable: the choices and seed rebuild the same paper.
  useEffect(() => {
    if (!hydrated || pendingKeys) return;
    if (!questions.length) return;
    const query = serializeBuilderState({ bank: bank || undefined, route, from, to, selection: [...selection], target, seed,
      ids: draft.ids, removed: [...removed], reordered: manualOrder, partial });
    // Never over a link that was followed since the last write: the effect above adopts it first.
    if (window.location.search.slice(1) !== writtenRef.current) return;
    if (skipWriteRef.current) { skipWriteRef.current = false; return; }
    writtenRef.current = query;
    window.history.replaceState(window.history.state, "", `${window.location.pathname}?${query}`);
  }, [hydrated, pendingKeys, questions.length, bank, route, from, to, selection, target, seed, draft.ids, removed, manualOrder, partial]);

  useEffect(() => {
    if (reader === null) return;
    readerRef.current?.focus();
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") closeReader(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [reader]);

  function closeReader() {
    setReader(null);
    requestAnimationFrame(() => readerOpener.current?.focus());
  }

  function changeBank(slug: string) {
    const next = banks.find((item) => item.slug === slug);
    if (!next || next.slug === bank) return;
    setBank(next.slug); setQuestions([]); setLoading(true); setLoadError("");
    setRoute("all"); setFrom(undefined); setTo(undefined); setSelection(new Set()); setPendingKeys(null);
    linkContent.current = { papers: [], ids: [] };
    setPaperTargets([]); setRemoved(new Set()); setManualOrder(false); setSeed(randomSeed());
    setTitleEdited(false); setTitle(""); setSaved(null); setMessage(null);
    setDraftState({ pool: null, target: null, seed, manualOrder: false, draft: EMPTY_DRAFT });
  }

  function changeRoute(next: CourseRouteSelection) {
    setRoute(next);
    rememberRoute(bank || undefined, next);
    setPaperTargets((current) => current.filter((item) => next === "all" || matchesCourseRoute(deriveCourseRoute(bank as BankSlug, item.paper), next)));
  }

  // A fresh paper: swapped-out and removed questions become available again.
  function shuffle() {
    setSeed(randomSeed()); setManualOrder(false); setRemoved(new Set()); setSwaps(0);
    setDraftState((current) => ({ ...current, draft: EMPTY_DRAFT }));
  }

  function move(id: string, direction: -1 | 1) {
    const ids = [...draft.ids];
    const index = ids.indexOf(id);
    const next = index + direction;
    if (index < 0 || next < 0 || next >= ids.length) return;
    [ids[index], ids[next]] = [ids[next], ids[index]];
    setManualOrder(true);
    setIds(ids);
  }

  function swap(id: string) {
    const replacement = swapCandidate(draft.ids, id, pool, target, (seed + swaps + 1) >>> 0);
    setSwaps((count) => count + 1);
    if (!replacement) return;
    setManualOrder(true);
    setRemoved((current) => new Set(current).add(id));
    setIds(draft.ids.map((item) => item === id ? replacement : item));
  }

  function remove(id: string) {
    const question = byId.get(id);
    if (!question) return;
    const next = lowerTarget(target, question);
    if (next.kind === "papers") {
      if (next.targets.length) setPaperTargets(next.targets);
      else { setPaperTargets([]); setSize({ kind: paperMode, amount: 0 }); }
    } else setSize(next);
    setRemoved((current) => new Set(current).add(id));
    setIds(draft.ids.filter((item) => item !== id));
  }

  async function save() {
    const name = shownTitle.trim();
    if (!bank || !draft.ids.length || busy) return;
    if (!name) { setMessage({ kind: "error", text: "Give your paper a name." }); return; }
    setBusy("saving"); setMessage(null);
    try {
      const response = await fetch(saved ? `/api/worksheets/${encodeURIComponent(saved.id)}` : "/api/worksheets", {
        method: saved ? "PATCH" : "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ bank, name, questionIds: draft.ids, contentMode: "both", ...(saved ? { revision: saved.revision } : {}) }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || typeof payload.worksheet?.id !== "string") throw new Error(typeof payload.error === "string" ? payload.error : "Could not save this paper.");
      setSaved({ id: payload.worksheet.id, revision: Number(payload.worksheet.revision) || 1, title: name, ids: draft.ids.join(",") });
      setTitle(name); setTitleEdited(true);
      setTakenTitles((current) => [...current, name]);
    } catch (reason) {
      setMessage({ kind: "error", text: reason instanceof Error ? reason.message : "Could not save this paper." });
    } finally { setBusy(""); }
  }

  function cancelDownload() {
    exportRunRef.current += 1;
    trackProductEvent("pdf_export_cancel", { bank, questionCount: sheet.length, content: "both", source: "builder" });
    setBusy(""); setMessage({ kind: "info", text: "Download cancelled." });
  }

  async function download(answerPlacement: PdfAnswerPlacement, confirmedLarge = false) {
    setPlacementPromptOpen(false);
    if (!bank || !sheet.length || busy) return;
    if (!confirmedLarge && sheet.length >= LARGE_PDF_QUESTIONS) { setLargeExportPlacement(answerPlacement); return; }
    setLargeExportPlacement(null);
    const run = ++exportRunRef.current;
    const properties = { bank, questionCount: sheet.length, content: "both", source: "builder", answerPlacement };
    setBusy("exporting"); setMessage({ kind: "info", text: `Preparing ${sheet.length} questions…` });
    trackProductEvent("pdf_export_attempt", properties);
    try {
      const { heldNotice } = await exportWorksheetPdf({ bank, questions: sheet, title: shownTitle.trim() || suggestion, marker: exportMarker, answerPlacement,
        isCurrent: () => exportRunRef.current === run && mountedRef.current && sessionLifecycleOwner(document.cookie) === scopeOwner,
        onProgress: (complete, total) => setMessage({ kind: "info", text: `Preparing ${complete} of ${total}…` }) });
      if (exportRunRef.current !== run) return;
      trackProductEvent("pdf_export_success", properties);
      setMessage({ kind: "info", text: heldNotice ?? "PDF downloaded." });
    } catch (reason) {
      if (exportRunRef.current !== run) return;
      if (reason instanceof DOMException && reason.name === "AbortError") { if (mountedRef.current) setMessage({ kind: "error", text: "Download cancelled because you signed out." }); return; }
      const failure = pdfFailureReason(reason);
      // Hitting the daily limit is a block, not a failure; it is counted separately.
      trackProductEvent(failure === "daily_limit" ? "pdf_export_blocked" : "pdf_export_error", { ...properties, reason: failure, status: reason instanceof PdfSignError ? reason.status : undefined });
      setMessage({ kind: "error", text: reason instanceof Error ? reason.message : "Could not make the PDF." });
    } finally { if (exportRunRef.current === run) setBusy(""); }
  }

  if (!banks.length) return <div className="paper-builder-empty"><h2>Build papers with a plan</h2><p>Paper building requires access to a question bank.</p><a className="button primary" href="/pricing">See plans</a></div>;

  const status = !draft.shortBy || !pool.length ? ""
    : target.kind === "questions" ? `Only ${sheet.length} ${sheet.length === 1 ? "question matches" : "questions match"}`
      : target.kind === "marks" ? `${draft.totalMarks} of ${target.amount} marks — closest possible`
        : "Some paper targets can’t be met with these choices";

  return <div className="builder">
    <div className="builder-bar" inert={reader !== null}>
      <label className="builder-bank"><span>Question bank</span><select value={bank} disabled={Boolean(busy)} onChange={(event) => changeBank(event.target.value)}>
        {banks.map((item) => <option key={item.slug} value={item.slug}>{item.label}</option>)}
      </select></label>
      {routed && <div className="builder-segment builder-route" role="group" aria-label="Your Cambridge route">{ROUTES.map(([value, label]) =>
        <button key={value} type="button" aria-pressed={route === value} disabled={Boolean(busy)} onClick={() => changeRoute(value)}>{label}</button>)}</div>}
    </div>
    {loadError && <p className="builder-message is-error" role="alert">{loadError} <button type="button" className="builder-link" onClick={() => { setLoading(true); setReload((count) => count + 1); }}>Retry</button></p>}
    <div className="builder-layout" inert={reader !== null}>
      {loading ? <p className="builder-loading" role="status">Loading questions…</p> : <BuilderChoices
        tree={topicIndex.tree} counts={counts} selection={selection} matching={pool.length} disabled={Boolean(busy)}
        onToggle={(key) => setSelection(toggleKey(topicIndex.tree, selection, key))} onClearTopics={() => setSelection(new Set())}
        partial={partial} onPartial={setPartial}
        years={years} from={from} to={to} onYears={(nextFrom, nextTo) => {
          if (nextFrom && nextTo && nextFrom > nextTo) [nextFrom, nextTo] = [nextTo, nextFrom];
          setFrom(nextFrom); setTo(nextTo);
        }}
        size={size} onSize={setSize}
        papers={papers} paperTargets={paperTargets} paperMode={paperMode}
        onPaperTargets={(targets, mode) => { setPaperTargets(targets); setPaperMode(mode); }} />}
      <BuilderSheet
        title={shownTitle} onTitle={(value) => { setTitle(value); setTitleEdited(value.trim() !== ""); }}
        questions={sheet} totalMarks={draft.totalMarks} status={status} busy={Boolean(busy)}
        canSwap={(id) => swapCandidate(draft.ids, id, pool, target, seed) !== null}
        partlyCovers={(id) => partial && selection.size ? partlyCovered(topicIndex, selection, id) : []}
        onShuffle={shuffle} onMove={move} onSwap={swap} onRemove={remove}
        onOpen={(index) => { readerOpener.current = document.activeElement as HTMLElement | null; setReader(index); }}
        actions={<>
          {message && <p className={`builder-message is-${message.kind}`} role={message.kind === "error" ? "alert" : "status"}>{message.text}</p>}
          {saved && <a className="builder-saved-link" href={`/banks/${bank}?worksheet=${encodeURIComponent(saved.id)}`}>{dirty ? "Open saved version" : "Saved to My worksheets · Open"}</a>}
          {busy === "exporting"
            ? <button type="button" className="button secondary" onClick={cancelDownload}>Cancel download</button>
            : <button type="button" className="button secondary" aria-expanded={placementPromptOpen} disabled={Boolean(busy) || !sheet.length} onClick={() => setPlacementPromptOpen((open) => !open)}><DownloadSimple aria-hidden="true" /> Download PDF</button>}
          <button type="button" className="button primary" disabled={Boolean(busy) || !sheet.length || !shownTitle.trim() || (Boolean(saved) && !dirty)} onClick={() => void save()}>
            {busy === "saving" ? "Saving…" : saved ? (dirty ? "Save changes" : "Saved") : "Save PDF"}
          </button>
          {placementPromptOpen && !busy && <AnswerPlacementPrompt onChoose={(placement) => void download(placement)} />}
          {largeExportPlacement && !busy && <LargeExportConfirm count={sheet.length} onConfirm={() => void download(largeExportPlacement, true)} onCancel={() => setLargeExportPlacement(null)} />}
        </>} />
    </div>
    {sheet.length > 0 && <a className="builder-jump" href="#builder-sheet">View paper · {sheet.length} {sheet.length === 1 ? "question" : "questions"}</a>}
    {reader !== null && bank && sheet.length > 0 && <div className="builder-reader-backdrop" role="presentation" onClick={(event) => { if (event.target === event.currentTarget) closeReader(); }}>
      <div ref={readerRef} className="builder-reader" role="dialog" aria-modal="true" aria-label="Question preview" tabIndex={-1}>
        <PaperPreview bank={bank} questions={sheet} initialIndex={reader} onClose={closeReader} />
      </div>
    </div>}
  </div>;
}
