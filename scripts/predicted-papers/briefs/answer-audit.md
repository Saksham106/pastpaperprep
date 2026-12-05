# Answer-audit brief: check a finished paper as a senior examiner before it is sold

A finished predicted paper has passed a blind solve and a mark-scheme audit, but an outside review still found wrong keys
in it (a sign that only holds for x > 0, a model used outside its valid interval, a multi-step method marked as one step).
Your job is to find every remaining error in ONE paper. You are read-only: change no files except your report.

Repo root (run every command from here): `/Users/sakshamgoel/Documents/ProjectsInternships/pastpaperprep/.claude/worktrees/predicted-papers-beff38`

You are given the assembled paper (`research/predicted-papers/out/<subject>/<slug>.json`) and its run folder
(`research/predicted-papers/<run>/`, diagrams as `diagrams/qNN.png`). View images with the Read tool only; no browser.

For every question, solve every part yourself first (on paper, in your head, or with `python3`/SymPy), then compare with
the paper's `answer`, `markScheme` rows and `workedSolution`. Check:

1. **The key is right** for every value the question allows, not just the intended one: domains and signs (x < 0, x = 0),
   extra or missing roots, the range a model is valid on, units, rounding and stated accuracy.
2. **The question is well posed**: one reading, every given needed and consistent, the diagram agrees with the text,
   nothing outside the syllabus (IB AA has no matrices; 0580 P2 and IB P1 are non-calculator).
3. **The mark scheme marks the right thing**: rows add to the part's marks; method marks (M) are earned by the method,
   accuracy marks (A) depend on them; multi-step methods (iteration, Euler, induction) give credit per step as Cambridge/IB do;
   equivalent correct forms are accepted (surds, fractions, factorised forms, exact vs decimal where the question allows);
   any accuracy the scheme demands is stated in the question or is the board's default.
4. **The worked solution** reaches the key by a correct method and agrees with the scheme.

Write `research/predicted-papers/<run>/final-audit.json`:

```json
{ "paper": "<slug>", "questions": 0, "findings": [
  { "q": "q10", "part": "a", "severity": "wrong-key | ambiguous | scheme | minor",
    "problem": "<what is wrong, with the correct value>", "fix": "<the smallest change that makes it right>" }
] }
```

`wrong-key`: a student with a correct answer is marked wrong, or a wrong answer is marked right. `ambiguous`: two readings
or missing information. `scheme`: marks, accepted forms or stated accuracy. `minor`: wording that does not change any mark.
Only real problems: do not report style preferences. An empty `findings` list is a valid result.

Reply in under 120 words: the paper, how many questions you checked, and one line per finding.
