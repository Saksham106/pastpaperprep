"use client";

import "katex/dist/katex.min.css";
import { Fragment } from "react";
import { ExplanationMath } from "@/components/ExplanationMath";
import { parseMarkLine } from "@/lib/helper/marking";
import { parseBlocks, parseInline, type Block, type Inline as InlineNode, type ListItem as ListItemBlock } from "@/lib/helper/reply-format";
import styles from "./helper.module.css";

const PRICE_NUMBER = /^(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?/;

/**
 * Escapes the dollars that are prices, so "$6 a month or $48 a year" stays text. Everything else is left to the inline
 * maths splitter exactly as before (`$x = 2 $` and `$ 2x+3=7 $` still typeset).
 * A price is `$` then a number, then the end, a word ("$6 a month"), "/word" ("$6/month"), a range ("$6–$48") or
 * punctuation that isn't a decimal ("$5." "$5,"). A number followed by maths ("$2x$", "$2 + 3$", "$15\,450$") isn't one.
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
      || /^[.,;:!?)\]](?!\d)/.test(after)
      || /^\/[A-Za-z]/.test(after)
      || /^\s*(?:[–—]|-\s*\$)/.test(after)
      || (spaced !== after && (spaced === "" || /^[A-Za-z]/.test(spaced)));
    out += price ? "\\$" : char;
  }
  return out;
}

/** Inline nodes: text (with $maths$ and price dollars), bold, italic, code and safe links. */
function InlineNodes({ nodes }: { nodes: InlineNode[] }) {
  return <>{nodes.map((node, index) => {
    if (node.kind === "text") return <ExplanationMath key={index} text={node.text} />;
    if (node.kind === "code") return <code key={index} className={styles.inlineCode}>{node.text}</code>;
    if (node.kind !== "link") return node.kind === "strong"
      ? <strong key={index}><InlineNodes nodes={node.children} /></strong>
      : <em key={index}><InlineNodes nodes={node.children} /></em>;
    const external = !node.href.startsWith("/");
    return <a key={index} href={node.href} className={styles.replyLink} {...(external ? { target: "_blank", rel: "noopener noreferrer nofollow" } : {})}><InlineNodes nodes={node.children} /></a>;
  })}</>;
}

function Inline({ text }: { text: string }) {
  // Prices first, so "**$6 a month** or $48" is bold text, not maths running from $6 to $48.
  return <InlineNodes nodes={parseInline(escapePriceDollars(text))} />;
}

/** The older flat shape, kept for callers and tests that read a reply's paragraphs, lists and maths. */
type FlatBlock = { kind: "p" | "math"; text: string } | { kind: "ul" | "ol"; items: string[] };
export function parseHelperText(source: string): FlatBlock[] {
  return parseBlocks(source).flatMap((block): FlatBlock[] => {
    if (block.kind === "p" || block.kind === "math") return [{ kind: block.kind, text: block.text }];
    if (block.kind === "heading") return [{ kind: "p", text: `**${block.text.replace(/\*\*/g, "")}**` }];
    if (block.kind === "list") return [{ kind: block.ordered ? "ol" : "ul", items: block.items.map((item) => item.text) }];
    return [];
  });
}

const MARK_POINT = /^([✓✔✗✘])\s*(?:\(?((?:SC|[MABC])\d{1,2})\)?[:\s—–-]*)?(.*)$/;

function Item({ item }: { item: ListItemBlock }) {
  const point = MARK_POINT.exec(item.text);
  const children = item.children.length ? <Blocks blocks={item.children} /> : null;
  if (!point) return <li><Inline text={item.text} />{children}</li>;
  const earned = point[1] === "✓" || point[1] === "✔";
  return <li className={`${styles.point} ${earned ? styles.earned : styles.lost}`}>
    <span className={styles.pointMark} aria-label={earned ? "Mark earned" : "Mark lost"}>{earned ? "✓" : "✗"}</span>
    <span>{point[2] && <code className={styles.pointCode}>{point[2]}</code>}<Inline text={point[3]} />{children}</span>
  </li>;
}

function Paragraph({ text }: { text: string }) {
  const fix = /^\**(?:Fix|To fix|Next time)\**:\**\s*(.*)$/i.exec(text);
  if (fix) return <p className={styles.fix}><span className={styles.fixLabel}>Fix</span><Inline text={fix[1]} /></p>;
  return <p><Inline text={text} /></p>;
}

function Table({ block }: { block: Extract<Block, { kind: "table" }> }) {
  const align = (column: number) => block.align[column] ? { textAlign: block.align[column]! } : undefined;
  return <div className={styles.tableWrap} role="region" aria-label="Table" tabIndex={0}>
    <table className={styles.table}>
      <thead><tr>{block.header.map((cell, column) => <th key={column} scope="col" style={align(column)}><Inline text={cell} /></th>)}</tr></thead>
      <tbody>{block.rows.map((row, rowIndex) => <tr key={rowIndex}>{row.map((cell, column) => <td key={column} style={align(column)}><Inline text={cell} /></td>)}</tr>)}</tbody>
    </table>
  </div>;
}

function Blocks({ blocks }: { blocks: Block[] }) {
  return <>{blocks.map((block, index) => <Fragment key={index}>
    {block.kind === "p" && <Paragraph text={block.text} />}
    {block.kind === "heading" && (block.level === 2 ? <h3 className={styles.replyHeading}><Inline text={block.text} /></h3> : <h4 className={styles.replySubheading}><Inline text={block.text} /></h4>)}
    {block.kind === "math" && <ExplanationMath className={styles.display} tex={block.text} />}
    {block.kind === "list" && (block.ordered
      ? <ol start={block.start === 1 ? undefined : block.start}>{block.items.map((item, itemIndex) => <Item key={itemIndex} item={item} />)}</ol>
      : <ul>{block.items.map((item, itemIndex) => <Item key={itemIndex} item={item} />)}</ul>)}
    {block.kind === "table" && <Table block={block} />}
    {block.kind === "quote" && <blockquote className={styles.quote}><Blocks blocks={block.blocks} /></blockquote>}
    {block.kind === "code" && <pre className={styles.codeBlock}><code>{block.text}</code></pre>}
    {block.kind === "hr" && <hr className={styles.rule} />}
  </Fragment>)}</>;
}

/** The score line a marking reply starts with, drawn as an examiner's mark. */
function Score({ score, total, celebrate }: { score: number; total: number; celebrate: boolean }) {
  const tone = score >= total ? styles.scoreFull : score > 0 ? styles.scorePart : styles.scoreNone;
  return <div className={`${styles.score} ${tone}`} role="img" aria-label={`Marked ${score} out of ${total}`}>
    <span className={styles.scoreNumber}>{score}</span><span className={styles.scoreTotal}>/ {total}</span>
    <span className={styles.stamp}>Marked</span>
    {/* Full marks on a marking reply that has just finished: a small burst of confetti from the stamp. */}
    {celebrate && score >= total && <span className={styles.burst} aria-hidden="true">{Array.from({ length: 10 }, (_, index) => <i key={index} />)}</span>}
  </div>;
}

/** A reply that opens with a score line ("Mark: 3 / 10"); until that line is finished it may be a misleading prefix. */
const SCORE_START = /^\s*\**\s*Mark\b/i;

/**
 * One reply. `complete` is false while it is still streaming: the score is shown only once its line has ended (so
 * "Mark: 1 / 1" is never read off a streaming "Mark: 1 / 10"). `celebrate` marks a marking reply that has just finished.
 */
export function HelperMessage({ text, complete = true, celebrate = false }: { text: string; complete?: boolean; celebrate?: boolean }) {
  const scoreLineDone = complete || text.includes("\n");
  if (!scoreLineDone && SCORE_START.test(text)) return <div className={styles.reply} />;
  const mark = parseMarkLine(text);
  const body = mark ? text.replace(/^\s*[^\n]*\n?/, "") : text;
  return <div className={styles.reply}>
    {mark && <Score score={mark.score} total={mark.total} celebrate={celebrate && complete} />}
    <Blocks blocks={parseBlocks(body)} />
  </div>;
}
