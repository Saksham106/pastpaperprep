import { hasBankAccess, type AccessEntitlement } from "@/lib/access";
import type { Bank, BankSlug } from "@/lib/banks";
import { courseToneForBank, type CourseTone } from "@/components/CourseIcon";

/** A subject in the signed-in sidebar and on Home: one bank, most recently practised first. */
export type ShellSubject = { slug: BankSlug; name: string; tone: CourseTone };

/**
 * The upgrade spot's offer, picked on the server from what the plan can buy: `upgrade` (free), `add_subject` (a
 * subscription /pricing can edit), `add_to_pass` (an exam pass that takes more subjects: pay the difference on
 * /pricing), `ask_subject` (a grant, or a pass that can't change now, without every bank: support adds it),
 * `pepper_credits` (every bank already, when Pepper is on), or null.
 */
export type ShellOffer = "upgrade" | "add_subject" | "add_to_pass" | "ask_subject" | "pepper_credits";
const OFFERS: readonly ShellOffer[] = ["upgrade", "add_subject", "add_to_pass", "ask_subject", "pepper_credits"];

/** What the sidebar needs about the signed-in student (GET /api/shell, and seeded by Home). */
export type ShellState = {
  subjects: ShellSubject[];
  plan: "free" | "paid";
  offer: ShellOffer | null;
  name: string | null;
  /** An accepted student ambassador: the sidebar shows the Ambassador hub. Absent for everyone else. */
  ambassador?: true;
};

export const SHELL_SUBJECT_LIMIT = 6;
/** Enough recent reveals to find the banks someone works in, without reading their whole history. */
export const RECENT_ATTEMPTS = 300;

/**
 * The student's subjects: banks they practised (most recent first), then banks their plan includes, so a new
 * subscriber sees their banks before practising. An All Access plan includes everything, so it adds nothing.
 * Unknown or retired banks are dropped. Capped at `limit`.
 */
export function pickSubjects({ recent, included, allAccess, available, limit = SHELL_SUBJECT_LIMIT }: {
  recent: readonly string[];
  included: readonly BankSlug[];
  allAccess: boolean;
  available: readonly Bank[];
  limit?: number;
}): ShellSubject[] {
  const bySlug = new Map(available.map((bank) => [bank.slug as string, bank]));
  const picked: ShellSubject[] = [];
  const seen = new Set<string>();
  for (const slug of [...recent, ...(allAccess ? [] : included)]) {
    const bank = bySlug.get(slug);
    if (!bank || seen.has(slug)) continue;
    seen.add(slug);
    picked.push({ slug: bank.slug, name: bank.shortName, tone: courseToneForBank(bank) });
    if (picked.length >= limit) break;
  }
  return picked;
}

/**
 * The whole shell state from reads the caller already has. `entitlements` are the plain rows (they decide "paid");
 * `pass` is a parent-pay practice pass, which adds banks to the subject list but never makes the account "paid".
 */
export function shellStateFor({ recent, entitlements, pass, available, name, planEditable, pepper, ambassador = false, now = new Date() }: {
  recent: readonly string[];
  entitlements: readonly AccessEntitlement[];
  pass?: AccessEntitlement | null;
  available: readonly Bank[];
  name: string | null;
  /** /pricing's plan editor is open to this account (true), or its exam pass takes more subjects ("pass"): `shellPlanEditable`. */
  planEditable: boolean | "pass";
  /** Pepper is on, so its credit packs are for sale. */
  pepper: boolean;
  /** An accepted ambassador (`my_ambassador_application_status`). */
  ambassador?: boolean;
  now?: Date;
}): ShellState {
  const viewing = pass ? [...entitlements, pass] : entitlements;
  const included = available.filter(({ slug }) => hasBankAccess(slug, viewing, now)).map(({ slug }) => slug);
  const paid = available.some(({ slug }) => hasBankAccess(slug, entitlements, now));
  const allAccess = available.length > 0 && included.length === available.length;
  const planAllAccess = available.length > 0 && available.every(({ slug }) => hasBankAccess(slug, entitlements, now));
  const offer: ShellOffer | null = !paid ? "upgrade" : planAllAccess ? (pepper ? "pepper_credits" : null) : planEditable === "pass" ? "add_to_pass" : planEditable ? "add_subject" : "ask_subject";
  return { subjects: pickSubjects({ recent, included, allAccess, available }), plan: paid ? "paid" : "free", offer, name, ...(ambassador ? { ambassador: true as const } : {}) };
}

type RecentReader = {
  from(table: "attempts"): {
    select(columns: string): {
      eq(column: string, value: string): {
        order(column: string, options: { ascending: boolean }): {
          limit(count: number): PromiseLike<{ data: { bank_slug: string }[] | null; error: unknown }>;
        };
      };
    };
  };
};

/** Banks from the latest reveals, most recent first (deduplicated). Empty on any read failure. */
export async function recentBanks(supabase: unknown, userId: string): Promise<string[]> {
  try {
    const { data, error } = await (supabase as RecentReader).from("attempts").select("bank_slug")
      .eq("user_id", userId).order("created_at", { ascending: false }).limit(RECENT_ATTEMPTS);
    if (error || !data) return [];
    return [...new Set(data.map((row) => row.bank_slug))];
  } catch {
    return [];
  }
}

/** True for an accepted ambassador. Any failed read is "no": the sidebar item is a shortcut, and the hub checks again. */
export async function isAmbassador(supabase: unknown): Promise<boolean> {
  try {
    const { data, error } = await (supabase as { rpc(name: "my_ambassador_application_status"): PromiseLike<{ data: unknown; error: unknown }> })
      .rpc("my_ambassador_application_status");
    return !error && data === "accepted";
  } catch {
    return false;
  }
}

/** A short display name from the account's metadata or email ("maya.k@school.org" → "maya.k"). */
export function displayName(claims: { email?: unknown; user_metadata?: unknown } | null | undefined): string | null {
  const meta = claims?.user_metadata as { full_name?: unknown; name?: unknown } | undefined;
  const full = typeof meta?.full_name === "string" ? meta.full_name : typeof meta?.name === "string" ? meta.name : "";
  const first = full.trim().split(/\s+/)[0];
  if (first) return first.slice(0, 24);
  const email = typeof claims?.email === "string" ? claims.email : "";
  const local = email.split("@")[0]?.trim();
  return local ? local.slice(0, 24) : null;
}

export function isShellState(value: unknown): value is ShellState {
  if (!value || typeof value !== "object") return false;
  const state = value as Partial<ShellState>;
  return (state.plan === "free" || state.plan === "paid")
    && (state.offer === null || OFFERS.includes(state.offer as ShellOffer))
    && Array.isArray(state.subjects)
    && state.subjects.every((subject) => subject && typeof subject.slug === "string" && typeof subject.name === "string" && typeof subject.tone === "string")
    && (state.name === null || typeof state.name === "string")
    && (state.ambassador === undefined || state.ambassador === true);
}
