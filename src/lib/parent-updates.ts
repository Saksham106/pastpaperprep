import { BANK_CATALOG } from "@/lib/catalog";
import { EMAIL_COLOURS, EMAIL_FONT, emailButton, emailDocument, emailHeading, emailPanel, emailParagraph, emailTicks, escapeHtml } from "@/lib/email-layout";
import { parentBankName } from "@/lib/parent-pay";
import { addDays, localDay, summarizePractice, validTimeZone, weekdayOf, weekStart, type PracticeRow } from "@/lib/practice-progress";
import { latestResults, type PracticeResultRow } from "@/lib/practice-results";

/**
 * Weekly parent update: the rules and the email, no I/O. Minimal on purpose (students may be minors):
 * a first name, counts, subject names, the streak and one plain line on how it went. Never scores,
 * topics, question text, times, the student's email or plan, or links into their account.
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

/**
 * This week's graded questions (latest result per question, self or Pepper). `questions` lets a
 * revisited question count as practice even when its first attempt was in an earlier week.
 */
export type WeekGrades = { got: number; partly: number; missed: number; questions: { bank: string; questionId: string; day: string }[] };

export type WeekSummary = {
  practised: number;
  /** Local days with any practice in the week. */
  days: number;
  banks: { name: string; count: number }[];
  /** Null when the student has streaks turned off. */
  streak: number | null;
  grades: WeekGrades | null;
};

const bankName = (slug: string) => { const bank = BANK_CATALOG.find((entry) => entry.slug === slug); return bank ? parentBankName(bank) : null; };

export function summariseWeek(rows: readonly PracticeRow[], options: { weekStart: string; timeZone: string; now: Date; streaksOn: boolean; grades?: WeekGrades | null }): WeekSummary {
  const timeZone = validTimeZone(options.timeZone);
  const end = addDays(options.weekStart, 7);
  // Every question touched this week: first attempts plus questions graded this week, each counted once.
  const touched = new Map<string, { name: string; day: string }>();
  const touch = (bank: string, questionId: string, day: string) => {
    if (day < options.weekStart || day >= end) return;
    const name = bankName(bank);
    const key = `${bank}:${questionId}`;
    if (!name) return;
    const current = touched.get(key);
    if (!current || day < current.day) touched.set(key, { name, day });
  };
  for (const row of rows) touch(row.bank, row.questionId, localDay(row.at, timeZone));
  for (const question of options.grades?.questions ?? []) touch(question.bank, question.questionId, question.day);
  const counts = new Map<string, number>();
  const days = new Set<string>();
  for (const { name, day } of touched.values()) {
    days.add(day);
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  const banks = [...counts].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  const streak = options.streaksOn ? summarizePractice(rows, { now: options.now, timeZone }).streak : null;
  const grades = options.grades && options.grades.got + options.grades.partly + options.grades.missed > 0 ? options.grades : null;
  return { practised: touched.size, days: days.size, banks, streak, grades };
}

const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

export function weekLabel(weekStartDay: string): string {
  const format = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
  return `${format(weekStartDay)} – ${format(addDays(weekStartDay, 6))}`;
}

/** This week's latest result per question, in the student's zone. Null when nothing was graded. */
export function weekGradesFrom(results: readonly PracticeResultRow[], { weekStart, timeZone }: { weekStart: string; timeZone: string }): WeekGrades | null {
  const zone = validTimeZone(timeZone);
  const end = addDays(weekStart, 7);
  const inWeek = results.filter((row) => { const day = localDay(row.at, zone); return day >= weekStart && day < end; });
  const grades: WeekGrades = { got: 0, partly: 0, missed: 0, questions: [] };
  for (const row of latestResults(inWeek).values()) {
    grades[row.grade] += 1;
    grades.questions.push({ bank: row.bank, questionId: row.questionId, day: localDay(row.at, zone) });
  }
  return grades.questions.length ? grades : null;
}

/** Fewer graded answers than this and the email says nothing about how it went. */
export const MIN_GRADED_FOR_VERDICT = 3;

/**
 * One plain line on how the week went, with no numbers: right = 1, partly = ½. Kind on purpose: the
 * parent gets the gist, the student keeps the detail on their own Progress page.
 */
export function weekVerdict(name: string, grades: WeekGrades | null): { tone: "good" | "steady" | "hard"; line: string } | null {
  const graded = grades ? grades.got + grades.partly + grades.missed : 0;
  if (!grades || graded < MIN_GRADED_FOR_VERDICT) return null;
  const score = (grades.got + grades.partly / 2) / graded;
  if (score >= 0.7) return { tone: "good", line: `Based on their scores, we think ${name} did well this week.` };
  if (score >= 0.4) return { tone: "steady", line: `Based on their scores, ${name} is making steady progress.` };
  return { tone: "hard", line: `${name} took on some tough questions this week. Going back over them is the best next step.` };
}

export type ParentEmail = { to: string; subject: string; text: string; html: string; headers?: Record<string, string> };

const C = EMAIL_COLOURS;
const F = `font-family:${EMAIL_FONT};`;
const label = (text: string, margin = "4px 0 2px") => `<p style="margin:${margin};${F}font-size:13px;line-height:1.3;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:${C.muted}">${escapeHtml(text)}</p>`;

export function buildWeeklyEmail(input: { to: string; name: string; weekStart: string; summary: WeekSummary; unsubscribeUrl: string; oneClickUrl: string }): ParentEmail {
  const { name, summary } = input;
  const range = weekLabel(input.weekStart);
  const subject = summary.practised ? `${name}'s week: ${plural(summary.practised, "question")} practised` : `${name}'s week`;
  const days = Math.max(1, summary.days);
  const lead = `${name} practised on ${plural(days, "day")} this week and answered ${plural(summary.practised, "question")}.`
    + (summary.streak && summary.streak > 1 ? ` That's ${summary.streak} weeks in a row.` : "");
  const verdict = summary.practised ? weekVerdict(name, summary.grades) : null;
  const quiet = `${name} didn't practise on PastPaperPrep this week.`;
  const pause = "If it stays quiet, these emails pause after three weeks.";

  const text = [
    `${name}'s week (${range})`,
    "",
    summary.practised ? lead : `${quiet} ${pause}`,
    ...(verdict ? ["", verdict.line] : []),
    ...(summary.banks.length ? ["", "Subjects:", ...summary.banks.map((bank) => `${bank.name}: ${plural(bank.count, "question")}`)] : []),
    "",
    `You're getting this because ${name} turned on weekly updates and you said yes. Unsubscribe: ${input.unsubscribeUrl}`,
    "Questions? hello@pastpaperprep.com",
  ].join("\n");

  const bankRows = summary.banks.map((bank, index) => `<tr><td style="padding:11px 16px 11px 0;${index ? `border-top:1px solid ${C.line};` : ""}${F}font-size:16px;line-height:1.4;color:${C.ink}">${escapeHtml(bank.name)}</td>`
    + `<td align="right" style="padding:11px 0;${index ? `border-top:1px solid ${C.line};` : ""}${F}font-size:16px;line-height:1.4;color:${C.muted};white-space:nowrap">${escapeHtml(plural(bank.count, "question"))}</td></tr>`).join("");
  const verdictPanel = verdict
    ? emailPanel(`<p style="margin:0;${F}font-size:17px;line-height:1.5;color:${C.ink}">${verdict.tone === "good" ? `<span style="color:${C.success};font-weight:700">&#10003;&nbsp;</span>` : ""}${escapeHtml(verdict.line)}</p>`,
      { tint: verdict.tone === "good" ? C.successSoft : C.page, margin: "0 0 24px" })
    : "";

  const body = emailHeading(`${name}'s week`)
    + emailParagraph(escapeHtml(range), { muted: true, size: 15, margin: "0 0 20px" })
    + (summary.practised
      ? emailParagraph(escapeHtml(lead), { margin: "0 0 20px" })
        + verdictPanel
        + (bankRows ? label("Subjects") + `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 4px">${bankRows}</table>` : "")
      : emailPanel(emailParagraph(escapeHtml(quiet), { margin: "0 0 4px" })
        + emailParagraph(pause, { muted: true, size: 15, margin: "0" }), { tint: C.page, margin: "0" }));

  return {
    to: input.to,
    subject,
    text,
    html: emailDocument({
      title: subject,
      preheader: summary.practised ? `${range} · ${plural(summary.practised, "question")} on ${plural(days, "day")}` : `${range} · a quiet week`,
      body,
      footer: `You're getting this because ${escapeHtml(name)} turned on weekly updates and you said yes. <a href="${escapeHtml(input.unsubscribeUrl)}" style="color:${C.muted}">Unsubscribe</a>`,
    }),
    // One-click unsubscribe (RFC 8058): mail apps POST to this URL; no sign-in.
    headers: { "List-Unsubscribe": `<${input.oneClickUrl}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
  };
}

/** What the weekly email holds, for the confirm email and page. */
export const PARENT_UPDATE_CONTENTS: readonly string[] = [
  "How many days and questions they practised",
  "Which subjects they worked on",
  "How it went, in one line",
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
