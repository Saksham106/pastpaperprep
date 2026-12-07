// Pepper's replies are Markdown-like text. This turns them into a small, safe tree that the chat draws with React:
// headings, paragraphs, bullet and numbered lists (nested), tables, quotes, code, rules and $$display maths$$, with
// **bold**, *italic*, `code`, links and $inline maths$ inside. No HTML is ever passed through, and anything inside
// $...$ is left to the maths renderer untouched (so `*`, `_` and `|` in a formula are never read as formatting).
//
// It runs on every streamed word, so it is a single pass with no backtracking over the whole text, and half-finished
// structures (a table whose separator hasn't arrived yet, an unclosed **) simply show as text until they complete.

export type Inline =
  | { kind: "text"; text: string }
  | { kind: "strong" | "em"; children: Inline[] }
  | { kind: "code"; text: string }
  | { kind: "link"; href: string; children: Inline[] };

export type ListItem = { text: string; children: Block[] };
export type Align = "left" | "center" | "right" | null;

export type Block =
  | { kind: "p"; text: string }
  | { kind: "heading"; level: 2 | 3 | 4; text: string }
  | { kind: "math"; text: string }
  | { kind: "list"; ordered: boolean; start: number; items: ListItem[] }
  | { kind: "table"; align: Align[]; header: string[]; rows: string[][] }
  | { kind: "quote"; blocks: Block[] }
  | { kind: "code"; text: string }
  | { kind: "hr" };

// ---------- Inline ----------

/** The index just past a `$...$` span starting at `start`, or -1 when it isn't closed on this text. */
function mathEnd(text: string, start: number): number {
  const double = text[start + 1] === "$";
  const open = double ? 2 : 1;
  for (let index = start + open; index < text.length; index += 1) {
    if (text[index] === "\\") { index += 1; continue; }
    if (text[index] === "$") {
      if (!double) return index + 1;
      if (text[index + 1] === "$") return index + 2;
    }
  }
  return -1;
}

/** Where `marker` next closes, skipping escapes, inline code and maths; -1 if it never does. */
function findClose(text: string, from: number, marker: string): number {
  for (let index = from; index < text.length; index += 1) {
    const char = text[index];
    if (char === "\\") { index += 1; continue; }
    if (char === "`" && marker !== "`") {
      const end = text.indexOf("`", index + 1);
      if (end < 0) return -1;
      index = end;
      continue;
    }
    if (char === "$" && marker !== "$") {
      const end = mathEnd(text, index);
      if (end < 0) return -1;
      index = end - 1;
      continue;
    }
    if (text.startsWith(marker, index)) return index;
  }
  return -1;
}

const WORD = /[\p{L}\p{N}]/u;
/** A path on this site, a mailto link, or an https link: nothing else becomes a link. */
export function safeHref(href: string): string | null {
  const trimmed = href.trim();
  if (/^\/(?!\/)[^\s]*$/.test(trimmed)) return trimmed;
  if (/^mailto:[^\s@]+@[^\s@]+$/i.test(trimmed)) return trimmed;
  if (/^https:\/\/[^\s/]+\.[^\s]+$/i.test(trimmed)) return trimmed;
  return null;
}

export function parseInline(text: string): Inline[] {
  const out: Inline[] = [];
  let buffer = "";
  const push = (node: Inline) => {
    if (buffer) out.push({ kind: "text", text: buffer });
    buffer = "";
    out.push(node);
  };
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (char === "\\" && index + 1 < text.length) {
      // Keep escapes for the maths renderer (\$ is a literal dollar there); drop the backslash before Markdown marks.
      const next = text[index + 1];
      buffer += /[*_`[\]|#]/.test(next) ? next : char + next;
      index += 1;
      continue;
    }
    if (char === "$") {
      const end = mathEnd(text, index);
      if (end > 0) { buffer += text.slice(index, end); index = end - 1; continue; }
    }
    if (char === "`") {
      const end = text.indexOf("`", index + 1);
      if (end > index + 1) { push({ kind: "code", text: text.slice(index + 1, end) }); index = end; continue; }
    }
    if (text.startsWith("**", index) || text.startsWith("__", index)) {
      const marker = text.slice(index, index + 2);
      const end = findClose(text, index + 2, marker);
      if (end > index + 2) { push({ kind: "strong", children: parseInline(text.slice(index + 2, end)) }); index = end + 1; continue; }
    }
    if ((char === "*" || char === "_") && text[index + 1] !== " " && text[index + 1] !== char) {
      // _snake_case_ and 2*3*4 aren't emphasis: underscores need a non-word on both outer sides.
      const before = text[index - 1] ?? " ";
      if (char === "*" || !WORD.test(before)) {
        const end = findClose(text, index + 1, char);
        const after = text[end + 1] ?? " ";
        if (end > index + 1 && text[end - 1] !== " " && (char === "*" || !WORD.test(after)) && !(char === "*" && /\d/.test(before) && /\d/.test(text[index + 1]))) {
          push({ kind: "em", children: parseInline(text.slice(index + 1, end)) });
          index = end;
          continue;
        }
      }
    }
    if (char === "[") {
      const close = findClose(text, index + 1, "]");
      if (close > index && text[close + 1] === "(") {
        const end = text.indexOf(")", close + 2);
        const href = end > 0 ? safeHref(text.slice(close + 2, end)) : null;
        if (href) { push({ kind: "link", href, children: parseInline(text.slice(index + 1, close)) }); index = end; continue; }
      }
    }
    buffer += char;
  }
  if (buffer) out.push({ kind: "text", text: buffer });
  return out;
}

// ---------- Blocks ----------

const BULLET = /^(\s*)(?:[-*+•])\s+(.*)$/;
const NUMBERED = /^(\s*)(\d{1,3})[.)]\s+(.*)$/;
/** Marking replies list mark points as "✓ B1 ..." / "✗ M1 ...", with or without a bullet in front. */
const MARK_POINT_LINE = /^(\s*)([✓✔✗✘].*)$/;
const HEADING = /^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/;
const HR = /^\s{0,3}(?:-{3,}|\*{3,}|_{3,})\s*$/;
const FENCE = /^\s*(```|~~~)/;
const TABLE_SEPARATOR = /^\s*\|?\s*:?-{1,}:?\s*(?:\|\s*:?-{1,}:?\s*)*\|?\s*$/;

const PRICE_NUMBER = /^(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?/;

/**
 * Escapes the dollars that are prices, so "$6 a month or $48 a year" stays text. Everything else is left to the inline
 * maths splitter exactly as before (`$x = 2 $` and `$ 2x+3=7 $` still typeset).
 * A price is `$` then a number, then the end, a word ("$6 a month"), "/word" ("$6/month"), a range ("$6–$48") or
 * punctuation that isn't a decimal ("$5." "$5,") or a table cell's pipe ("$5 |"). A number followed by maths ("$2x$", "$2 + 3$", "$15\,450$") isn't one.
 */
export function escapePriceDollars(text: string): string {
  let out = "";
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (char === "\\" && index + 1 < text.length) { out += text.slice(index, index + 2); index += 1; continue; }
    if (char !== "$" || text[index + 1] === "$" || text[index - 1] === "$") { out += char; continue; }
    const number = PRICE_NUMBER.exec(text.slice(index + 1));
    if (!number) { out += char; continue; }
    const after = text.slice(index + 1 + number[0].length);
    const spaced = after.trimStart();
    const price = after === ""
      || /^[.,;:!?)\]|](?!\d)/.test(after)
      || /^\/[A-Za-z]/.test(after)
      || /^\s*(?:[–—]|-\s*\$)/.test(after)
      // A table cell ends at a pipe: "| $5 | $10 |" is two prices, never one formula.
      || (spaced !== after && (spaced === "" || /^[A-Za-z|]/.test(spaced)));
    out += price ? "\\$" : char;
  }
  return out;
}

/** Splits a table row on its pipes, leaving pipes inside maths, code or escapes (|x| in a formula) alone. */
export function splitRow(line: string): string[] {
  // Prices first, so "$5 | $10" is two cells rather than one "$5 | $" formula.
  let text = escapePriceDollars(line.trim());
  if (text.startsWith("|")) text = text.slice(1);
  if (text.endsWith("|") && !text.endsWith("\\|")) text = text.slice(0, -1);
  const cells: string[] = [];
  let cell = "";
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (char === "\\" && index + 1 < text.length) { cell += char + text[index + 1]; index += 1; continue; }
    if (char === "$") {
      const end = mathEnd(text, index);
      if (end > 0) { cell += text.slice(index, end); index = end - 1; continue; }
    }
    if (char === "`") {
      const end = text.indexOf("`", index + 1);
      if (end > 0) { cell += text.slice(index, end + 1); index = end; continue; }
    }
    if (char === "|") { cells.push(cell.trim()); cell = ""; continue; }
    cell += char;
  }
  cells.push(cell.trim());
  return cells;
}

const isTableRow = (line: string) => line.includes("|") && splitRow(line).length > 1;
const indentOf = (line: string) => line.replace(/\t/g, "    ").match(/^ */)![0].length;

type ListLine = { indent: number; ordered: boolean; number: number; text: string };
function listLine(line: string): ListLine | null {
  const numbered = NUMBERED.exec(line);
  if (numbered) return { indent: indentOf(numbered[1]), ordered: true, number: Number(numbered[2]), text: numbered[3] };
  const bullet = BULLET.exec(line) ?? MARK_POINT_LINE.exec(line);
  if (bullet && !HR.test(line)) return { indent: indentOf(bullet[1]), ordered: false, number: 1, text: bullet[2] };
  return null;
}

/** Builds nested lists from list lines by indentation. Continuation text joins the item above it. */
function buildLists(entries: Array<ListLine | { indent: number; text: string; continuation: true }>): Block[] {
  const root: Block[] = [];
  const stack: Array<{ indent: number; list: Extract<Block, { kind: "list" }>; container: Block[] }> = [];
  for (const entry of entries) {
    if ("continuation" in entry) {
      const top = stack[stack.length - 1];
      const item = top?.list.items[top.list.items.length - 1];
      if (item) item.text += ` ${entry.text}`;
      continue;
    }
    while (stack.length && entry.indent < stack[stack.length - 1].indent) stack.pop();
    let top = stack[stack.length - 1];
    if (top && entry.indent > top.indent) {
      // Deeper than the current list: a child list of its last item.
      const parent = top.list.items[top.list.items.length - 1];
      const list: Extract<Block, { kind: "list" }> = { kind: "list", ordered: entry.ordered, start: entry.number, items: [] };
      parent.children.push(list);
      stack.push({ indent: entry.indent, list, container: parent.children });
      top = stack[stack.length - 1];
    } else if (!top || top.list.ordered !== entry.ordered) {
      if (top) stack.pop();
      const container = stack.length ? stack[stack.length - 1].list.items.at(-1)!.children : root;
      const list: Extract<Block, { kind: "list" }> = { kind: "list", ordered: entry.ordered, start: entry.number, items: [] };
      container.push(list);
      stack.push({ indent: entry.indent, list, container });
      top = stack[stack.length - 1];
    }
    top.list.items.push({ text: entry.text, children: [] });
  }
  return root;
}

export function parseBlocks(source: string): Block[] {
  const lines = source.replace(/\r/g, "").split("\n");
  const blocks: Block[] = [];
  let paragraph: string[] = [];
  const flush = () => {
    if (paragraph.length) blocks.push({ kind: "p", text: paragraph.join(" ") });
    paragraph = [];
  };

  for (let index = 0; index < lines.length; index += 1) {
    const raw = lines[index];
    const line = raw.trim();
    if (!line) { flush(); continue; }

    if (FENCE.test(raw)) {
      flush();
      const fence = FENCE.exec(raw)![1];
      const body: string[] = [];
      while (index + 1 < lines.length && !lines[index + 1].trim().startsWith(fence)) body.push(lines[++index]);
      index += 1;
      blocks.push({ kind: "code", text: body.join("\n") });
      continue;
    }
    if (line.startsWith("$$")) {
      flush();
      // Display maths may span lines until the closing $$.
      let tex = line.slice(2);
      while (!tex.trimEnd().endsWith("$$") && index + 1 < lines.length) tex += `\n${lines[++index]}`;
      blocks.push({ kind: "math", text: tex.trimEnd().replace(/\$\$$/, "").trim() });
      continue;
    }
    if (HR.test(raw)) { flush(); blocks.push({ kind: "hr" }); continue; }
    const heading = HEADING.exec(raw);
    if (heading) {
      flush();
      const level = Math.min(4, Math.max(2, heading[1].length + 1)) as 2 | 3 | 4;
      blocks.push({ kind: "heading", level, text: heading[2] });
      continue;
    }
    if (line.startsWith(">")) {
      flush();
      const quoted: string[] = [];
      while (index < lines.length && lines[index].trim().startsWith(">")) quoted.push(lines[index++].trim().replace(/^>\s?/, ""));
      index -= 1;
      blocks.push({ kind: "quote", blocks: parseBlocks(quoted.join("\n")) });
      continue;
    }
    if (isTableRow(raw) && index + 1 < lines.length && TABLE_SEPARATOR.test(lines[index + 1]) && lines[index + 1].includes("-")) {
      flush();
      const header = splitRow(raw);
      const align: Align[] = splitRow(lines[index + 1]).map((cell) => {
        const left = cell.startsWith(":");
        const right = cell.endsWith(":");
        return left && right ? "center" : right ? "right" : left ? "left" : null;
      });
      const rows: string[][] = [];
      index += 2;
      while (index < lines.length && lines[index].trim() && isTableRow(lines[index])) rows.push(splitRow(lines[index++]));
      index -= 1;
      const width = header.length;
      blocks.push({ kind: "table", header, align: Array.from({ length: width }, (_, column) => align[column] ?? null), rows: rows.map((row) => Array.from({ length: width }, (_, column) => row[column] ?? "")) });
      continue;
    }
    const first = listLine(raw);
    if (first) {
      flush();
      const entries: Array<ListLine | { indent: number; text: string; continuation: true }> = [first];
      while (index + 1 < lines.length) {
        const next = lines[index + 1];
        const item = listLine(next);
        if (item) { entries.push(item); index += 1; continue; }
        // An indented line under an item continues it; a blank line ends the list unless more items follow.
        if (next.trim() && indentOf(next) > 0 && !HEADING.test(next) && !next.trim().startsWith("$$")) { entries.push({ indent: indentOf(next), text: next.trim(), continuation: true }); index += 1; continue; }
        if (!next.trim() && index + 2 < lines.length && listLine(lines[index + 2]) && indentOf(lines[index + 2]) >= first.indent) { index += 1; continue; }
        break;
      }
      blocks.push(...buildLists(entries));
      continue;
    }
    paragraph.push(line);
  }
  flush();
  return blocks;
}
