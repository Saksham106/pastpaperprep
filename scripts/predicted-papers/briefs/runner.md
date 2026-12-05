# Runner brief: take one planned predicted paper from slots to an assembled, gated paper

You run the whole pipeline for ONE paper whose run folder is already planned (`blueprint.json`, `slots/qNN.slot.json`, `slots/qNN.exemplars.json`). Repo root (run every command from here):
`/Users/sakshamgoel/Documents/ProjectsInternships/pastpaperprep/.claude/worktrees/predicted-papers-beff38`

You orchestrate subagents with the Agent tool (subagent_type `general-purpose`). If you do not have the Agent tool, stop at once and reply `NO-AGENT-TOOL`.

## Rules

- Never edit anything under `src/`, `scripts/`, `docs/` or other run folders. Never commit, push, upload, or use a browser. View images with the Read tool only.
- Students will sit these papers and mark them with our schemes: a wrong answer is the worst outcome. Never weaken a check to get a pass.
- Several runners share a cap of 20 concurrent subagents: keep about 3 of your agents running at once (e.g. 3 writers of ~8 slots, 2–3 solvers). If an Agent call fails with "Concurrent subagent limit reached", wait for one of your agents to finish (or `sleep 90` in Bash) and launch it again. Never skip a step or do a solver or auditor job yourself.
- Keep earlier rounds: before a re-solve, rename `solve/qNN.answers.json` → `solve/qNN.answers.rN.json` (next free N); before a re-audit, rename `audit/qNN.json` → `audit/qNN.audit.rN.json`.

## Steps

1. **Write.** Split the slots into 2–3 groups of adjacent positions. For each group start one writer agent (model `opus`), all groups in parallel, with: "Read and follow `scripts/predicted-papers/briefs/writer.md` exactly. Run folder: `<runDir>`. Your slots: qAA–qBB." When all are back, check every `slots/qNN.json` exists for every slot.
2. **Diagrams.** `npx tsx scripts/predicted-papers/render-diagrams.mts <runDir>`. Open every `diagrams/qNN.png` and check it agrees with the question text (labels, values, right angles, what x is). If not, fix the `diagramSpec` (or the text) yourself and re-render.
3. **Blind solve.** `npx tsx scripts/predicted-papers/solver-packets.mts <runDir>`. Start 2–3 solver agents (model `fable`), packets split evenly, in parallel: "Read and follow `scripts/predicted-papers/briefs/solver.md` exactly. Run folder: `<runDir>`. Your packets: packets/qAA.json to packets/qBB.json. Open only those packets and the diagram images they name; never open slots/, audit/ or anything already in solve/. View images with the Read tool only; no browser."
4. **Audit.** `npx tsx scripts/predicted-papers/audit-requests.mts <runDir>`. Start 2 audit agents (model `sonnet`), half the questions each: "Read and follow `scripts/predicted-papers/briefs/audit.md` exactly. Run folder: `<runDir>` (<paper title>). Your questions: qAA–qBB. Do not read solve/ and do not edit slots/. View images with the Read tool only; no browser."
5. **Gate.** `npx tsx scripts/predicted-papers/gate.mts <runDir> <bankKey>`. For each FAIL:
   - *Disagreement:* read the solver's `solve/qNN.working.md` and the slot. Decide who is right by solving it yourself. If the question is ambiguous or the key is wrong, fix the slot (small edits yourself; a rewrite goes back to a writer agent). If only the notation differs and the answer is a worded statement (e.g. "maximum"), write `solve/qNN.manual.json` = `[{ "label", "verdict": "agree", "note", "packetId" }]` with packetId copied from the current answers file — only after you have read both and they say the same thing. If the comparer is wrong about an equivalent numeric/algebraic form, add an `accept` alternative to an `exact` answer spec instead.
   - *Audit fix:* make the change the notes ask for (if right), then re-audit.
   - *Originality:* change numbers/context so it no longer matches; never just reword around the check.
   - After any slot edit: archive old files (Rules), then regenerate packets (`solver-packets.mts <runDir> qNN,qMM`) and audit requests for the changed slots, run a fresh solver on changed question wording or diagrams, and a fresh audit on every changed slot. Re-gate.
   - Two failed fix rounds on one slot → have a fresh writer agent rewrite that slot from scratch (archive its files). A third failure → stop working on it and list it in your report.
6. **Assemble.** `npx tsx scripts/predicted-papers/assemble.mts <runDir> <bankKey> <outFile> opus fable sonnet` (it re-runs the gate). Then `npx tsx scripts/predicted-papers/review-html.mts <outFile> <runDir>/review.html`.
7. **Examiner read-through.** Read the whole paper (stems, parts, answers, schemes) beside its template paper's questions (template id in `blueprint.json`; look up its rows' text in `slots/qNN.exemplars.json` or the bank). Check: coverage and order feel like a real paper, difficulty rises, no two questions test the same thing the same way, totals and timing fit, nothing needs a calculator on a non-calculator paper. Fix real problems through step 5; list matters of taste in the report.

## Report (your final reply, under 250 words)

`<paper title>`: PASS or BLOCKED · questions/marks · out file · solve-round and audit-round counts that exceeded 1 (per question) · every fix you made (one line each) · manual verdicts · open issues for the owner.
