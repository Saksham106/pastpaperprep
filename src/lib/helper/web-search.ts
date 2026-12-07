// Pepper's web search: Anthropic's server-side search tool, with other revision sites blocked, and the pages it cites
// shown as source links under the reply. Browser-safe: the browser re-checks every source link it is sent.

/**
 * Other revision sites, tutors and apps (docs/audits/rival-watch/sources.json, plus well-known homework-answer sites).
 * Search never returns them, and the browser drops any that slip through: Pepper never points students elsewhere.
 */
export const PEPPER_BLOCKED_DOMAINS: readonly string[] = [
  "savemyexams.com", "revisionvillage.com", "znotes.org", "physicsandmathstutor.com", "tutorchase.com", "papacambridge.com",
  "exam-mate.com", "clastify.com", "revisiondojo.com", "ibmathrevision.com", "senecalearning.com", "medlyai.com", "learncbse.in",
  "educart.co", "exaim.ai", "learningaide.ai", "pastopic.com", "papafy.com", "sortmyprep.com", "xtremepapers.com",
  "chegg.com", "brainly.com", "brainly.in", "quizlet.com", "coursehero.com", "studocu.com", "doubtnut.com", "toppr.com", "byjus.com", "vedantu.com",
];

/** Searches one model call may make (the API's own cap), and searches one message may make in all. */
export const HELPER_SEARCHES_PER_CALL = 3;
export const HELPER_SEARCHES_PER_MESSAGE = 5;
/** Most source links under one reply. */
export const HELPER_MAX_SOURCES = 5;

export type HelperSource = { url: string; title: string };

/** Whether a host is one of the blocked sites or under one. */
export function blockedHost(host: string): boolean {
  const clean = host.toLowerCase().replace(/\.$/, "");
  return PEPPER_BLOCKED_DOMAINS.some((domain) => clean === domain || clean.endsWith(`.${domain}`));
}

/** A cited page as the browser shows it, or null for anything that isn't a plain http(s) link to an allowed site. */
export function parseSource(value: unknown): HelperSource | null {
  const input = value && typeof value === "object" ? value as Record<string, unknown> : null;
  if (!input || typeof input.url !== "string" || input.url.length > 600) return null;
  let url: URL;
  try {
    url = new URL(input.url);
  } catch {
    return null;
  }
  if ((url.protocol !== "https:" && url.protocol !== "http:") || url.username || url.password || blockedHost(url.hostname)) return null;
  const title = typeof input.title === "string" && input.title.trim() ? input.title.replace(/\s+/g, " ").trim().slice(0, 120) : url.hostname.replace(/^www\./, "");
  return { url: url.toString(), title };
}

/** Sources in first-cited order, one per page, capped. */
export function collectSources(values: readonly unknown[]): HelperSource[] {
  const seen = new Set<string>();
  const sources: HelperSource[] = [];
  for (const value of values) {
    const source = parseSource(value);
    if (!source || seen.has(source.url)) continue;
    seen.add(source.url);
    sources.push(source);
    if (sources.length >= HELPER_MAX_SOURCES) break;
  }
  return sources;
}

/** Added to an earlier reply that cited the web: which sites, so follow-ups can refer back. */
export function helperSourcesNote(sources: readonly HelperSource[]): string {
  const hosts = [...new Set(sources.map((source) => { try { return new URL(source.url).hostname.replace(/^www\./, ""); } catch { return ""; } }).filter(Boolean))];
  return hosts.length ? `[Sources I cited: ${hosts.join(", ")}]` : "";
}
