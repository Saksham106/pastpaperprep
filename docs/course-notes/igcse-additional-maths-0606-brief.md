# IGCSE Additional Maths 0606 notes: writer and verifier brief

This brief covers one lesson per official section of Cambridge IGCSE Additional Mathematics 0606 (syllabus for 2025, 2026 and 2027; the 2028–2030 syllabus has the same subject content): 67 lessons, items 1.1 to 14.15.

**Audience:** students aged 14–16 who have done IGCSE Mathematics (Extended), including students who are stuck and learning the section from this lesson alone. An Additional Maths teacher will review the lessons.

**Read first:**
- `docs/course-notes/aa-style-guide.md` §1–4, §6, §7, §9, §10, §12, §13, §15, §16 and §19: voice, lesson shape, blocks, worked examples, checks, glossary, links, formulas, mistakes, length, figures and the "don't" list. Skip §5 (IB notation: this brief's "Notation" replaces it), §8 unless you use an interactive, and §11, §14, §17, §18.
- **The style guide is written for IB AA. These lines of it are void here** (this brief wins on everything else too): IB interval notation, $\mathbb{R}$ and set-builder (use inequalities); "$+\,C$" (0606 writes $+\,c$); IB command terms (use `command-terms.json`); GDC / calculator blocks on P2 lessons (none here); "at least two examples per section" (see the example budget below); `hlNote`, SL/HL and `level` on anything inside the lesson; the IB standard-phrasing allowance (the originality lint has no allowlist here: reword exam boilerplate such as "the area of the region enclosed by the" or "explain why … is a function but").
- **`docs/course-notes/review-errata.md`**: the errors owner reviews caught in earlier courses. Build to them from the start; the verifier checks every rule that applies. The ones that bite maths most: 1, 3–6, 9, 22, 32–34, 37, 45–53, 60, 67, 68.

**Examples of the standard (copy their shape, not their content):**
- This course's own pilot lessons, reviewed: `lessons/10-5.json` (trig equations, with the sidecar `scripts/notes/sidecars/igcse-additional-maths-0606/10-5.py`), `14-13.json` (areas, with figures), `4-2.json` (modulus inequalities, with figures) and `1-5.json` (a narrow item). Read the one nearest your item; skim one other for shape.
- None of them is your item; don't reuse their functions or numbers. (0580 lessons carry `level` fields on goals and sections; 0606 lessons never do.)

## Inputs

Research lives outside the repo: `R=/Users/sakshamgoel/Documents/ProjectsInternships/research/course-notes-0606`.

| What | Where |
|---|---|
| Your item, e.g. `10.5` (dashed `10-5`) | the task message |
| Source pack | read it with `python3 $R/scripts/pack_digest.py <item>` (10 newest questions; `--all` for every one; `--contexts` for one line per question). The full pack, `$R/packs/<dashed>.json`, is what the originality lint checks. *Never copy question text, set-ups, functions or the syllabus wording.* |
| What the pack holds | the bullets (statement + the syllabus notes that set scope), the List-of-formulas entries for the item, every bank question tagged with the item's official code (newest first) with our worked steps per part, real mistakes from those explanations, glossary terms you own and use, prerequisites, assessment rules |
| Every bullet, one per line | `$R/extract/statements.txt` (see what neighbouring lessons own) |
| Items, bullets, booklet ids | `src/content/notes/igcse-additional-maths-0606/items.json` |
| Format and rules | `src/lib/course-notes/types.ts`, `validate.ts`, `inline.ts`; `scripts/notes/verify_kinds.py` (the `KINDS` table and each checker's docstring); `scripts/notes/mathparse.py` for sidecars |

**Text in the pack:** question `text` is extracted from the paper and its maths is often garbled (2026 papers carry scanner noise). Read the `steps` and `answer` lines, which are clean, to see what each question asks and how marks fall.

## Outputs (only these files; several writers share the worktree)

1. `src/content/notes/igcse-additional-maths-0606/lessons/<dashed>.json`, with `"edition": "0606-2025"`, `"level": "0606"`, `"item"` and `"topic"` as in `items.json`.
2. `src/content/notes/igcse-additional-maths-0606/glossary/<dashed>.json`. It holds `TODO:` stubs for the terms the glossary plan says you own. Write a real definition for every one: plain words, `$…$` allowed, no maths in the label. Don't add terms the plan doesn't list, and don't touch other items' glossary files.
3. `src/content/notes/igcse-additional-maths-0606/figures/<dashed>-<what>.svg`, if any. Follow style guide §16 and "Figures" below.
4. `scripts/notes/sidecars/igcse-additional-maths-0606/<dashed>.py`, only when no verify kind fits (see "Answers"). It sits in `scripts/notes/sidecars/igcse-additional-maths-0606/`, so `Path(__file__).resolve().parents[2]` is `scripts/notes`, where `mathparse.py` lives.
5. `$R/writer-notes/<dashed>.md`, only for a deliberate deviation: one line each, with the reason.

Never run git, vitest, `build-content-index.mjs` or `write-receipts.mjs`.

**The gate** (this worktree sits under `.claude/worktrees`, so the research path is passed in):

```
AA_RESEARCH_DIR=/Users/sakshamgoel/Documents/ProjectsInternships/research \
AA_NOTES_PYTHON=/Users/sakshamgoel/Documents/ProjectsInternships/research/aa-course-notes/.venv/bin/python \
node scripts/notes/validate-lesson.mjs --course igcse-additional-maths-0606 --fix <item>
```

## One tier

0606 has a single tier: every student studies every statement and sits both papers. The lesson's `level` is `"0606"`. Never put a `level` field on a goal, section, block or check, and never use `hlNote`. Every bullet id (`<item>-s1` and each `<item>-n…`) is covered by a goal; the notes bullets set the scope (what is included, what is not required, the form answers take), so teach what they include and respect what they exclude.

- **Assumed knowledge.** IGCSE Mathematics (Extended) content is assumed: surds and indices "will not be tested directly but may be required", basic trigonometry, the sine and cosine rules, gradients and intercepts. Use it freely; a one-line reminder is fine, re-teaching it is not.
- **Scope limits to respect:** points of inflexion are not included (14.6, 14.9); differentiation from first principles is not required (14.1); series expansions of eˣ and ln are not required (6.1); log/exponential graphs are limited to $y = k\mathrm{e}^{nx} + a$ and $y = k\ln(ax + b)$ (6.1); trigonometric graphs are $y = a\sin bx + c$ etc. with $a$ a positive integer, $b$ a simple fraction (denominator 2, 3, 4, 6 or 8) or integer, $c$ an integer (1.4, 10.3); permutations and combinations exclude repetition, circular arrangements and problems mixing both (11.3); the greatest binomial term and properties of coefficients are not required (12.2); no calculus for circle tangents (8.3); $\mathrm{f}^2(x)$ is never used with trigonometric functions (1.3). A one-line "beyond the syllabus" aside is allowed only when it prevents a misconception.
- **Neighbouring lessons own their own content.** Check `statements.txt`: 1.5 explains why there is no inverse, 1.6 finds inverses, 1.8 sketches them; 2.1 finds the max/min, 2.2 sketches and finds ranges; 14.6 finds stationary points, 14.9 classifies them; 14.10–14.12 integrate, 14.13 evaluates and finds areas. Link the neighbour with `{{lesson:x.y}}` rather than re-teaching it; teach only enough of a neighbour's method for your own examples to make sense.

## Papers, calculators and accuracy

| Paper | Time | Calculator |
|---|---|---|
| P1 | 2 h, 80 marks, 50% | **not allowed** (since 2025) |
| P2 | 2 h, 80 marks, 50% | scientific calculator required |

- **`papers`:** `["P1", "P2"]` unless the pack shows the item only on one paper.
- **Non-calculator first.** Every method must work by hand (P1): exact values of trig ratios at 30°, 45°, 60° and their radian forms; surds; logarithms left as $\ln 3$; fractions. Teach that first, then say where a calculator helps on P2 (solving $a^x = b$ to 3 s.f., trig equations with non-special values, definite integrals). Pre-2025 pack questions allowed calculators on both papers: don't copy their calculator dependence into a "P1" example.
- **No calculator blocks** (this course has no keystroke snippets). Where the mode matters, say it in prose: "set your calculator to radians" for any trig function of a number in radians, which includes every calculus question with sin, cos or tan.
- **Accuracy (syllabus conventions):** exact answers in simplest form when asked ("exact", "in the form…"); otherwise angles in degrees to 1 d.p. and every other value to 3 s.f. unless the question states another precision; never mix a fraction and a decimal ($\frac{1}{0.2}$). Work to more figures inside the working.
- **Formulas.** The printed List of formulas gives: the circle equation (8.1), the quadratic formula (2.4), the binomial theorem with $\binom{n}{r} = \frac{n!}{(n - r)!\,r!}$ (12.1, 12.2, and the ${}^n\mathrm{C}_r$ formula in 11.2), the arithmetic and geometric series (12.4), the sum to infinity (12.5), the three Pythagorean identities (10.4–10.6), and the sine rule, cosine rule and $\frac12 ab\sin C$, cone/sphere/pyramid areas and volumes. Tag such a formula `booklet` with the `bookletId` from `items.json` (only on items that list it). **Everything else is `learn`**: arc length $s = r\theta$, sector area $\frac12 r^2\theta$, every derivative and integral (the syllabus says no calculus formulas are given), $\tan = \sin/\cos$, $\sec = 1/\cos$, the log laws, the ${}^n\mathrm{P}_r$ formula, the unit vector $\frac{\mathbf a}{|\mathbf a|}$, the circle-centre form from $x^2 + y^2 + 2gx + 2fy + c = 0$.
- **Cheat-sheet flags.** Flag each formula, fact or rule for the cheat sheet **once**, where it is taught or in the takeaways, not both. A flagged line is read alone: it carries every condition (errata 1, 32) and defines its symbols on the line.

## Notation (Cambridge 0606)

- Functions: $\mathrm{f}(x)$, $\mathrm{f} : x \mapsto 3x - 1$, $\mathrm{f}^{-1}(x)$, $\mathrm{fg}(x) = \mathrm{f}(\mathrm{g}(x))$, $\mathrm{f}^2(x) = \mathrm{f}(\mathrm{f}(x))$. Write the function letters upright (`\mathrm{f}`) as the papers do; be consistent within a lesson.
- Domains and ranges as inequalities on the right variable: "domain $x \geqslant 2$", "range $\mathrm{f}(x) \geqslant -3$" (a range is about $\mathrm{f}(x)$ or $y$, never $x$); intervals of $x$ such as $-1 < x \leqslant 4$. Use `\leqslant` and `\geqslant`. Don't use interval brackets $[a, b)$ or $\mathbb{R}$ set-builder unless the lesson explains them; the papers write inequalities.
- Logarithms: $\lg x$ means $\log_{10} x$, $\ln x$ means $\log_\mathrm{e} x$; write the base for any other ($\log_2 x$). Constant e upright: `\mathrm{e}`.
- Trigonometry: $\sin^2 x$, $\operatorname{cosec} x$ (write `\operatorname{cosec}`), $\sec x$, $\cot x$; $\sin^{-1}$ for the inverse function. Angles in degrees carry °; radians carry no unit (or "rad" in words). Solutions listed in increasing order.
- Vectors: bold $\mathbf{a}$, $\overrightarrow{AB}$, column vectors `\begin{pmatrix} 3 \\ -4 \end{pmatrix}`, and $3\mathbf{i} - 4\mathbf{j}$; magnitude $|\mathbf{a}|$. Speed has units ($\text{m s}^{-1}$, the syllabus's form for compound units; km h⁻¹).
- Calculus: $\frac{\mathrm{d}y}{\mathrm{d}x}$ with upright d, $\mathrm{f}'(x)$, $\mathrm{f}''(x)$, $\delta x$, $\int \ldots \,\mathrm{d}x$, $+\,c$ on every indefinite integral (the papers use lower-case $c$), $\left[\;\right]_a^b$ for evaluation.
- Combinatorics: $n!$, ${}^n\mathrm{P}_r$ and ${}^n\mathrm{C}_r$ or $\binom{n}{r}$ (the papers use both; introduce both in 11.2 and use $\binom{n}{r}$ in series).
- UK spelling. "Stationary point", "maximum point", "minimum point", "gradient", "normal".

## Answers: every example and check carries `verify`

Each example and multiple-choice check carries `"verify": { "kind": …, "truth": …, …options }`; a numeric check carries one too. The gate checks the published answer, and every multiple-choice distractor must fail.

- **Kinds that fit 0606:** `exact`, `rounded` (with `sf` or `dp`), `numeric` (numeric checks), `list` (several values of one unknown, e.g. the roots of a cubic; truth such as `solveset(Eq(…), x, S.Reals)`), `solutions` (only for named or multi-variable answers: it can't read a bare one-variable solveset), `numeric` for a count (e.g. how many integers satisfy an inequality: `solveset(…, x, S.Reals).intersect(S.Integers).size`), `assignments` (simultaneous equations: $x = 2,\ y = -1$), `point` (a stationary point, an intersection), `vector`, `equation` (a line, a tangent, a normal, a circle), `inequality`/`set` (quadratic and modulus inequalities, ranges), `fraction`, `expression` (with `form`: factorised/expanded/simplified), `antiderivative` (indefinite integrals with $+\,c$), `angle`, `choice` (word options). Read each checker's docstring before using it.
- **`truth` is the computation from the question's own data**, never your answer typed back in: `"solve(Eq(2*x**3 - 3*x**2 - 11*x + 6, 0), x)"`, `"integrate(3*x**2 - 4*x, (x, 1, 3))"`, `"diff((2*x+1)**4, x)"`, `"binomial(8, 3) * 2**5 * (-1)**3"`, `"log(20)/log(3)"`.
- **Sidecar when no kind fits** (`scripts/notes/sidecars/igcse-additional-maths-0606/<dashed>.py`, see `docs/course-notes/aa-writer-brief.md` "The sidecar" for the template and rules, and `scripts/notes/sidecars/igcse-maths-0580/*.py` for examples): trig equations whose solutions mix exact values and 3 s.f. decimals over a domain, an identity proof whose published answer is the identity (assert `simplify(lhs - rhs) == 0` on the published identity AND that it is the identity the question asked), a "show that" whose answer is the given result (assert the published result equals the target), a sketch answer described by its key features (assert each published coordinate). A sidecar compares the published text with an independently computed truth; never `return True`.
- **Sidecar mechanics.** Copy the helpers in `scripts/notes/sidecars/igcse-additional-maths-0606/10-5.py` for any answer list with degrees, mixed exact and $\approx$ values, or a show-that plus solve (`list` with `dp`/`sf` refuses `^{\circ}`, and `angle` takes one value). A numeric-check entry takes `lambda value, tolerance=None:` (check-math may call it without a tolerance). The `truth` sandbox has no list comprehensions: pick a root by condition with `solveset` on an `Interval`, `Max`/`Min`, or do it in a sidecar.
- **Trig equations:** compute the truth over the stated domain (radians or degrees) from the equation, e.g. with `solveset` on an `Interval`, or by generating principal values and their partners and filtering by the domain. Publish every solution in the domain, in increasing order, to the stated precision.
- **Word answers in multiple choice** ("two distinct real roots", "a many-one function, so no inverse"): `choice` with plain-text options; `choice` rejects options containing `$`, so options with maths use a maths kind or a sidecar (plain Unicode maths such as "y = cos x for 0° ≤ x ≤ 180°" in a `choice` option is a last resort: it doesn't render as maths).
- **Prose answers** ("Explain why f has no inverse", "Explain why the progression has a sum to infinity"): `explanation`, with `requires` phrases (alternatives as lists) and `forbids` the misconceptions. Each phrase carries its condition (errata 59). `explanation` matches phrases only: when the published answer claims values ("$\mathrm{f}(0) = \mathrm{f}(8) = 3$"), check those values with a sidecar, because the gate won't.
- **Checks** are multiple choice or numeric only. A numeric check states its precision in the prompt ("to 3 significant figures", "as an exact integer") and publishes the rounded value with `tolerance: 0` (errata 67). Only a value read from a graph gets `verify.reading` with a range (errata 45).
- **Exact forms:** a check whose options are surds, fractions or logs must have four different values (errata 53: $\frac{6}{\sqrt{3}}$ and $2\sqrt3$ are the same value, so one can't be a distractor for the other).
- **JSON quoting:** every backslash in TeX is doubled in JSON (`"$\\frac{1}{2}$"`). Edit lessons with the Edit tool or Python's `json.load`/`json.dump`; never build JSON text in a Python raw string.

## Practice that is exam-ready (errata 45–72)

- **A check applies the method** to a new function or situation. Never ask a student to recognise a sentence they just read.
- **A check is never the worked example above it again** (rules 48, 60): change the deciding feature (the sign of the discriminant, which root is rejected, the domain that adds a third solution, a negative area that must be split), not just a coefficient, and its answer must not appear anywhere above it in the section.
- **Hints name the method, never the deciding fact** (rules 45, 46): "Write both sides as powers of 2 first", not "it is $x = 3$" or "the discriminant is negative".
- **Four options, each a real slip** (rule 47; three when no fourth real slip exists): the sign error, the forgotten $\frac{1}{a}$ from the chain rule, the missed second solution in the domain, the reciprocal confusion ($\sec$ vs $\cos^{-1}$), the area taken as $\int$ across a root without splitting (rule 47's "no negative options" is for lengths and areas; a signed definite integral may have negative options), $\binom{n}{r}$ with the wrong $r$, $u_n$ vs $S_n$, the gradient of the normal used for the tangent, degrees on a radians question. The explain traces the most tempting wrong option to its slip and the slip's value is recomputed. A wrong option has a different value from the key (rule 53).
- **The key never stands out by form** (rules 47, 54): not the only exact/surd form among decimals, not the only one with a $+\,c$, not the only one with two values when the question has two solutions (give every option the same shape: if the key is a pair, every distractor is a pair). `lint_practice.py` flags most tells.
- **Include the exam's reverse question** where the topic has one (rule 56): find the constant $k$ given that a line is a tangent; find $a$ and $b$ given a remainder and a factor; find the original relationship from a transformed straight line; find $n$ given a binomial coefficient; find $r$ given a sum to infinity; find the function given its derivative and a point.
- **Show that.** Papers ask "Show that…" often: include at least one "show that" example where the topic has them, with every step written (the answer is given, so the marks are all for the working).
- **Avoid number collisions** (rule 55): don't pick data where a wrong method lands on the key (e.g. a coefficient equal to the answer, or $x = 2$ when $\mathrm{f}(2) = 2$).
- **Match the pack's answer forms.** If the papers ask for "$a + \ln b$", "$k\sqrt{3}$", "in terms of $\pi$" or "in the form $p\mathbf{i} + q\mathbf{j}$", at least one example or check asks for that form.
- **Multi-part examples:** the ANSWER line covers every part, and the verify (or a sidecar) checks every part (rule 49).

## Figures and interactives

- **Draw an SVG** where students must sketch or read a graph: modulus graphs (with their cusps on the x-axis), cubic sketches with labelled intercepts, quadratic sketches with the vertex, function and inverse reflected in $y = x$, log and exponential graphs with asymptotes (dashed, with their equations), straight-line transforms ($Y$ against $X$ with the transformed axes named), circles and tangents, sector and segment diagrams with $\theta$ in radians, trig graphs over the stated domain with asymptotes for tan, vector diagrams, areas between curves (shaded regions, limits marked), velocity–time graphs.
- Draw curves from computed points (write a short script that evaluates the function and emits the path; don't eyeball Bézier curves): every labelled intercept, turning point and asymptote must be where the maths puts it. Label axes $x$ and $y$ (or the quantities); mark key coordinates as the question would.
- Preview every SVG with `zsh $R/scripts/preview_svg.sh /tmp/0606-<dashed item> <svg files>` and Read each PNG. Alt text says what the figure shows, every label and key coordinate included.
- **Interactives:** use one only where a widget in `src/components/course-notes/interactives/registry.ts` fits the item exactly (style guide §8 gives each widget's props): `discriminant-roots` (2.3), `exp-log-reflection` (6.1, 1.8), `unit-circle-graphs` (10.1–10.3), `radian-arc` (9.1), `secant-to-tangent` (14.1), `derivative-sign` (14.6, 14.9), `area-between-curves` (14.13). At most one per lesson; never invent one.

## Originality, glossary, length

- **Originality.** Invent every example and check from scratch, with functions, numbers and contexts that differ from every pack question (rule 61: a pack set-up reused with new numbers is still copied, e.g. the same "find $k$ so the line is a tangent" with the same curve family and line). Compare against `pack_digest.py <item> --contexts` (one line per question: its set-up, first worked step and answer), and grep your **reduced** equation too: a set-up that becomes a pack question's equation after one rearrangement is copied, even when the surface numbers differ (e.g. $2\tan\theta\sin\theta = 3$ is $2\sin^2\theta = 3\cos\theta$). `pack_digest.py <item> --steps | grep -i '<your reduced form>'` searches every worked step. A lint fails any block that shares 3 or more numbers, at least 2 of them not round, with one part of a pack question, and any 8-word run copied from the pack (syllabus bullets included).
- **Glossary links.** The first prose use of every planned term you own or use must be a `[[id|label]]` link; `--fix` adds missing ones. Link to terms other items own; never define them. A definition you own covers every case the course uses (rule 57). After `--fix`, check each first link sits in teaching text, not inside another word. `--fix` links the first use wherever it is, `before` checks included, and the gate fails if you then move it: if you don't want a link in a `before` check, reword that check to avoid the term. `--fix` rewrites the whole JSON file, so re-read it before your next edit, and run `--fix` last if a script regenerates the lesson.
- **Prerequisites:** start from the pack's `prerequisites`; cite with `{{lesson:x.y}}` only a lesson that teaches the point (errata 35).
- **Sections, examples, reading time.**
  - Teaching sections: 1 bullet → 2–3 sections; 2–3 bullets → 3–4; 4+ → 4–5.
  - Worked examples: about 4–5 for a narrow item (one statement, few notes, e.g. 1.5, 11.1, 12.3, 14.1, 14.2), 6–9 for a full one, spent on what the papers ask most (the pack's questions show the forms: "show that", find $k$, solve in a domain, sketch, find the area). Every section has at least one check. This overrides the style guide's two-examples-per-section rule.
  - Run `--fix` (it sets `readingMinutes`). Aim for 10–20 minutes for a narrow item and 18–28 for a full one; never more than 32. Keep each check to about 60–90 words including its explain. If you're over, merge sections and cut repetition first; then drop the weaker of two similar examples, never the only example of a question type.
- **Mistakes and exam tips.** Ground mistakes in the pack's real mistakes, rewritten. Exam tips use the syllabus's command words as `command-terms.json` defines them (Calculate, Describe, Determine, Explain, Give, Plot, Show (that), Sketch, State, Verify, Work out, Write, Write down) and say what earns the marks. "Find", "Solve", "Hence" and "Exact" are instructions, not command words: a tip may explain "hence" (use the previous part) and "exact" (leave π, e, ln, surds) without calling them command words.

## Writer: done when

The gate prints PASS for every check, and `python3 $R/scripts/lint_practice.py . <item>` prints 0 flags (or each remaining flag is a deliberate choice you list under JUDGEMENT CALLS). Then reply with only:

```
SECTION: <item> <title>
STATUS: done | blocked
COVERAGE: <bullet id> -> <section ids>, one line per bullet
JUDGEMENT CALLS: <scope choices, anything uncertain, or none>
```

## Verifier

Read the lesson blind, against the pack, `review-errata.md` and this brief. Work out every answer yourself, by hand or with SymPy (`$AA_NOTES_PYTHON`).

1. **Accuracy.** Every statement, step, answer, option, sketch and explanation is correct. Each `verify.truth` is computed from the question's data and matches the question text exactly (domain, precision, units).
2. **General statements.** For every definition, rule, method line, takeaway, exam tip and cheat-sheet fact, look for a counterexample or an unstated condition (zero, negatives, $a = 0$, a repeated root, a disconnected domain, a function that isn't one-one, a log of a non-positive number, an area below the axis). A rule that only holds under conditions states them in the line itself (errata 1). Check these classic errors explicitly:
   - **Functions:** a range is stated for $\mathrm{f}(x)$, not $x$; the domain of $\mathrm{f}^{-1}$ is the range of f and its range the domain of f; a function needs exactly one output for each input in its domain; one-one means each output from exactly one input (a horizontal line meets the graph at most once *over the stated domain*); $\mathrm{fg}(x) = \mathrm{f}(\mathrm{g}(x))$ (g first); fg exists only when the range of g lies inside the domain of f; a function and its inverse are reflections in $y = x$ only when the axes have equal scales, and meet on $y = x$ for increasing functions (they can also meet off it for decreasing ones); $\mathrm{f}^{-1}(x) \neq \frac{1}{\mathrm{f}(x)}$.
   - **Modulus:** $|\mathrm{f}(x)|$ reflects the parts below the x-axis and has cusps where f crosses the axis; solving $|ax + b| = cx + d$ needs each candidate checked (a candidate with $cx + d < 0$ is rejected); $|A| < c$ means $-c < A < c$ only for $c > 0$; squaring both sides is valid for $|A| = |B|$ and for $|A| < |B|$; "between the critical values" or "outside them" follows from the sign only for $|A|$ against a constant: with a modulus or a line on the other side, test a value in each region (a mistake or tip that says "$<$ means between" is false).
   - **Quadratics:** completing the square $a(x + p)^2 + q$ gives the vertex $(-p, q)$, a minimum when $a > 0$; the discriminant conditions need $a \neq 0$; "real roots" includes equal roots ($b^2 - 4ac \geqslant 0$); a line is a tangent when the *combined* quadratic has discriminant 0; a quadratic inequality's solution comes from the critical values and the sign of $a$ (sketch it); "$x < 1$ or $x > 6$" is never written $6 < x < 1$.
   - **Polynomials:** the remainder on dividing by $ax - b$ is $\mathrm{p}\!\left(\frac{b}{a}\right)$ (by $x + 2$ it is $\mathrm{p}(-2)$); a factor means remainder 0; factorise a cubic fully; a cubic with positive leading coefficient goes from bottom-left to top-right; a repeated factor touches the x-axis.
   - **Logs and exponentials:** log laws hold for positive arguments; $\log(a + b) \neq \log a + \log b$; $\lg$ is base 10; $\log_a b = \frac{\log_c b}{\log_c a}$; reject solutions that make a log's argument non-positive; $y = \mathrm{e}^x$ has asymptote $y = 0$ and $y = k\mathrm{e}^{nx} + a$ has $y = a$; $y = \ln(ax + b)$ has the vertical asymptote $x = -\frac{b}{a}$.
   - **Straight-line form:** name $Y$ and $X$; for $y = Ax^n$, $\lg y = n\lg x + \lg A$ (gradient $n$, intercept $\lg A$); for $y = Ab^x$, $\lg y = x\lg b + \lg A$; the intercept is where $X = 0$, which may be off the drawn graph.
   - **Circles:** $x^2 + y^2 + 2gx + 2fy + c = 0$ has centre $(-g, -f)$ and radius $\sqrt{g^2 + f^2 - c}$ (needs $g^2 + f^2 - c > 0$); a tangent is perpendicular to the radius at the point of contact; two circles with centres $d$ apart touch when $d = r_1 + r_2$ or $d = |r_1 - r_2|$, intersect at two points when $|r_1 - r_2| < d < r_1 + r_2$.
   - **Radians and trigonometry:** $s = r\theta$ and $A = \frac12 r^2\theta$ need $\theta$ in radians; the six functions' signs by quadrant; $\sec x = \frac{1}{\cos x}$, not $\cos^{-1} x$; amplitude belongs to sin and cos (tan has none); the period of $\sin bx$ and $\cos bx$ is $\frac{360°}{b}$ ($\frac{2\pi}{b}$), of $\tan bx$ is $\frac{180°}{b}$ ($\frac{\pi}{b}$); when solving for $bx + c$, transform the domain first; never divide by a factor that can be zero (factorise instead); every solution in the domain, and none outside it; $\operatorname{cosec}$, $\sec$, $\cot$ are undefined where their reciprocals are 0; a proof works from one side to the other (or both to a common form), never by assuming the identity.
   - **Permutations and combinations:** order matters for permutations; $0! = 1$; "at least one" via the complement; restrictions handled first (the "together" block, the fixed ends).
   - **Series:** the $(r + 1)$th term is $\binom{n}{r}a^{n-r}b^r$ (the first term has $r = 0$); a coefficient includes the sign and the powers of any number inside the bracket; $u_n$ vs $S_n$; a sum to infinity exists only when $|r| < 1$; an AP has a common difference, a GP a common ratio (a constant sequence is both).
   - **Vectors:** the unit vector is $\frac{\mathbf a}{|\mathbf a|}$; position vector of $B$ minus position vector of $A$ gives $\overrightarrow{AB}$; speed is the magnitude of velocity; position at time $t$ is $\mathbf r_0 + t\mathbf v$ for constant velocity; equating like vectors needs non-parallel base vectors.
   - **Differentiation:** derivatives of trig functions need radians; the chain rule's inner derivative; the quotient rule's order; the normal's gradient is $-\frac{1}{m}$ (and is vertical where $m = 0$); stationary points need $\frac{\mathrm{d}y}{\mathrm{d}x} = 0$ *and* both coordinates; "$\frac{\mathrm{d}^2y}{\mathrm{d}x^2} > 0$ means a minimum" holds *at a stationary point* (errata 1), and when the second derivative is 0 the test is inconclusive (use the first derivative test); connected rates multiply in the right order with units; a small increment uses $\delta y \approx \frac{\mathrm{d}y}{\mathrm{d}x}\,\delta x$ and is an approximation; optimisation must justify max or min.
   - **Integration:** $+\,c$ on every indefinite integral; $\int (ax + b)^n\,\mathrm{d}x = \frac{(ax + b)^{n+1}}{a(n + 1)} + c$ for $n \neq -1$, and $\int \frac{1}{ax + b}\,\mathrm{d}x = \frac{1}{a}\ln|ax + b| + c$ (the modulus can be dropped only on a domain where $ax + b > 0$, and a line saying so carries that condition); integrals of trig functions need radians; a region below the x-axis gives a negative integral, so an area crossing a root is split; the area between two curves is $\int (\text{upper} - \text{lower})$; one constant fixes one condition on a connected domain (errata 4).
   - **Kinematics:** $v = \frac{\mathrm{d}s}{\mathrm{d}t}$, $a = \frac{\mathrm{d}v}{\mathrm{d}t}$; "at rest" means $v = 0$; "initially" means $t = 0$; distance travelled differs from displacement when $v$ changes sign, so split at the times $v = 0$; speed is $|v|$, so a speed–time graph reflects the negative parts of the velocity–time graph.
3. **Coverage.** Every bullet is taught and covered by a goal; the notes' scope limits are respected; nothing beyond the syllabus is presented as required; neighbouring lessons' content is linked, not duplicated.
4. **Exam fit.** Non-calculator methods for anything P1 can ask; accuracy conventions; formulas tagged `booklet` only when on the List of formulas; command words as `command-terms.json` defines them.
5. **Practice.** Every check applies the method and passes "Practice that is exam-ready". A recall-only check, a giveaway hint, a filler option, a key that stands out by form, or a check that repeats the example above it is a finding.
6. **Teaching.** A stuck 15-year-old could follow every step. Figures match the maths, the text and the alt text.
7. **Originality:** no pack set-up, function or number set reused, including after one rearrangement step (grep the reduced equation with `pack_digest.py <item> --steps`).

Run the gate, then probe one example or multiple-choice id with a wrong answer: `/Users/sakshamgoel/Documents/ProjectsInternships/research/aa-course-notes/.venv/bin/python scripts/notes/check-math.py --course igcse-additional-maths-0606 --verify <item> <id> '<wrong answer>'` must FAIL (set the same `AA_RESEARCH_DIR` first). For a numeric check, also probe the key ± half a unit in the last place: both must FAIL (errata 67).

**You fix minors yourself.** Edit only this item's lesson, glossary, figure and sidecar files, re-run the gate until it passes, and list each fix. **Don't fix criticals.** Report them with the correct maths; a fixer will act on them.

- **Critical:** wrong maths or answer; a sketch with a wrong feature; a general statement false as written; a bullet not taught; a `truth` not computed from the question; copied pack set-ups; a check that fails errata rules 46–49, 53, 54 or 60; anything that would leave a student unable to follow the lesson.
- **Minor:** everything else worth fixing.
