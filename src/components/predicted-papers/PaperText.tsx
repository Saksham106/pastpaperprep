import "katex/dist/katex.min.css";
import { MathHtml } from "@/components/course-notes/MathHtml";
import { inlineRuns, toBlocks } from "@/lib/predicted-papers/blocks";

/** One line of predicted-paper text: **bold** runs and $maths$ through MathHtml. */
export function PaperInline({ text }: { text: string }) {
  return (
    <>
      {inlineRuns(text).map((run, i) => (run.bold ? <strong key={i}><MathHtml text={run.text} /></strong> : <MathHtml key={i} text={run.text} />))}
    </>
  );
}

/** Markdown-with-maths text from a predicted paper (stems, parts, schemes, worked solutions). */
export function PaperText({ text, className }: { text: string; className?: string }) {
  const blocks = toBlocks(text);
  if (!blocks.length) return null;
  return (
    <div className={className}>
      {blocks.map((block, i) => {
        switch (block.kind) {
          case "paragraph":
            return <p key={i}>{block.lines.map((line, k) => <span key={k}>{k > 0 && <br />}<PaperInline text={line} /></span>)}</p>;
          case "math":
            return <MathHtml key={i} as="div" tex={block.tex} display />;
          case "table":
            return (
              <table key={i} className="pp-data-table">
                <tbody>{block.rows.map((row, r) => <tr key={r}>{row.map((cell, c) => (r === 0 ? <th key={c} scope="col"><PaperInline text={cell} /></th> : <td key={c}><PaperInline text={cell} /></td>))}</tr>)}</tbody>
              </table>
            );
          case "list": {
            const List = block.ordered ? "ol" : "ul";
            return <List key={i}>{block.items.map((item, k) => <li key={k}><PaperInline text={item} /></li>)}</List>;
          }
        }
      })}
    </div>
  );
}
