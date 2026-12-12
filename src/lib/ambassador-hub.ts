/**
 * Ambassador hub (/ambassador/hub): levels, the points table, and parsing what `my_ambassador_hub()` returns.
 * Mission specifics (thread links, post ideas) come from the database, not this file: the repo is public.
 */

export type AmbassadorLevelId = "starter" | "bronze" | "silver" | "gold";
export type AmbassadorLevel = { id: AmbassadorLevelId; name: string; at: number; reward: string; detail: string };

/** Cumulative: reaching a level keeps everything below it. */
export const AMBASSADOR_LEVELS: readonly AmbassadorLevel[] = [
  { id: "starter", name: "Starter", at: 0, reward: "1 free subject", detail: "Your main subject, free" },
  { id: "bronze", name: "Bronze", at: 10, reward: "+1 subject", detail: "A second free subject" },
  { id: "silver", name: "Silver", at: 25, reward: "+1 subject, reference letter", detail: "A third subject and a signed reference letter" },
  { id: "gold", name: "Gold", at: 60, reward: "All Access, internship", detail: "Every subject, and you can apply for our internship programme" },
];

/** Points a month that keep an ambassador's subjects. */
export const AMBASSADOR_MONTHLY_MINIMUM = 3;

/**
 * The friend discount, percent off a referred friend's first payment, by billing interval (each Stripe coupon must
 * match). A percentage scales with the plan, so a bigger plan never earns a smaller discount; annual is lower because
 * it comes off a whole year, and is still the bigger saving in dollars.
 */
export const AMBASSADOR_FRIEND_DISCOUNT = { monthly: 50, annual: 20 } as const;
export const AMBASSADOR_FRIEND_DISCOUNT_TEXT = `${AMBASSADOR_FRIEND_DISCOUNT.monthly}% off their first month, or ${AMBASSADOR_FRIEND_DISCOUNT.annual}% off a year`;

export type AmbassadorProgress = {
  level: AmbassadorLevel;
  next: AmbassadorLevel | null;
  /** Points still needed for the next level (0 at Gold). */
  toNext: number;
  /** 0–1 along the current level's span. */
  withinLevel: number;
  /** 0–1 along the whole ladder, with each level gap an equal share (so the track lines up with evenly spaced steps). */
  alongLadder: number;
};

export function ambassadorProgress(points: number): AmbassadorProgress {
  const total = Math.max(0, Math.floor(Number.isFinite(points) ? points : 0));
  let index = 0;
  for (let i = 0; i < AMBASSADOR_LEVELS.length; i += 1) if (total >= AMBASSADOR_LEVELS[i].at) index = i;
  const level = AMBASSADOR_LEVELS[index];
  const next = AMBASSADOR_LEVELS[index + 1] ?? null;
  const withinLevel = next ? (total - level.at) / (next.at - level.at) : 1;
  const gaps = AMBASSADOR_LEVELS.length - 1;
  return { level, next, toNext: next ? next.at - total : 0, withinLevel, alongLadder: Math.min(1, (index + withinLevel) / gaps) };
}

/** Free subjects to pick so far: one at Bronze, another at Silver (Starter's is set at acceptance; Gold is everything). */
export function subjectPicksEarned(level: AmbassadorLevelId): number {
  return level === "bronze" ? 1 : level === "silver" ? 2 : 0;
}

export type AmbassadorSection = "friends" | "social" | "school" | "feedback";
export type AmbassadorActivity = "reddit_reply" | "reddit_post" | "social_post" | "feedback" | "teacher_intro" | "school_partnership" | "subject_pick" | "other";
export type ClaimStatus = "pending" | "approved" | "declined";

/** What each thing is worth. The hub shows these; the team awards ledger points to match. */
export const AMBASSADOR_POINTS = {
  friendPractised: 1,
  friendBought: 10,
  redditReply: 1,
  redditPost: 2,
  socialPost: 2,
  feedback: 2,
  ideaShipped: 5,
  teacherCall: 10,
  schoolPartnership: 100,
  checkIn: 1,
} as const;

export const AMBASSADOR_LIMITS = { redditRepliesPerMonth: 15, redditPostsPerWeek: 2, socialPostsPerWeek: 4 } as const;

export type HubItem = { id: string; section: "friends" | "reddit" | "social" | "school" | "feedback"; kind: "thread" | "post_idea" | "tip" | "community"; title: string; body: string | null; url: string | null };
export type HubClaim = { id: number; activity: AmbassadorActivity; itemId: string | null; note: string | null; status: ClaimStatus; createdAt: string };
export type HubEvent = { kind: string; points: number; at: string };

export type AmbassadorHub = {
  name: string;
  country: string;
  board: string;
  linkCode: string | null;
  vanityCode: string | null;
  signedUp: number;
  practising: number;
  bought: number;
  pointsTotal: number;
  pointsMonth: number;
  recent: HubEvent[];
  items: HubItem[];
  claims: HubClaim[];
};

const str = (value: unknown) => (typeof value === "string" ? value : null);
const num = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : typeof value === "string" && /^-?\d+$/.test(value) ? Number(value) : 0);
const ITEM_SECTIONS = new Set(["friends", "reddit", "social", "school", "feedback"]);
const ITEM_KINDS = new Set(["thread", "post_idea", "tip", "community"]);
const ACTIVITIES = new Set<AmbassadorActivity>(["reddit_reply", "reddit_post", "social_post", "feedback", "teacher_intro", "school_partnership", "subject_pick", "other"]);
const STATUSES = new Set<ClaimStatus>(["pending", "approved", "declined"]);
const safeUrl = (value: unknown) => { const url = str(value); return url && /^https:\/\//.test(url) ? url : null; };

/** Parses `my_ambassador_hub()`; null for anyone who isn't an accepted ambassador (or an unreadable answer). */
export function parseAmbassadorHub(raw: unknown): AmbassadorHub | null {
  if (!raw || typeof raw !== "object") return null;
  const value = raw as Record<string, unknown>;
  const list = (key: string) => (Array.isArray(value[key]) ? (value[key] as Record<string, unknown>[]) : []).filter((row) => row && typeof row === "object");
  return {
    name: str(value.name) ?? "",
    country: str(value.country) ?? "",
    board: str(value.board) ?? "",
    linkCode: str(value.link_code),
    vanityCode: str(value.vanity_code),
    signedUp: num(value.signed_up),
    practising: num(value.practising),
    bought: num(value.bought),
    pointsTotal: num(value.points_total),
    pointsMonth: num(value.points_month),
    recent: list("recent").map((row) => ({ kind: str(row.kind) ?? "", points: num(row.points), at: str(row.at) ?? "" })),
    items: list("items").flatMap((row) => {
      const id = str(row.id); const title = str(row.title);
      if (!id || !title || !ITEM_SECTIONS.has(String(row.section)) || !ITEM_KINDS.has(String(row.kind))) return [];
      return [{ id, title, section: row.section as HubItem["section"], kind: row.kind as HubItem["kind"], body: str(row.body), url: safeUrl(row.url) }];
    }),
    claims: list("claims").flatMap((row) => {
      if (!ACTIVITIES.has(row.activity as AmbassadorActivity) || !STATUSES.has(row.status as ClaimStatus)) return [];
      return [{ id: num(row.id), activity: row.activity as AmbassadorActivity, itemId: str(row.item_id), note: str(row.note), status: row.status as ClaimStatus, createdAt: str(row.created_at) ?? "" }];
    }),
  };
}

/** Labels for the recent-points list (counts and activities only, never a friend's name). */
export const EVENT_LABELS: Record<string, string> = {
  friend_practised: "A friend practised 10 questions",
  friend_bought: "A friend bought a plan",
  reddit_reply: "Reddit reply",
  reddit_post: "Reddit post",
  social_post: "Social post",
  feedback: "Feedback we acted on",
  idea_shipped: "Your idea shipped",
  teacher_call: "Teacher signed up",
  school_partnership: "School partnership",
  check_in: "Monthly check-in",
  bonus: "Bonus for your idea",
  correction: "Correction",
};

/** Vanity code rules, mirrored from the database check so the form can explain before sending. */
export const VANITY_CODE = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;
export function normaliseVanityCode(input: string): string {
  return input.trim().toLowerCase();
}
export function vanityCodeProblem(input: string): string | null {
  const code = normaliseVanityCode(input);
  if (code.length < 3 || code.length > 20) return "Use 3 to 20 characters.";
  if (!VANITY_CODE.test(code)) return "Start with a letter; use letters, numbers and single hyphens.";
  return null;
}

export const CLAIM_CODE_MESSAGES: Record<string, string> = {
  ok: "Saved.",
  taken: "That code is taken. Try another.",
  reserved: "That word is reserved. Try another.",
  invalid: "Start with a letter; use 3 to 20 letters, numbers or single hyphens.",
  no_link: "Your referral link isn't ready yet. Refresh and try again.",
  not_ambassador: "Only ambassadors can pick a code.",
};

export const CLAIM_MESSAGES: Record<string, string> = {
  sent: "Sent. We'll add your points once we've had a look.",
  already_sent: "Already sent.",
  too_many: "You have a lot waiting for review. We'll catch up soon.",
  invalid: "Check the link starts with https:// and try again.",
  link_needed: "Paste the link to your post.",
  note_needed: "Tell us what you did.",
  not_ambassador: "Only ambassadors can log activities.",
};

/** Activities that count only with a link to the post. */
export const LINKED_ACTIVITIES: readonly AmbassadorActivity[] = ["reddit_reply", "reddit_post", "social_post"];

/** The invite link for a code (vanity or canonical). */
export function inviteUrl(origin: string, code: string): string {
  return `${origin.replace(/\/$/, "")}/invite/${code}`;
}
