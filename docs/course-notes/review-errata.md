# Review errata: what owner reviews caught after our pipeline

Every verifier, topic pass and extracts audit reads this list and checks the course against each rule that applies.
Add a line whenever a review finds a new class of error. Each line is the general rule, then where it was caught.

## Rules a lesson's own wording broke

1. **A standalone line keeps the conditions the lesson states.** Cheat-sheet facts, glossary definitions, takeaways, exam tips and command-term examples are read on their own. Most review findings were one of these dropping a condition the body had:
   - "positive second derivative means minimum" needs "at a stationary point" (0580 2.12);
   - ΔS = Q/T needs a reversible transfer, not just constant T (Physics 2.10);
   - PV^γ = constant needs a reversible adiabatic process of an ideal gas, not just "no heat flow" (Physics 2.11);
   - ε = BvL needs rod, velocity and field mutually perpendicular (Physics 4.9);
   - "take moments about the support" must be the *other* unknown support (Physics 1.12).
2. **Percentage error uses the accepted value's magnitude.** Agreement means |x − x_ref| ≤ Δx. Never compare a % error with a % uncertainty that has a different denominator (Chemistry 7.2, Physics 6.3).
3. **A rule's direction claim needs its scope.** Euler's method over/under-estimates by concavity only for one step from a point on the curve, or for small steps (AA 5.18). An indicator suits a titration when its range lies in the steep part of the curve, not only when it contains the equivalence pH (Chemistry 6.6).
4. **One arbitrary constant fixes one condition only on a connected domain** (AA 5.5).
5. **Cancel common factors fully before calling a root a hole or an asymptote** (AA 2.13).
6. **One parameter per free unknown** in an infinite solution set (AA 1.16).
7. **Statistics examples obey their own conventions.** Rounding a stratified sample can't give a negative stratum (use floor + largest remainders); a box-plot whisker stops at the last value inside the fences (AA 4.1, 4.2).
8. **Choose a model from the stated relationship, not from the data's direction.** "y falls as x grows" doesn't make it inverse proportion (0580 2.8).
9. **An explanation's arithmetic matches its own numbers.** Average speed, stage times and the like are recomputed, not described (0580 1.12).
10. **Graph-reading answers accept a range** (`verify.reading`), never one exact integer (0580 9.6).
11. **Graphs: name the axes.** Impulse is the area under force–time, not momentum–time (Physics 6.4).
12. **Logarithmic readings are not subtracted directly.** Convert dB to intensity first (Physics 6.1).
13. **Average versus individual values.** An average oxidation state isn't any one atom's (Chemistry 3.3).
14. **Signs follow the definition the lesson gives.** If Δλ is observed minus emitted, a receding source has positive Δλ and negative Δf (Physics 3.9).
15. **Speed versus acceleration in analogies.** Steepest slope gives the greatest acceleration, not the greatest speed (Physics 4.2).
16. **Command-term examples are correct physics or maths too.** "No resultant force, so constant momentum, so no change in velocity" (Physics command terms).

19. **Rounding a number of periods depends on the question.** Up to reach a target, down to count full payments or withdrawals the money covers (AI 1.7).
20. **A graph's excluded end is an open circle only when the function has a finite value there.** Otherwise it is an asymptote (AI 2.3).
21. **Systematic sampling with k = ⌊N/n⌋ never picks the end of the list** when n doesn't divide N (AI 4.1).
22. **Candidates for turning points and inflexions include where f′ or f″ is undefined but f exists** (x^(2/3), x^(5/3)), once fractional powers are taught (AI 5.2, 5.10).
23. **s_{n−1}² is unbiased for σ²; s_{n−1} is not exactly unbiased for σ** (AI 4.16).

25. **Standalone lines in a two-tier course carry their tier.** Exam tips, mistakes and glossary definitions in a Core lesson that use Supplement content (an Extended equation, experiment or rule) must be marked Extended, or say "(Extended: …)" inside a Core glossary entry; otherwise Core students see content they are not taught (0625: 2.2.2, 2.2.3, 2.3.3, 4.2.x glossary).
26. **Diagrams use the board's own symbol sheet.** Check every circuit figure against it, symbol by symbol: writers drew a generator as a circle (it is a square with G), a home-made relay, a fuse with no wire through it (the resistor symbol) and cells where the question says "d.c. supply" (0625 4.3.1, 4.4, 4.5.x). Render the symbol page (`pdfplumber` `page.to_image()` works without poppler).

27. **Tier applies to recalled numbers too.** A Supplement-only value (0625: the speed of light, a light-year in metres) on a Core surface is either flagged Extended or framed as given data; this includes glossary entries and "Learn this" lines (0625 3.4, 6.2.2).
28. **A check's key must follow from what the question states.** A hotter motor or lamp does not prove it wastes more energy (cooling is unstated); state the wasted energy or the input instead (0625 1.7.3).
29. **A reading taken from a non-zero start is a difference.** Half-life from any point on a decay curve is the later time minus the starting time, in the method, tip, mistake and takeaway lines alike (0625 5.2.4).

30. **A biology rule names the group it holds for.** "Prokaryote DNA is naked" (bacteria, not archaea), "80S ribosomes" (eukaryote cytoplasm; mitochondria and chloroplasts have 70S), "all animals feed holozoically" (tapeworms absorb), "essential amino acids can't be made" (in the body; plants make all 20) (IB Biology 1.5, 1.6, 2.3, 2.17).
31. **A genetics line carries its inheritance mode and cross.** "A recessive allele shows only in a homozygote" and "an affected child means both parents are carriers" hold for autosomal genes only; 9 : 3 : 3 : 1 is the cross of two double heterozygotes, 1 : 1 : 1 : 1 the test cross (IB Biology 4.16, 4.17, 4.19).

32. **A standalone formula defines its symbols on the line.** Compound interest rows used r, k, n and i with no key; v² meant the mean square speed; I(x) was defined only in another row (AA 1.4, 5.18; Physics 2.x). Bare `learn` rows also name the shape or quantity (0580 "A = bh"). Booklet rows in AA, AI and 0580 now show the booklet's own label; Physics and Chemistry rows don't, so their conditions go in the TeX.
33. **Fix every copy of a line.** The same claim sits in the body, the takeaways, the topic's "Which method when" file, a second lesson's cheat-sheet row, and a figure's alt text and SVG `<title>`. A fix to one copy left the error in the others (AA 2.2, 2.11, 5.11, 5.13; 0625 4.3.3; Chemistry 7.3 figure).
34. **A justification states the true rule, not its converse or a sufficient test.** "Equal when the real parts are equal" (AA 1.14), concavity defined as f″ > 0 (AA 5.x, clashes with x⁴), "co-functions have negative derivatives" (cosec, AA 5.15), "bond formation releases energy, so Ea is low" (Chemistry). Check explanations that dismiss a distractor need a reason that actually rules it out.
35. **A {{lesson:x.y}} citation points to the lesson that teaches the point** (AA 1.14 cited 1.12 for a property 1.12 never shows). An SL lesson names an HL topic without linking to it, or puts the link in an hlNote (the validator fails such links).
36. **SL lessons don't teach AHL methods outside an hlNote,** in prose, check keys or method lines: the x-on-y regression line in AA 4.4, continuous beta spectra in Physics 5.7. This is rules 25 and 27 for the IB courses.
37. **Answers keep the data's significant figures.** 4.50 − 4.05 = 0.45 V (2 s.f.); 3 s.f. from 2 s.f. data in Chemistry 7.3; 392 J for "390 J to 2 s.f." in 0625. Use `\approx` and a `rounded` verify kind, not an `exact` verify set to the wrong precision.
38. **Exam tips about marks match the mark scheme.** The induction R mark needs the earlier marks (AA 1.15); a relative-speed shortcut does not earn the elastic-collision marks (Physics 1.7); "write down" carries no method marks.
39. **A test's conclusion names its significance level,** for correlation critical values, goodness-of-fit p-values and confidence-interval judgements (AI 4.x).
40. **A standalone line names the set-up it assumes:** the frame and direction in Galilean and Lorentz transformations (Physics 1.x), which solution is in the burette for a pH curve, and half-equations written as reductions (Chemistry).
41. **Content that isn't examined stays off the cheat sheet** and out of DEFINITION blocks: latent heat was removed from the 2026–28 0625 syllabus; rows the lesson calls "enrichment" had `cheatSheet: true`.
42. **No textbook myths.** Brownian motion of whole pollen grains (0625) and the bound-water model of osmosis, where solute "holds" water so less is "free" (IB Biology 2.6, text, example answer and figure). IB wants random movement, a membrane that holds back the solute, and the net direction.
43. **A figure's axis description gives the axis, not the last labelled tick.** Otherwise a plotted point seems to be off the scale (Chemistry 7.3).
44. **A tier or wording fix keeps the condition that makes the line true.** Moving content to Extended dropped "in the form $y = mx + c$" from a 0580 3.6 cheat-sheet line (it then read the gradient of $2x + 5y = 7$ as 2). It also dropped "ignoring any minus sign" from the 0580 7.1 enlargement definition. Before cutting words from a standalone line, check the line is still true for every case the course teaches.
45. **A graph-reading check accepts half a small square either way** and says so in its explain. Mark it `verify.reading` with a `maxTolerance`, and don't put the exact reading in the hint: that stops testing the skill (AA 4.2 cumulative frequency, Chemistry 5.3 tangent, 0625 7.4 interpolation, 0580 2.10).

46. **A hint names the method, never the deciding fact.** Rule 45 for every check: "two of the options are not mutagens", "pick the one that divides by $n$", "rounding doesn't change the type" and "which lies furthest outside the measured loads" each gave the answer away (practice pass, all IB courses).
47. **Four options, each a real slip.** A wrong option comes from a mistake students make (wrong sign, swapped ratio, the other calculator output, a true statement that doesn't answer the question). Avoid joke options, options from another category, an option that breaks a rule stated just above (a negative area), and a key that is the longest or only qualified option. The explain traces the most tempting wrong option to its slip, and that slip's number is recomputed (Biology 1.x, AA 5.11, Physics 1.12, 4.3).
48. **A check is never the example above it again.** A check placed after a worked example on the same case must change the deciding condition, and a mistake or tip next to a check uses different numbers. Neighbouring lessons don't repeat the same example or check (Chemistry 6.14, Physics 1.2, 4.9, AA 3.8, 2.3–2.4).
49. **An ANSWER line covers every part the question asks,** including a deduction or conclusion, and the verify (or a sidecar) checks every part, not just the last value. If the verify kinds can't read a part, add a sidecar or cut that part from the question (AA 5.19, AI 5.x, Biology 2.10).
50. **Recompute a reviewer's suggested key before using it.** Review fixes proposed wrong keys and wrong distractor arithmetic (Physics 5.3, AI 4.11, 4.14), and some reused a past-paper set-up word for word.
51. **A numeric check's answer must separate the right route from common slips.** $s_n$ and $s_{n-1}$, or the booklet $h$ and a calculator's $h$, must not round to the same published value. Say which sign or constant is expected (a percentage decrease, `signed: true`), and use the data booklet's constants (it prints $h$, $c$ and $e$, not $hc$) (AI 4.x, Physics 5.2).
52. **Gate quirks to plan around.** The `choice` verify kind rejects options containing `$maths$` or `\ce{}`, so write word options in plain text with Unicode (mol dm⁻³, −1) or use a maths kind or sidecar. `rounded` and `exact` read the value after the last `=`, so prose goes before the maths. A glossary term in a check's text can move the term's first link there under `--fix`.
53. **A wrong option must have a different value from the key.** An unsimplified form of the right answer ($6\sqrt{12}$ for $12\sqrt{3}$) is accepted by the `exact` kind, so it can't be a distractor unless a sidecar checks the form. Before calling a distractor filler, check it against the lesson's own mistake blocks: it may be the named slip (0580 1.18).

54. **The key never gives itself away by form.** Two IGCSE Chemistry 6.3 keys passed the gate and every other rule: "the yield is already high, so a higher pressure would add cost and risk for little gain" against three short distractors, and "sulfur or a sulfide ore" against one-word options. A key over about 1.4 times the longest distractor, the only option with "or", "so" or "because", or the one option missing a phrase every distractor shares is answerable without the chemistry. The 0620 full run found more forms of the same tell: the only negated option (2.5: every distractor "conducts"), the only one with a form word ("anhydrous", 10.1), the only comparative or hedged one, the extreme value, the union of the distractors, and every distractor opening with the same words (1.2: "ethanol particles…" against "gas particles…"). `lint_practice.py` flags these as candidates.
55. **Avoid number collisions in data.** IGCSE Chemistry 3.3.1 used Mg ($A_\text{r}$ 24) in a gas-volume check with 24 dm³/mol, so a student who used 24 for the wrong reason reached the key. Choose data where no two quantities share a value, or say so in the explain.
56. **Teach the exam's reverse question.** IGCSE Chemistry pilots only ever reasoned forwards: from ΔH to the shift (6.3), from moles to mass (3.3.1), from ion to result (12.5). Papers also ask from an observed colour change back to the sign of ΔH, from a mass and gas volume back to $M_\text{r}$, and from an observations table, including "no change" rows, back to the ions present.
57. **A glossary definition covers every case the course uses.** "A precipitate forms when two solutions are mixed" was contradicted by the same lesson's limewater test (IGCSE Chemistry 12.5).
58. **Don't add a number the syllabus doesn't define.** r.t.p. was glossed "about 20 °C" (IGCSE Chemistry 3.3.1); 0620 prints only "24 dm³ at room temperature and pressure", and other boards use 25 °C. Use the syllabus's words.
59. **An `explanation` verify can't tell parts apart.** Its `requires` phrases aren't tied to (a), (b), (c), so an answer with the directions swapped between parts passes (IGCSE Chemistry 6.3). Give each phrase its direction and forbid the swapped ones, or split the parts into separate checks.
60. **A check's answer is never printed above it.** 0620 11.2 asked for the name of $\ce{CH3CH2CH2COOH}$ directly below an example that printed "butanoic acid is CH3CH2CH2COOH"; 8.5 asked the worked example's neon question again in new words; 9.1 gave the example's property pattern with new numbers. The same compound asked the other way round, or the answer in a mistake or text block just above, is recall, not practice (rule 48 applies across the whole section, not only to the block above).
61. **A pack set-up reused without numbers is still copied.** 0620 11.8 asked the monomer of the pack's poly(but-2-ene) chain: same substance, same question, no numbers, so the originality lint passed it. Grep the pack for the compound names and structures a check uses.
62. **Lessons that share practical contexts share checks.** 0620 13.1 and 13.2 both tested a flammable liquid warmed in a water bath, with two identical distractors. Checks in a run of practical or skills lessons are compared with each other, not only with the pack.

## Rules for the answer gate

17. **Every new answer kind gets mutation tests before it ships.** Each review of a new gate found 3–4 holes: containment instead of equivalence, sample points instead of proof, a zero factor accepted, denominator exclusions dropped, `+ C` erased, an isomer accepted by composition (AA, 0580, Chemistry).
18. **Numeric checks must not accept 0 for a tiny answer, and must parse standard form.** The browser check scales its tolerance and reads 1.5e24 or 1.5×10^24 (Physics, fixed in the component).
24. **A sidecar reads the whole answer, not just the parts it extracts.** Matrix sidecars ignored a scalar written before the matrix (½ × the right inverse passed; 0 × an eigenvector passed) and erased a `+ C`. Use `mathparse.parse_matrices`, and `keep_constant()` anywhere that isn't an antiderivative (AI 1.14, 1.15, 3.9, 3.15, 4.19).
