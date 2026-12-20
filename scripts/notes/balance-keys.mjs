#!/usr/bin/env node
// Spread multiple-choice keys evenly across option positions in a course's authored lessons.
//
// Writers put the key first almost every time, so a student who always picks the first option scores
// nearly full marks. This moves each check's key to a position chosen once, in the lesson JSON, so the
// page renders the same order every time (no reshuffle on rerender). Distractors keep their relative
// order, so the gate's "distractor N rejected" receipts still line up. Positions come from a hash of the
// check id: checks with the same option count are ranked by hash and dealt positions in turn, which
// balances the counts without putting keys in a visible cycle through a lesson.
//
// Usage: node scripts/notes/balance-keys.mjs --course <slug> [--check]
//   --check  report the distribution and exit 1 if it is unbalanced, without writing anything.
// Explanations that name a position ("the second option") need a hand edit afterwards: the script lists them.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
const course = args[args.indexOf("--course") + 1];
const checkOnly = args.includes("--check");
if (!course || args.indexOf("--course") < 0) {
  console.error("usage: balance-keys.mjs --course <slug> [--check]");
  process.exit(2);
}

const dir = path.join("src/content/notes", course, "lessons");
const files = readdirSync(dir).filter((name) => name.endsWith(".json")).sort();

function* checks(node) {
  if (Array.isArray(node)) for (const child of node) yield* checks(child);
  else if (node && typeof node === "object") {
    if (node.type === "check" && Array.isArray(node.options)) yield node;
    for (const value of Object.values(node)) yield* checks(value);
  }
}

const lessons = files.map((name) => {
  const file = path.join(dir, name);
  const text = readFileSync(file, "utf8");
  return { file, name, text, data: JSON.parse(text) };
});

const all = lessons.flatMap((lesson) => [...checks(lesson.data)].map((check) => ({ lesson, check })));
const keyIndex = (check) => check.options.findIndex((option) => option.correct);
const distribution = () => {
  const byCount = {};
  for (const { check } of all) {
    const n = check.options.length;
    byCount[n] ??= Array(n).fill(0);
    byCount[n][keyIndex(check)] += 1;
  }
  return byCount;
};
// Balanced: every position holds between half and one and a half times its fair share.
const balanced = (byCount) => Object.entries(byCount).every(([n, counts]) => {
  const total = counts.reduce((a, b) => a + b, 0);
  const fair = total / Number(n);
  return total < Number(n) * 4 || counts.every((count) => count >= fair * 0.5 && count <= fair * 1.5);
});

if (checkOnly) {
  const byCount = distribution();
  console.log(JSON.stringify(byCount));
  process.exit(balanced(byCount) ? 0 : 1);
}

const moved = new Map();
const hash = (id) => createHash("sha256").update(`${course}:${id}`).digest("hex");
const groups = new Map();
for (const entry of all) {
  if (entry.check.options.filter((option) => option.correct).length !== 1) continue;
  const n = entry.check.options.length;
  if (!groups.has(n)) groups.set(n, []);
  groups.get(n).push(entry);
}
for (const [n, entries] of groups) {
  entries.sort((a, b) => hash(`${a.lesson.name}:${a.check.id}`).localeCompare(hash(`${b.lesson.name}:${b.check.id}`)));
  entries.forEach(({ check }, rank) => {
    const key = check.options[keyIndex(check)];
    const distractors = check.options.filter((option) => !option.correct);
    const target = rank % n;
    const order = check.options.map((_, index) => index).filter((index) => !check.options[index].correct);
    order.splice(target, 0, keyIndex(check));
    if (order.some((from, to) => from !== to)) moved.set(check, order);
    check.options = [...distractors.slice(0, target), key, ...distractors.slice(target)];
  });
}

// Move the option entries inside the original text, so the rest of the file keeps its exact formatting
// (some lessons keep short arrays on one line). Falls back to a full rewrite, and says so, if the patch
// doesn't parse back to exactly the reordered data.
const lastNonSpace = (text, i) => { while (/\s/.test(text[i])) i--; return i; };
function optionSpans(text, open) {
  const spans = [];
  let depth = 0, inString = false, start = -1;
  for (let i = open; i < text.length; i++) {
    const c = text[i];
    if (inString) { if (c === "\\") i++; else if (c === '"') inString = false; continue; }
    if (depth === 1 && start < 0 && !/[\s,\]]/.test(c)) start = i;
    if (c === '"') { inString = true; continue; }
    if (c === "[" || c === "{") { depth++; continue; }
    if (c === "]" || c === "}") {
      depth--;
      if (depth === 0) { if (start >= 0) spans.push([start, lastNonSpace(text, i - 1) + 1]); return spans; }
      continue;
    }
    if (c === "," && depth === 1) { spans.push([start, lastNonSpace(text, i - 1) + 1]); start = -1; }
  }
  return null;
}
const escapeRe = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function patchText(lesson) {
  let text = lesson.text;
  for (const check of checks(lesson.data)) {
    const order = moved.get(check);
    if (!order) continue;
    const anchors = [...text.matchAll(new RegExp(`"id"\\s*:\\s*${escapeRe(JSON.stringify(check.id))}`, "g"))];
    if (anchors.length !== 1) return null;
    const optionsKey = /"options"\s*:\s*\[/g;
    optionsKey.lastIndex = anchors[0].index;
    const found = optionsKey.exec(text);
    if (!found) return null;
    const spans = optionSpans(text, found.index + found[0].length - 1);
    if (!spans || spans.length !== order.length) return null;
    const pieces = spans.map(([a, b]) => text.slice(a, b));
    let out = text.slice(0, spans[0][0]);
    spans.forEach(([, end], to) => {
      out += pieces[order[to]];
      if (to + 1 < spans.length) out += text.slice(end, spans[to + 1][0]);
    });
    text = out + text.slice(spans[spans.length - 1][1]);
  }
  return JSON.stringify(JSON.parse(text)) === JSON.stringify(lesson.data) ? text : null;
}

const positional = /\b(first|second|third|fourth|last|top|bottom) (option|answer|choice)\b|\boption [A-D]\b|; the last\b|\bthe (first|second|third|last) (gives|shows|is|names|states)\b|\bonly the (first|second|third|last)\b|\bthe next two\b/i;
for (const lesson of lessons) {
  const patched = patchText(lesson);
  if (patched === null) console.log(`rewrote whole file (text patch failed): ${lesson.name}`);
  const out = patched ?? JSON.stringify(lesson.data, null, 2) + (lesson.text.endsWith("\n") ? "\n" : "");
  if (out !== lesson.text) writeFileSync(lesson.file, out);
  for (const check of checks(lesson.data)) {
    for (const field of ["explain", "hint", "prompt"]) {
      if (positional.test(check[field] ?? "")) console.log(`check wording: ${lesson.name} ${check.id} ${field}`);
    }
  }
}
console.log(JSON.stringify(distribution()));
