/**
 * One HTML page for the owner's review: the paper as a student sees it, then each question's mark scheme,
 * worked solution and gate receipt. KaTeX is rendered at build time; the CSS is inlined with fonts from the CDN.
 * Usage: npx tsx scripts/predicted-papers/review-html.mts <paper.json> <out.html>
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import katex from 'katex';
import type { PredictedPaper, PredictedQuestion } from '../../src/lib/predicted-papers/types';

const [paperFile, outFile] = process.argv.slice(2);
if (!paperFile || !outFile) throw new Error('Usage: review-html.mts <paper.json> <out.html>');
const paper = JSON.parse(readFileSync(paperFile, 'utf8')) as PredictedPaper;
const diagramDir = paperFile.replace(/\.json$/, '');
const katexDir = path.join(process.cwd(), 'node_modules/katex');
const katexVersion = (JSON.parse(readFileSync(path.join(katexDir, 'package.json'), 'utf8')) as { version: string }).version;
const katexCss = readFileSync(path.join(katexDir, 'dist/katex.min.css'), 'utf8').replace(/url\(fonts\//g, `url(https://cdn.jsdelivr.net/npm/katex@${katexVersion}/dist/fonts/`);

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Minimal Markdown with maths: $$display$$, $inline$, tables, numbered and bulleted lists, **bold**, *italic*. */
function md(src: string): string {
  const maths: string[] = [];
  const keep = (html: string) => `\u0000${maths.push(html) - 1}\u0000`;
  let s = src.replace(/\$\$([\s\S]+?)\$\$/g, (_, tex: string) => keep(katex.renderToString(tex.trim(), { displayMode: true, throwOnError: false, output: 'html' })));
  s = s.replace(/\$([^$\n]+?)\$/g, (_, tex: string) => keep(katex.renderToString(tex, { throwOnError: false, output: 'html' })));
  const inline = (t: string) => esc(t).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/(^|[^*])\*([^*\s][^*]*?)\*/g, '$1<em>$2</em>');
  const out: string[] = [];
  const lines = s.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^\s*\|/.test(line)) {
      const rows: string[][] = [];
      while (i < lines.length && /^\s*\|/.test(lines[i])) {
        if (!/^\s*\|[\s|:-]+\|\s*$/.test(lines[i])) rows.push(lines[i].trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim()));
        i++;
      }
      i--;
      out.push(`<table class="data">${rows.map((r, k) => `<tr>${r.map(c => (k === 0 ? `<th>${inline(c)}</th>` : `<td>${inline(c)}</td>`)).join('')}</tr>`).join('')}</table>`);
    } else if (/^\s*(\d+\.|-)\s+/.test(line)) {
      const ordered = /^\s*\d+\./.test(line);
      const items: string[] = [];
      while (i < lines.length && /^\s*(\d+\.|-)\s+/.test(lines[i])) {
        let item = lines[i].replace(/^\s*(\d+\.|-)\s+/, '');
        while (i + 1 < lines.length && /^\s{2,}\S/.test(lines[i + 1]) && !/^\s*(\d+\.|-)\s+/.test(lines[i + 1])) item += `<br>${lines[++i].trim()}`;
        items.push(`<li>${inline(item).replace(/&lt;br&gt;/g, '<br>')}</li>`);
        i++;
      }
      i--;
      out.push(ordered ? `<ol>${items.join('')}</ol>` : `<ul>${items.join('')}</ul>`);
    } else if (line.trim()) out.push(`<p>${inline(line)}</p>`);
  }
  return out.join('\n').replace(/\u0000(\d+)\u0000/g, (_, k: string) => maths[Number(k)]);
}

const marks = (n: number) => `<span class="marks">[${n}]</span>`;
const partLabel = (label: string) => label.replace(/^([a-z])\((i+v?|vi*)\)$/, '($1)($2)').replace(/^([a-z])$/, '($1)').replace(/^(i+v?|vi*)$/, '($1)');

function diagram(q: PredictedQuestion): string {
  if (!q.diagram) return '';
  const file = path.join(diagramDir, q.diagram);
  if (!existsSync(file)) throw new Error(`Missing diagram ${file}`);
  return `<figure class="diagram">${readFileSync(file, 'utf8')}</figure>`;
}

function questionHtml(q: PredictedQuestion): string {
  const gate = paper.receipt.gates[q.number];
  const parts = q.parts.map(p => `<div class="part">${p.label ? `<span class="label">${esc(partLabel(p.label))}</span>` : ''}<div class="text">${md(p.text)}</div>${q.parts.length > 1 || p.text ? marks(p.marks) : ''}</div>`).join('');
  const scheme = q.markScheme.map(r => `<tr><td class="q">${esc(r.part ? partLabel(r.part) : String(q.number))}</td><td>${md(r.answer)}</td><td class="m">${r.marks}</td><td>${md(r.guidance)}</td></tr>`).join('');
  const receipt = gate ? `solve rounds ${gate.solveRounds} · audit ${gate.audit} · originality ${gate.originality}${gate.manual?.length ? ` · checked by reading: ${gate.manual.map(partLabel).join(', ')}` : ''}` : 'no gate record';
  return `<section class="question" id="q${q.number}">
  <header><span class="num">${q.number}</span><span class="topic">${esc(q.topic)} · ${esc(q.subtopics.join(', '))}</span><span class="total">${q.marks} mark${q.marks === 1 ? "" : "s"}</span></header>
  <div class="stem">${md(q.stem)}</div>${diagram(q)}${parts}${q.parts.length === 1 && !q.parts[0].text ? `<div class="part single">${marks(q.marks)}</div>` : ''}
  <details open><summary>Mark scheme</summary><table class="scheme"><tr><th>Q</th><th>Answer</th><th>Marks</th><th>Partial marks</th></tr>${scheme}</table></details>
  <details><summary>Worked solution</summary><div class="worked">${md(q.workedSolution)}</div></details>
  <p class="receipt">${esc(receipt)}</p>
</section>`;
}

const { meta, receipt } = paper;
const rows = paper.questions.map(q => { const g = receipt.gates[q.number]; return `<tr><td><a href="#q${q.number}">${q.number}</a></td><td>${esc(q.subtopics.join(', '))}</td><td class="m">${q.marks}</td><td class="m">${g?.solveRounds ?? '-'}</td><td>${g?.audit ?? '-'}</td><td class="m">${g?.originality ?? '-'}</td><td>${g?.manual?.length ? 'yes' : ''}</td></tr>`; }).join('');
const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(meta.title)} — review</title>
<style>${katexCss}
body{font:16px/1.55 Georgia,'Times New Roman',serif;color:#1b1b1b;background:#faf8f4;margin:0}
main{max-width:860px;margin:0 auto;padding:32px 20px 80px}
h1{font-size:26px;margin:0 0 6px}
.meta{color:#555;margin:0 0 14px}
.disclaimer{background:#fff4d6;border:1px solid #ecd9a0;padding:10px 14px;border-radius:8px;font-size:14px}
.question{background:#fff;border:1px solid #e4e0d8;border-radius:10px;padding:18px 22px;margin:22px 0}
.question header{display:flex;gap:12px;align-items:baseline;border-bottom:1px solid #eee;padding-bottom:8px;margin-bottom:10px}
.num{font-weight:bold;font-size:20px}.topic{color:#666;font-size:13px;flex:1}.total{font-size:13px;color:#444}
.part{display:flex;gap:10px;align-items:flex-start;margin:8px 0}.part .label{font-weight:bold;min-width:42px}.part .text{flex:1}.part.single{justify-content:flex-end}
.marks{font-weight:bold;white-space:nowrap;margin-left:auto}
.part p,.stem p,.worked p{margin:4px 0}
figure.diagram{margin:10px 0;text-align:center}figure.diagram svg{max-width:100%;height:auto}
table{border-collapse:collapse}table.data{margin:8px 0}table.data td,table.data th{border:1px solid #888;padding:4px 10px;text-align:center}
table.scheme{width:100%;font-size:14px;margin-top:8px}table.scheme th,table.scheme td{border:1px solid #d6d2ca;padding:6px 8px;vertical-align:top;text-align:left}
table.scheme th{background:#f3f0ea}td.m,td.q{text-align:center;white-space:nowrap}
table.scheme td p{margin:2px 0}
details{margin-top:10px}summary{cursor:pointer;font-weight:bold;font-size:14px;color:#3a3a3a}
.worked{font-size:15px;background:#f8f7f3;border-radius:8px;padding:6px 14px;margin-top:6px}
.receipt{font-size:12px;color:#777;margin:10px 0 0}
table.summary{width:100%;font-size:14px;background:#fff}table.summary td,table.summary th{border:1px solid #e0dcd3;padding:5px 8px;text-align:left}
</style></head><body><main>
<h1>${esc(meta.title)}</h1>
<p class="meta">${meta.durationMinutes} minutes · ${meta.maxMarks} marks · ${meta.calculator ? 'calculator allowed' : 'no calculator'} · ${paper.questions.length} questions</p>
<p class="disclaimer">Practice papers based on past-paper patterns. Not the real 2027 papers. Not made or endorsed by Cambridge.</p>
${paper.questions.map(questionHtml).join('\n')}
<h2>Checks</h2>
<p class="meta">Written by ${esc(receipt.models.writer)}, solved blind by ${esc(receipt.models.solver)}, audited by ${esc(receipt.models.audit)}. Blueprint seed <code>${esc(receipt.blueprintSeed)}</code>. Originality is the share of a question's uncommon wording found in its closest real question (flag at 0.5).</p>
<table class="summary"><tr><th>Q</th><th>Subtopic</th><th>Marks</th><th>Solve rounds</th><th>Audit</th><th>Originality</th><th>Read by hand</th></tr>${rows}</table>
</main></body></html>
`;
mkdirSync(path.dirname(outFile), { recursive: true });
writeFileSync(outFile, html);
console.log(`${outFile}: ${paper.questions.length} questions, ${(html.length / 1024).toFixed(0)} KB`);
