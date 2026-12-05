# Fix brief: apply final-audit findings to one finished paper and re-gate it

A senior answer audit (`<runDir>/final-audit.json`, plus any extra findings in your prompt) found problems in a finished,
gated paper. Fix them through the normal pipeline so the paper stays stamped and gated. Repo root (run every command
from here): `/Users/sakshamgoel/Documents/ProjectsInternships/pastpaperprep/.claude/worktrees/predicted-papers-beff38`

Follow every rule in `scripts/predicted-papers/briefs/runner.md` (no edits outside your run folder and its out file,
no commits, ~3 agents at a time, retry on the concurrent-agent limit, keep earlier rounds), and its step 5 fix loop.

1. **Check each finding yourself** before acting: solve the part, read the slot (`slots/qNN.json`). Fix only real
   problems; if you disagree, say why in the report. Make the smallest change that makes it right: a key, accept list,
   scheme row or guidance, worked-solution sentence, a domain condition in the stem ("where x > 0"), or a diagram spec.
2. **Re-check changed slots**: archive old files, regenerate packets and audit requests for those slots
   (`solver-packets.mts <runDir> qNN,qMM`, `audit-requests.mts <runDir> qNN,qMM`), run a fresh blind solver (model
   `fable`, `briefs/solver.md`) for any slot whose question text or diagram changed, and a fresh audit (model `sonnet`,
   `briefs/audit.md`) for every changed slot. Re-render diagrams you changed (`render-diagrams.mts <runDir>`), keeping
   every other diagram byte-for-byte (back them up first and restore any that changed).
3. **Gate and assemble**: `gate.mts <runDir> <bankKey>` must pass, then
   `assemble.mts <runDir> <bankKey> <outFile> opus fable sonnet` and `review-html.mts <outFile> <runDir>/review.html`.
4. Write `<runDir>/final-audit.fixed.json`: per finding `{ q, part, action: "fixed" | "declined", note }`.

Report (under 150 words): paper, each finding → fixed/declined (one line), gate result, out file.
