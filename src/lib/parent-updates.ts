import { BANK_CATALOG } from "@/lib/catalog";
import { addDays, localDay, summarizePractice, validTimeZone, weekdayOf, weekStart, type PracticeRow } from "@/lib/practice-progress";

/**
 * Weekly parent update: the rules and the email, no I/O. Minimal on purpose (students may be minors):
 * a first name, counts, subject names, topic names and the streak. Never question text, times, the
 * student's email or plan, or links into their account.
 */

export type ParentUpdatesMode = "off" | "dry_run" | "send";
/** PARENT_UPDATES_MODE: off (default; the card is hidden), dry_run (opt-in works, the weekly run only reports), send. */
export function parentUpdatesMode(value = process.env.PARENT_UPDATES_MODE): ParentUpdatesMode {
  return value === "send" || value === "dry_run" ? value : "off";
}

/** Three quiet weeks in a row pause the email; the student can turn it back on. */
export const EMPTY_WEEKS_BEFORE_PAUSE = 3;

/**
 * The run goes out on Monday in the student's own time zone and covers the Monday–Sunday just ended.
 * The schedule fires twice on Mondays (UTC morning and evening) so every zone gets a local-Monday run.
 * A local Tuesday still counts, so the evening run can retry a send the morning run left unfinished in
 * zones east of UTC+5 (already Tuesday there). The (student, week) claim stops a second send.
 */
export function dueWeek(now: Date, timeZone: string): { due: boolean; weekStart: string; weekEnd: string } {
  const today = localDay(now, validTimeZone(timeZone));
  const start = addDays(weekStart(today), -7);
  return { due: weekdayOf(today) <= 1, weekStart: start, weekEnd: addDays(start, 6) };
}

/** From the practice-results session (self-grades and Pepper marks). Absent until that data exists. */
export type WeekGrades = {
  got: number;
  partly: number;
  missed: number;
  pepperEarned: number;
  pepperAvailable: number;
  weakTopics: string[];
};

export type WeekSummary = {
  practised: number;
  banks: { name: string; count: number }[];
  /** Null when the student has streaks turned off. */
  streak: number | null;
  grades: WeekGrades | null;
};

const bankName = (slug: string) => BANK_CATALOG.find((bank) => bank.slug === slug)?.shortName ?? null;

export function summariseWeek(rows: readonly PracticeRow[], options: { weekStart: string; timeZone: string; now: Date; streaksOn: boolean; grades?: WeekGrades | null }): WeekSummary {
  const timeZone = validTimeZone(options.timeZone);
  const end = addDays(options.weekStart, 7);
  const counts = new Map<string, number>();
  let practised = 0;
  for (const row of rows) {
    const day = localDay(row.at, timeZone);
    if (day < options.weekStart || day >= end) continue;
    const name = bankName(row.bank);
    if (!name) continue;
    practised += 1;
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  const banks = [...counts].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  const streak = options.streaksOn ? summarizePractice(rows, { now: options.now, timeZone }).streak : null;
  const grades = options.grades && options.grades.got + options.grades.partly + options.grades.missed + options.grades.pepperAvailable > 0 ? options.grades : null;
  return { practised, banks, streak, grades };
}

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]!);
const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

export function weekLabel(weekStartDay: string): string {
  const format = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
  return `${format(weekStartDay)} – ${format(addDays(weekStartDay, 6))}`;
}

const SHELL_OPEN = `<!doctype html><html><body style="margin:0;padding:24px;background:#f1f2ef;font-family:Arial,sans-serif;color:#191917">
<div style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #d8d8d1;border-radius:12px;padding:26px;font-size:15px;line-height:1.55">`;
const SHELL_CLOSE = "</div></body></html>";

export type ParentEmail = { to: string; subject: string; text: string; html: string; headers?: Record<string, string> };

export function buildWeeklyEmail(input: { to: string; name: string; weekStart: string; summary: WeekSummary; unsubscribeUrl: string; oneClickUrl: string }): ParentEmail {
  const { name, summary } = input;
  const range = weekLabel(input.weekStart);
  const subject = summary.practised ? `${name}'s week: ${plural(summary.practised, "question")} practised` : `${name}'s week`;
  const marks = summary.grades && summary.grades.pepperAvailable > 0 ? Math.round((summary.grades.pepperEarned / summary.grades.pepperAvailable) * 100) : null;
  const selfMarked = summary.grades && summary.grades.got + summary.grades.partly + summary.grades.missed > 0
    ? `${summary.grades.got} got it · ${summary.grades.partly} partly · ${summary.grades.missed} missed` : null;
  const weak = summary.grades?.weakTopics.slice(0, 3) ?? [];
  const stats: [string, string][] = [];
  if (summary.practised) stats.push([String(summary.practised), summary.practised === 1 ? "question" : "questions"]);
  if (marks !== null) stats.push([`${marks}%`, "marks with Pepper"]);
  if (summary.streak) stats.push([plural(summary.streak, "week"), "streak"]);

  const text = [
    `${name}'s week (${range})`,
    "",
    summary.practised ? stats.map(([value, label]) => `${value} ${label}`).join(" · ") : `${name} didn't practise this week.`,
    ...(summary.banks.length ? ["", ...summary.banks.map((bank) => `${bank.name}: ${plural(bank.count, "question")}`)] : []),
    ...(selfMarked ? ["", `Self-marked: ${selfMarked}`] : []),
    ...(weak.length ? [`Topics to work on: ${weak.join(", ")}`] : []),
    "",
    `${name} turned on these updates. Unsubscribe: ${input.unsubscribeUrl}`,
  ].join("\n");

  const statCells = stats.map(([value, label]) => `<td style="padding:12px 16px 12px 0;vertical-align:top"><div style="font-size:24px;font-weight:700;line-height:1.1">${escapeHtml(value)}</div><div style="font-size:12px;color:#66645f">${escapeHtml(label)}</div></td>`).join("");
  const bankRows = summary.banks.map((bank) => `<tr><td style="padding:7px 0;border-bottom:1px solid #d8d8d1">${escapeHtml(bank.name)}</td><td style="padding:7px 0;border-bottom:1px solid #d8d8d1;text-align:right;color:#66645f">${escapeHtml(plural(bank.count, "question"))}</td></tr>`).join("");
  const html = `${SHELL_OPEN}
<h1 style="margin:0;font-family:Georgia,serif;font-weight:400;font-size:24px">${escapeHtml(name)}'s week</h1>
<p style="margin:2px 0 0;color:#66645f;font-size:13px">${escapeHtml(range)}</p>
${summary.practised
    ? `<table role="presentation" style="margin:16px 0;border-collapse:collapse;border-top:1px solid #d8d8d1;border-bottom:1px solid #d8d8d1;width:100%"><tr>${statCells}</tr></table>`
    : `<p style="margin:16px 0">${escapeHtml(name)} didn't practise this week.</p>`}
${bankRows ? `<table role="presentation" style="width:100%;border-collapse:collapse;font-size:14px">${bankRows}</table>` : ""}
${selfMarked ? `<p style="margin:16px 0 4px"><strong>Self-marked:</strong> ${escapeHtml(selfMarked)}</p>` : ""}
${weak.length ? `<p style="margin:${selfMarked ? "0" : "16px"} 0 4px"><strong>Topics to work on:</strong> ${escapeHtml(weak.join(", "))}</p>` : ""}
<p style="margin:20px 0 0;font-size:12px;color:#66645f">${escapeHtml(name)} turned on these updates. <a href="${escapeHtml(input.unsubscribeUrl)}" style="color:#66645f">Unsubscribe</a></p>
${SHELL_CLOSE}`;
  return {
    to: input.to,
    subject,
    text,
    html,
    // One-click unsubscribe (RFC 8058): mail apps POST to this URL; no sign-in.
    headers: { "List-Unsubscribe": `<${input.oneClickUrl}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
  };
}

export function buildConfirmEmail(input: { to: string; name: string; confirmUrl: string }): ParentEmail {
  const subject = `${input.name} wants to send you weekly practice updates`;
  const text = [
    `${input.name} asked us to email you a short summary of their past-paper practice on PastPaperPrep each Monday.`,
    "",
    `Yes, send me updates: ${input.confirmUrl}`,
    "",
    `Nothing is sent unless you confirm. If you don't know ${input.name}, ignore this email.`,
  ].join("\n");
  const html = `${SHELL_OPEN}
<p style="margin-top:0">${escapeHtml(input.name)} asked us to email you a short summary of their past-paper practice on PastPaperPrep each Monday.</p>
<p><a href="${escapeHtml(input.confirmUrl)}" style="display:inline-block;background:#2f5bea;color:#ffffff;text-decoration:none;font-weight:600;padding:11px 18px;border-radius:999px">Yes, send me updates</a></p>
<p style="color:#66645f;font-size:13px">Nothing is sent unless you confirm. If you don't know ${escapeHtml(input.name)}, ignore this email.</p>
${SHELL_CLOSE}`;
  return { to: input.to, subject, text, html };
}
