/**
 * Client-safe parser for predicted-paper text (Markdown subset + LaTeX): paragraphs, $$display$$ maths, pipe tables and
 * lists, with **bold** inline. Never throws: student-facing text must always render, at worst as plain text.
 * Inline `$…$` maths stays in the text for MathHtml; a lone or currency `$` is escaped as `\$`.
 */

export type Block =
  | { kind: 'paragraph'; lines: string[] }
  | { kind: 'math'; tex: string }
  | { kind: 'table'; rows: string[][] }
  | { kind: 'list'; ordered: boolean; items: string[] };

export type InlineRun = { text: string; bold: boolean };

const LIST_ITEM = /^\s*(\d+\.|[-*])\s+/;
const TABLE_ROW = /^\s*\|.*\|\s*$/;
const TABLE_SEPARATOR = /^\s*\|[\s|:-]+\|\s*$/;

export function toBlocks(text: string): Block[] {
  const blocks: Block[] = [];
  // Display maths becomes its own line so it splits out of any paragraph.
  const lines = text.replace(/\r\n?/g, '\n').replace(/\$\$([\s\S]+?)\$\$/g, (_, tex: string) => `\n\u0000${tex.trim().replace(/\n/g, ' ')}\n`).split('\n');
  let paragraph: string[] = [];
  const flush = () => { if (paragraph.length) blocks.push({ kind: 'paragraph', lines: paragraph }); paragraph = []; };
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (line.startsWith('\u0000')) { flush(); blocks.push({ kind: 'math', tex: line.slice(1) }); continue; }
    if (!line.trim()) { flush(); continue; }
    if (TABLE_ROW.test(line)) {
      flush();
      const rows: string[][] = [];
      for (; i < lines.length && TABLE_ROW.test(lines[i]); i += 1) {
        if (!TABLE_SEPARATOR.test(lines[i])) rows.push(lines[i].trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim()));
      }
      i -= 1;
      blocks.push({ kind: 'table', rows });
      continue;
    }
    if (LIST_ITEM.test(line)) {
      flush();
      const ordered = /^\s*\d+\./.test(line);
      const items: string[] = [];
      for (; i < lines.length && LIST_ITEM.test(lines[i]) && /^\s*\d+\./.test(lines[i]) === ordered; i += 1) items.push(lines[i].replace(LIST_ITEM, ''));
      i -= 1;
      blocks.push({ kind: 'list', ordered, items });
      continue;
    }
    paragraph.push(line.trim());
  }
  flush();
  return blocks;
}

/** A `$` that opens maths: a closing `$` exists and the span doesn't read like a price followed by words ("$12 or $"). */
function escapeLoneDollars(text: string): string {
  let out = '';
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (c === '\\') { out += text.slice(i, i + 2); i += 1; continue; }
    if (c !== '$') { out += c; continue; }
    let end = i + 1;
    while (end < text.length && text[end] !== '$') end += text[end] === '\\' ? 2 : 1;
    const inner = text.slice(i + 1, end);
    // Words inside braces (\text{ cm}) are part of the maths, so only words outside braces suggest a price.
    const currency = end >= text.length || !inner.trim() || (/^\d/.test(inner) && /\s[A-Za-z]{2,}\b/.test(inner.replace(/\{[^{}]*\}/g, '')));
    if (currency) { out += '\\$'; continue; }
    out += text.slice(i, end + 1);
    i = end;
  }
  return out;
}

export function inlineRuns(text: string): InlineRun[] {
  const safe = escapeLoneDollars(text);
  const runs: InlineRun[] = [];
  let buffer = '';
  let bold = false;
  let inMath = false;
  const push = () => { if (buffer) runs.push({ text: buffer, bold }); buffer = ''; };
  for (let i = 0; i < safe.length; i += 1) {
    const c = safe[i];
    if (c === '\\') { buffer += safe.slice(i, i + 2); i += 1; continue; }
    if (c === '$') inMath = !inMath;
    if (!inMath && c === '*' && safe[i + 1] === '*') {
      // Only a pair that closes later counts as bold.
      if (bold || safe.indexOf('**', i + 2) !== -1) { push(); bold = !bold; i += 1; continue; }
    }
    buffer += c;
  }
  push();
  return runs;
}
