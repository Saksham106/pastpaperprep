import { BONUS_MATRIX } from "@/lib/grade-calculator/ib";

const SITE_URL = "https://pastpaperprep.com";

/** The snippet sites paste: the iframe plus a plain text link (the link, not the frame, is what search engines credit). */
export const IB_POINTS_EMBED_SNIPPET = `<iframe src="${SITE_URL}/embed/ib-points" width="100%" height="560" style="border:0;max-width:440px" title="IB points calculator" loading="lazy"></iframe>
<p><a href="${SITE_URL}/grade-calculator">IB grade calculator</a> by PastPaperPrep</p>`;

/**
 * A self-contained page for iframes: no site header, scripts or cookies, about 6 KB. The rules mirror
 * `ibDiplomaResult` (embed-html.test.ts runs this script against it).
 */
export function ibPointsEmbedHtml(): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, follow">
<link rel="canonical" href="${SITE_URL}/grade-calculator">
<title>IB points calculator · PastPaperPrep</title>
<style>
  :root { color-scheme: light; --ink:#1c2230; --muted:#5f6675; --line:#dfe0da; --cobalt:#3b5bdb; --mint:#e3f4ea; --mint-ink:#1d6b41; --rose:#fbe7e4; --rose-ink:#a2372b; }
  * { box-sizing: border-box; }
  body { margin: 0; padding: 14px; font: 14px/1.45 system-ui, -apple-system, "Segoe UI", Arial, sans-serif; color: var(--ink); background: #fdfdfa; }
  h1 { margin: 0 0 2px; font: 400 19px/1.2 Georgia, "Times New Roman", serif; }
  p { margin: 0; }
  .muted { color: var(--muted); font-size: 12.5px; }
  table { width: 100%; border-collapse: collapse; margin: 10px 0; }
  td { padding: 4px 2px; border-bottom: 1px solid var(--line); }
  select { font: inherit; padding: 3px 4px; border: 1px solid var(--line); border-radius: 6px; background: #fff; color: var(--ink); }
  .core { display: flex; flex-wrap: wrap; gap: 8px 14px; align-items: center; margin: 6px 0 10px; }
  .total { font: 400 32px/1 Georgia, serif; }
  .pill { display: inline-block; margin-left: 6px; padding: 2px 9px; border-radius: 999px; font-weight: 600; font-size: 12.5px; vertical-align: middle; }
  .pass { background: var(--mint); color: var(--mint-ink); } .fail { background: var(--rose); color: var(--rose-ink); }
  ul { list-style: none; padding: 0; margin: 8px 0 0; font-size: 12.5px; }
  li.no { color: var(--rose-ink); }
  footer { display: flex; justify-content: space-between; margin-top: 12px; font-size: 12px; color: var(--muted); }
  a { color: var(--cobalt); }
</style>
</head>
<body>
<h1>IB points calculator</h1>
<p class="muted">Six subject grades plus the Extended Essay and TOK.</p>
<table id="subjects"></table>
<div class="core">
  <label>EE <select id="ee"></select></label>
  <label>TOK <select id="tok"></select></label>
  <label><input type="checkbox" id="cas" checked> CAS complete</label>
</div>
<p><span class="total" id="total"></span> <span class="muted">/ 45</span><span class="pill" id="pill"></span></p>
<p class="muted" id="split"></p>
<ul id="failed"></ul>
<footer><span>Free tool</span><a href="${SITE_URL}/grade-calculator" target="_blank" rel="noopener">IB grade calculator by PastPaperPrep</a></footer>
<script>
(function () {
  var MATRIX = ${JSON.stringify(BONUS_MATRIX)};
  var start = [["HL", 6], ["HL", 5], ["HL", 5], ["SL", 6], ["SL", 6], ["SL", 5]];
  var table = document.getElementById("subjects");
  var ee = document.getElementById("ee"), tok = document.getElementById("tok"), cas = document.getElementById("cas");
  function options(values, chosen) { return values.map(function (v) { return '<option' + (String(v) === String(chosen) ? ' selected' : '') + '>' + v + '</option>'; }).join(""); }
  table.innerHTML = start.map(function (row, i) {
    return '<tr><td>Subject ' + (i + 1) + '</td><td><select class="lvl" aria-label="Subject ' + (i + 1) + ' level">' + options(["HL", "SL"], row[0]) + '</select></td><td><select class="grade" aria-label="Subject ' + (i + 1) + ' grade">' + options([1, 2, 3, 4, 5, 6, 7], row[1]) + '</select></td></tr>';
  }).join("");
  ee.innerHTML = options(["A", "B", "C", "D", "E"], "B");
  tok.innerHTML = options(["A", "B", "C", "D", "E"], "C");
  function result(subjects, e, t, c) {
    var grades = subjects.map(function (s) { return s.grade; });
    var points = grades.reduce(function (a, b) { return a + b; }, 0);
    var bonus = MATRIX[e][t] === null ? 0 : MATRIX[e][t];
    var total = points + bonus;
    var hl = subjects.filter(function (s) { return s.level === "HL"; }).map(function (s) { return s.grade; }).sort(function (a, b) { return b - a; });
    var sl = subjects.filter(function (s) { return s.level === "SL"; }).map(function (s) { return s.grade; });
    var hlPoints = hl.slice(0, 3).reduce(function (a, b) { return a + b; }, 0);
    var slPoints = sl.reduce(function (a, b) { return a + b; }, 0);
    var slMin = sl.length <= 2 ? 5 : 9;
    var checks = [
      [hl.length === 3 || hl.length === 4, "Three or four subjects at HL"],
      [total >= 24, "At least 24 points"],
      [e !== "E" && t !== "E", "No E in the Extended Essay or TOK"],
      [grades.indexOf(1) === -1, "No grade 1 in any subject"],
      [grades.filter(function (g) { return g === 2; }).length <= 2, "No more than two grade 2s"],
      [grades.filter(function (g) { return g <= 3; }).length <= 3, "No more than three grades of 3 or below"],
      [hlPoints >= 12, "At least 12 points across HL subjects"],
      [slPoints >= slMin, "At least " + slMin + " points across SL subjects"],
      [c, "CAS requirements met"]
    ];
    return { subjectPoints: points, bonus: bonus, total: total, awarded: checks.every(function (x) { return x[0]; }), failed: checks.filter(function (x) { return !x[0]; }).map(function (x) { return x[1]; }) };
  }
  function render() {
    var subjects = Array.prototype.map.call(table.querySelectorAll("tr"), function (tr) { return { level: tr.querySelector(".lvl").value, grade: Number(tr.querySelector(".grade").value) }; });
    var r = result(subjects, ee.value, tok.value, cas.checked);
    document.getElementById("total").textContent = r.total;
    document.getElementById("split").textContent = r.subjectPoints + " subject points + " + r.bonus + " bonus";
    var pill = document.getElementById("pill");
    pill.className = "pill " + (r.awarded ? "pass" : "fail");
    pill.textContent = r.awarded ? "Diploma awarded" : "Diploma not awarded";
    document.getElementById("failed").innerHTML = r.failed.map(function (f) { return '<li class="no">✕ ' + f + '</li>'; }).join("");
  }
  window.__ibPointsResult = result;
  document.addEventListener("change", render);
  render();
})();
</script>
</body>
</html>`;
}
