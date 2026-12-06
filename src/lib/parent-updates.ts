import { BANK_CATALOG } from "@/lib/catalog";
import { EMAIL_COLOURS, EMAIL_FONT, emailButton, emailDocument, emailHeading, emailPanel, emailParagraph, emailTicks, escapeHtml } from "@/lib/email-layout";
import { addDays, localDay, summarizePractice, validTimeZone, weekdayOf, weekStart, type PracticeRow } from "@/lib/practice-progress";
import type { PracticeWeekBank } from "@/lib/practice-results";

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

const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

export function weekLabel(weekStartDay: string): string {
  const format = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
  return `${format(weekStartDay)} – ${format(addDays(weekStartDay, 6))}`;
}

/** practice-results' per-bank week to the email's totals: self-grades, AI marks and up to 3 topics to work on. */
export function weekGradesFrom(banks: readonly PracticeWeekBank[]): WeekGrades | null {
  const grades: WeekGrades = { got: 0, partly: 0, missed: 0, pepperEarned: 0, pepperAvailable: 0, weakTopics: [] };
  for (const bank of banks) {
    grades.got += bank.got;
    grades.partly += bank.partly;
    grades.missed += bank.missed;
    grades.pepperEarned += bank.pepper.earned;
    grades.pepperAvailable += bank.pepper.available;
  }
  const topics = banks.flatMap((bank) => bank.weakTopics.map((topic) => topic.topic));
  grades.weakTopics = [...new Set(topics)].slice(0, 3);
  return grades.got + grades.partly + grades.missed + grades.pepperAvailable > 0 ? grades : null;
}

export type ParentEmail = { to: string; subject: string; text: string; html: string; headers?: Record<string, string> };

const C = EMAIL_COLOURS;
const F = `font-family:${EMAIL_FONT};`;
const label = (text: string, margin = "4px 0 10px") => `<p style="margin:${margin};${F}font-size:13px;line-height:1.3;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:${C.muted}">${escapeHtml(text)}</p>`;

function statTiles(stats: readonly [string, string][]): string {
  // The tint sits on the cells so every tile in the row is the same height; spacer cells keep the gaps.
  const cells = stats.map(([value, caption], index) => (index ? `<td width="8" style="font-size:1px;line-height:1px">&nbsp;</td>` : "")
    + `<td valign="top" style="padding:14px 14px 13px;border-radius:12px;background:${C.page}">`
    + `<div style="${F}font-size:28px;line-height:1.1;font-weight:700;letter-spacing:-0.02em;color:${C.ink}">${escapeHtml(value)}</div>`
    + `<div style="margin-top:4px;${F}font-size:14px;line-height:1.35;color:${C.muted}">${escapeHtml(caption)}</div></td>`).join("");
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 24px"><tr>${cells}</tr></table>`;
}

/** Right / partly / missed as one bar, so a parent sees the balance at a glance. */
function gradeBar(got: number, partly: number, missed: number): string {
  const total = got + partly + missed;
  const parts = ([[got, C.success], [partly, C.amber], [missed, C.danger]] as const).filter(([count]) => count > 0);
  const cells = parts.map(([count, colour]) => `<td width="${Math.max(1, Math.round((count / total) * 100))}%" style="height:10px;line-height:10px;font-size:1px;background:${colour}">&nbsp;</td>`).join("");
  const dot = (colour: string) => `<span style="display:inline-block;width:9px;height:9px;border-radius:5px;background:${colour};margin-right:6px"></span>`;
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 10px;border-radius:5px;overflow:hidden;border-collapse:separate"><tr>${cells}</tr></table>`
    + `<p style="margin:0 0 24px;${F}font-size:15px;line-height:1.5;color:${C.body}">${dot(C.success)}${got} right&nbsp;&nbsp; ${dot(C.amber)}${partly} partly&nbsp;&nbsp; ${dot(C.danger)}${missed} missed</p>`;
}

export function buildWeeklyEmail(input: { to: string; name: string; weekStart: string; summary: WeekSummary; unsubscribeUrl: string; oneClickUrl: string }): ParentEmail {
  const { name, summary } = input;
  const range = weekLabel(input.weekStart);
  const subject = summary.practised ? `${name}'s week: ${plural(summary.practised, "question")} practised` : `${name}'s week`;
  const marks = summary.grades && summary.grades.pepperAvailable > 0 ? Math.round((summary.grades.pepperEarned / summary.grades.pepperAvailable) * 100) : null;
  const selfMarked = summary.grades && summary.grades.got + summary.grades.partly + summary.grades.missed > 0 ? summary.grades : null;
  const weak = summary.grades?.weakTopics.slice(0, 3) ?? [];
  const stats: [string, string][] = [];
  if (summary.practised) stats.push([String(summary.practised), summary.practised === 1 ? "question practised" : "questions practised"]);
  if (summary.streak) stats.push([String(summary.streak), summary.streak === 1 ? "week in a row" : "weeks in a row"]);
  if (marks !== null) stats.push([`${marks}%`, "AI-marked score"]);

  const text = [
    `${name}'s week (${range})`,
    "",
    summary.practised ? stats.map(([value, caption]) => `${value} ${caption}`).join(" · ") : `${name} didn't practise on PastPaperPrep this week. If it stays quiet, these emails pause after three weeks.`,
    ...(selfMarked ? ["", `How ${name} marked their answers: ${selfMarked.got} right, ${selfMarked.partly} partly, ${selfMarked.missed} missed`] : []),
    ...(summary.banks.length ? ["", "By subject:", ...summary.banks.map((bank) => `${bank.name}: ${plural(bank.count, "question")}`)] : []),
    ...(weak.length ? ["", `Topics to work on: ${weak.join(", ")}`] : []),
    "",
    `You're getting this because ${name} turned on weekly updates and you said yes. Unsubscribe: ${input.unsubscribeUrl}`,
    "Questions? hello@pastpaperprep.com",
  ].join("\n");

  const bankRows = summary.banks.map((bank, index) => `<tr><td style="padding:11px 0;${index ? `border-top:1px solid ${C.line};` : ""}${F}font-size:16px;line-height:1.4;color:${C.ink}">${escapeHtml(bank.name)}</td>`
    + `<td align="right" style="padding:11px 0;${index ? `border-top:1px solid ${C.line};` : ""}${F}font-size:16px;line-height:1.4;color:${C.muted};white-space:nowrap">${escapeHtml(plural(bank.count, "question"))}</td></tr>`).join("");
  const topicRows = weak.map((topic) => `<tr><td width="20" valign="top" style="padding:3px 0 7px"><span style="display:inline-block;width:8px;height:8px;margin-top:8px;border-radius:4px;background:${C.amber}"></span></td>`
    + `<td style="padding:3px 0 7px;${F}font-size:16px;line-height:1.5;color:${C.body}">${escapeHtml(topic)}</td></tr>`).join("");

  const body = emailHeading(`${name}'s week`)
    + emailParagraph(escapeHtml(range), { muted: true, size: 15, margin: "0 0 22px" })
    + (summary.practised
      ? statTiles(stats)
        + (selfMarked ? label(`How ${name} marked their answers`) + gradeBar(selfMarked.got, selfMarked.partly, selfMarked.missed) : "")
        + (bankRows ? label("By subject", "0 0 2px") + `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 22px">${bankRows}</table>` : "")
        + (weak.length ? label("Topics to work on") + `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 4px">${topicRows}</table>` : "")
      : emailPanel(emailParagraph(`${escapeHtml(name)} didn't practise on PastPaperPrep this week.`, { margin: "0 0 4px" })
        + emailParagraph("If it stays quiet, these emails pause after three weeks.", { muted: true, size: 15, margin: "0" }), { tint: C.page, margin: "0" }));

  return {
    to: input.to,
    subject,
    text,
    html: emailDocument({
      title: subject,
      preheader: summary.practised ? `${range} · ${stats.map(([value, caption]) => `${value} ${caption}`).join(" · ")}` : `${range} · a quiet week`,
      body,
      footer: `You're getting this because ${escapeHtml(name)} turned on weekly updates and you said yes. <a href="${escapeHtml(input.unsubscribeUrl)}" style="color:${C.muted}">Unsubscribe</a>`,
    }),
    // One-click unsubscribe (RFC 8058): mail apps POST to this URL; no sign-in.
    headers: { "List-Unsubscribe": `<${input.oneClickUrl}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
  };
}

/** What the weekly email holds, for the confirm email and page. */
export const PARENT_UPDATE_CONTENTS: readonly string[] = [
  "Questions practised in each subject",
  "How they marked their answers",
  "Topics to work on",
];

export function buildConfirmEmail(input: { to: string; name: string; confirmUrl: string }): ParentEmail {
  const subject = `${input.name} wants to send you weekly practice updates`;
  const text = [
    `Get ${input.name}'s weekly practice update?`,
    "",
    `${input.name} asked us to email you a short summary of their past-paper practice on PastPaperPrep every Monday:`,
    ...PARENT_UPDATE_CONTENTS.map((line) => `- ${line}`),
    "",
    `Yes, send me updates: ${input.confirmUrl}`,
    "",
    `Nothing is sent unless you confirm, and every update has a one-click unsubscribe. Don't know ${input.name}? Ignore this email.`,
    "",
    "Questions? hello@pastpaperprep.com",
  ].join("\n");
  const html = emailDocument({
    title: subject,
    preheader: "One short email each Monday. Nothing is sent until you confirm.",
    body: emailHeading(`Get ${input.name}'s weekly practice update?`)
      + emailParagraph(`${escapeHtml(input.name)} asked us to email you a short summary of their past-paper practice on PastPaperPrep every Monday:`, { margin: "0 0 14px" })
      + emailTicks(PARENT_UPDATE_CONTENTS)
      + emailButton(input.confirmUrl, "Yes, send me updates")
      + emailParagraph(`Nothing is sent unless you confirm, and every update has a one-click unsubscribe. Don't know ${escapeHtml(input.name)}? Ignore this email.`, { muted: true, size: 14, margin: "0" }),
  });
  return { to: input.to, subject, text, html };
}
