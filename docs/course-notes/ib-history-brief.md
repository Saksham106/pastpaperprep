# IB History notes: writer and verifier brief

One lesson per item of the IB History course (guide first assessment 2017, exams to November 2027), SL and HL. Phase 1: 126 lessons; phase 2a: 180 more, 306 in all (`src/content/notes/ib-history/items.json`). Phase 1 list:
- **Skills:** P1.1–P1.4 (Paper 1 sources), P2.1–P2.3 (essays, Papers 2 and 3), P3.1–P3.2 (Paper 3, HL).
- **Paper 1 prescribed subjects:** PS3 (Move to global war), PS4 (Rights and protest): one lesson per bullet group.
- **Paper 2 world history topics:** T10 (Authoritarian states), T11 (20th-century wars), T12 (Cold War): framework lessons plus lessons on the states, wars, leaders and crises schools most often teach.
- **Paper 3 HL sections:** Europe 12–16 and the Americas 12, 13, 14, 16, 17: about one lesson per guide bullet.

**Audience:** students aged 16–18, including stuck students learning the topic from this lesson alone. An IB History teacher will review the lessons. A student studies one prescribed subject, two world history topics and (HL) three sections of one region, so every lesson must stand on its own within its unit.

`R` = `/Users/sakshamgoel/Documents/ProjectsInternships/research/course-notes-history`.

**Read first:**
- `docs/course-notes/aa-style-guide.md` §1–10, §13, §16 and §19 (voice, lesson shape, blocks, examples, checks, glossary, links, mistakes, figures, the "don't" list). Everything applies except maths-specific rules and where this brief differs.
- `docs/course-notes/review-errata.md`: rules 1, 31, 33, 38, 44, 46–48, 54, 57, 59–64, 68–72, 77, 78, 85, 91, 92, 94 matter here, plus the History rules H1 onward in their own section at the end (numbered H so they never clash with other courses' new rules).
- **The standard to copy (shape, depth, tone; not content):** the verified pilot lessons `lessons/PS3-3.json` (prescribed subject), `T10-3.json` (world history topic), `EU12-5.json` (HL section) and `P1-2.json` (skills). Read the one of your kind; skim, don't study, the others.
- **Phase 2a models** (verified pilot, same standard): `PS5-2.json` (a prescribed subject on genocide: sensitive history, international response), `T8-3.json` (a single-country Topic 8 case), `AS14-4.json` (Asia and Oceania section) and `AF15-5.json` (Africa and the Middle East section). Phase-1 lessons on overlapping ground (PS4.5–6 against AF15, T10.6–7 against AS14) are linked, not re-taught: a P3 lesson owns depth, a P2 or PS lesson the comparative or source framing.

## Inputs

| What | Where |
|---|---|
| Your item, e.g. `PS3.3` (dashed `PS3-3`) | the task message |
| Pack overview | `python3 R/scripts/pack_digest.py <item>` (`--all` for full mark schemes and P1 sources). Never copy question text, sources, mark-scheme wording, markbands or guide wording. |
| What the pack holds | your guide lines, the unit's whole guide text, the unit's lessons (who owns what), glossary duties, **every past question of the unit**, the most relevant questions with mark-scheme text, and for skills lessons the guide's assessment pages |
| Guide | `R/sources/history-guide-2020-en-ibdocs.txt` (prescribed subjects pp. 16–21, world history topics pp. 22–35, HL options pp. 36–80, assessment pp. 81–92, command terms p. 105) |
| Format and rules | `src/lib/course-notes/types.ts`, `validate.ts`, `inline.ts`; `scripts/notes/verify_kinds.py` (`choice`, `numeric`, `explanation`) |
| Figure helper | `R/scripts/hist_figures.py` (timelines; documented at the top) |

## Outputs (only these files; several writers share the worktree)

1. `src/content/notes/ib-history/lessons/<dashed>.json`
2. `src/content/notes/ib-history/glossary/<dashed>.json`: `TODO:` stubs for the terms you own. Write a real definition for each; add none; touch no other item's file. A stub's note is an unchecked planning note: any fact you keep from it goes in your ledger with a source, or comes out. A term owned by a later lesson (often an HL lesson) is explained in plain words where you use it, not linked.
3. Figures: spec `R/figure-specs/<figure id>.json` → `src/content/notes/ib-history/figures/<figure id>.svg` (id `<dashed item, exactly as written>-<what>`, e.g. `PS3-2-timeline`: the gate matches the prefix case-sensitively, and macOS ignores case, so never create a lower-case twin and delete the other).
4. **`R/claims-ledger/<dashed>.json`** (required): see "Claims ledger".
5. `R/writer-notes/<dashed>.md`: only deliberate deviations and judgement calls, one line each.

Never run git, vitest, a build, `build-content-index.mjs` or `write-receipts.mjs`. No sidecars.

## SL and HL
- P1 and P2 lessons are `"SL"` (both levels sit them). P3 lessons are `"AHL"` (HL only): no level marks needed inside them.
- An SL lesson may point to a P3 lesson with an `hlNote` ("HL: the Europe option goes deeper in {{lesson:EU14.2}}"); it never links a term owned by an AHL lesson.
- **Overlap.** T10 states and T11/T12 wars recur in Europe 14–16 and the Americas 14/16. P2 lessons own the comparative, thematic framing an SL student needs and must be complete without P3. P3 lessons own depth (chronology, named people, policies year by year, historiography) and link back (`{{lesson:T10.3}}`) instead of re-teaching the overview. Within a unit, the pack's "Lessons in this unit" list says who owns what: teach your bullets fully and link the rest in one line.
- **Cover exactly the guide.** P1: the named bullet points of your bullet group. P2: the prescribed content, through the examples your lesson names (the guide's examples are suggestions; ours are the common school choices). P3: "only people and events named in the guide will be named in examination questions": teach every named person and event of your bullet, and enough context to explain them.

## Lesson shape

**Content lessons** (PS, T, region sections), 3–5 sections:
1. **Opening section: the situation and the timeline.** What the lesson explains and why it matters for the exam, in 2–4 short paragraphs, then a `timeline` figure of the 6–12 dated events the lesson relies on (when chronology matters; most content lessons). Facts on the figure are facts in the ledger.
2. **One teaching section per guide bullet (or pair of thin bullets):** narrative where order matters, then analysis: causes and their relative weight, consequences, change and continuity, significance, different perspectives (who gained, who lost, how contemporaries in different countries saw it). Key facts go in the text, dated and specific ("on 18 September 1931 Kwantung Army officers set off a bomb on the South Manchuria Railway and used it as the pretext to occupy Manchuria"). **No `fact` blocks in teaching sections**: every `fact` is a cheat-sheet row, so they belong in the takeaways only. Owned terms as `definition` blocks. A check in every section. **Historiography: one "How historians see it" passage per lesson** (two only in a P3 lesson whose bullets carry two real, separate debates), placed where the unit's past questions invite it; a PS lesson may have none when no debate serves its Q4 demands (Paper 1 rewards sources and own knowledge, not historians).
3. **Closing section "In the exam".** What the unit's past questions ask about this lesson's content (count them by demand from the pack's unit list: "causes" questions, "to what extent X was the main reason", "compare two states", "significance of a crisis"), then **one worked essay plan** (P2/P3) or **one worked source answer** (P1) on a question you wrote, a demand that is **not** one of the unit's past questions (the pack lists them; BM's blind pass found structural copies the writer and verifier missed) but **is in the unit's commonest demand family** and is not a mark scheme's named angle turned into a question (grep `pack_digest.py <item> --all` for your plan's key idea; H11): a different factor to weigh, a different pair of states or wars, a different time span or command term. An element outside every common family is out (H7); a guide-listed factor no question has yet named is fine when the question's shape is a common one. The never-reuse rule covers check prompts too (the lint compares them). The check after the worked example tests a new case, never the example's own thesis (errata 48, 60). The thesis's dates match its evidence (H2). For P1 content lessons the worked example is a Q4-style plan using the lesson's knowledge with invented source references described as "a source that…", or a Q2 on a real source (see Sources).
4. Worked examples (`example`, verify `explanation`):
   - **Essay plan:** a one-line thesis that answers the question; 3–4 analytical points in a deliberate order, each with two or three precise pieces of evidence (dates, names, figures) and its link to the question; a counter-claim and how it is weighed; the judgement. Then **one fully written analytical paragraph** of 120–180 words, then the conclusion, each tagged with what the markband rewards (focus, knowledge, analysis, perspectives, evaluation). Never a whole essay.
   - **Source answer:** the answer as written in the exam, each mark-earning point in its own sentence, tagged with the marks it earns.
5. `mistakes` (3–5): real errors (wrong date, confused events, narrative instead of analysis, one-sided answer, misread command term), drawn from the pack's mark schemes where they say what weak answers do. `examTips` (2–4): what earns the marks, with the paper.
6. **Takeaways:** the last section holds 3–6 `fact` blocks with `cheatSheet: true`, the two most useful first: dated events with their significance, defined policies, the factors that answer the unit's commonest question. Each row stands alone and keeps its condition and date (errata 1).

**Length:** run `validate-lesson.mjs --fix` (it sets `readingMinutes`, at about 150 words a minute; the figure alt counts). Aim for 24–28 minutes, 32 maximum, skills lessons included. **Budget before you write**: list your sections with a word count each so the total is about 3,600–4,200 words, and write to it. The pilot writers lost most of their tokens trimming over-long drafts. If a lesson can't fit, cut narrative detail an essay wouldn't use, never the plan or a check.

## History writing

- **Precision first.** Every event with its date (the day only where an exam answer would use it: the abdication, the seizure of power, a vote, an invasion; otherwise month or year), every person with their role at the time ("Matsuoka Yōsuke, Japan's delegate at the League"), every law and treaty with its year, every figure with its unit and its source. Vague time words ("soon", "later") only after a dated anchor.
- **Calendars and names.**
  - Russia before February 1918 used the Julian calendar: give both on first use ("the February Revolution (23 February by the Julian calendar, 8 March 1917 by ours)"), then Gregorian; event names keep their Russian month (October Revolution). Vague time words ("the last weeks of October", "that spring") follow our calendar too (H1). Figures use our dates only.
  - Chinese names in pinyin with the older form in brackets on first use: Jiang Jieshi (Chiang Kai-shek), Guomindang (Kuomintang). Japanese names family name first (Konoe Fumimaro, Tōjō Hideki), with the common English spelling. Follow the guide's spellings for terms in its bullets.
- **Contested numbers** (casualties, deaths in famines, purges, genocide; also party memberships, crowd sizes and vote counts from partisan sources): give the range scholars give, attributed ("estimates of famine deaths in 1932–33 range from about 5.5 to 8.7 million"), never a single precise figure presented as settled. Every number goes in the ledger with its source.
- **Causation, not narrative.** Every narrative paragraph ends in analysis: why it happened, what it changed, how much it mattered relative to other factors. Use the language of weighing ("the decisive factor", "a precondition rather than a cause", "necessary but not sufficient").
- **Perspectives.** Show how the same event looked to different actors (Tokyo, Nanjing, London, Washington). That is what the markbands mean by perspectives, not just quoting historians.
- **No anachronism or hindsight.** Judge decisions by what was known then; say so when hindsight matters ("in 1938 few expected…").
- **Neutral, respectful, factual on atrocity and racism.** The Holocaust, the Nanjing Massacre, Stalin's famine and terror, apartheid violence, lynching, genocide: state what happened, who did it, to whom, with sourced numbers, without sensational detail and without euphemism. Victims are people, not statistics alone. A regime's racial labels or slurs appear only inside quotation marks as the regime's terms ("the 'Bantu' homelands"), never as our words. No moral equivalence and no relativizing of genocide or its denial; also no editorial moralizing: let the facts carry the weight.
- **Exam-session claims carry their session** (errata 69): "the May 2026 mark scheme expected…", citing the pack id in the ledger.

### Historiography
- Name a historian **only** when you are certain of the historian, the position and roughly where it was argued (the book, with its year). Use well-established debates where the guide's topic has them, for example: the Fischer controversy over 1914 (Fritz Fischer, *Griff nach der Weltmacht*, 1961, and his critics); A. J. P. Taylor's *The Origins of the Second World War* (1961) and its critics; intentionalists and structuralists on Nazi Germany (for example Ian Kershaw's "working towards the Führer"); orthodox, revisionist and post-revisionist Cold War accounts (Arthur Schlesinger Jr.; William Appleman Williams; John Lewis Gaddis); Richard Pipes (*The Russian Revolution*, 1990: a coup by a conspiratorial party) against social historians such as Alexander Rabinowitch (*The Bolsheviks Come to Power*, 1976) on 1917; Sheila Fitzpatrick on Stalinism and social mobility (not as the leader of the 1917 "from below" school); Robert Conquest on the Terror; Akira Iriye on Japan and the US.
- **The source must state that historian's own position**: the book, the publisher's page, a scholarly review of that book, or the historian's own article. A page where someone describes a school of thought is not enough, and every clause you attach to a name ("she still faulted…", "on Pérez's figures") needs that support; otherwise make it the lesson's own judgement, unnamed (H9).
- Attribute the position, not a quotation, unless you have the exact words and the page or a reliable quotation source (then ≤ 25 words, in quotation marks, in the ledger with its source).
- **Never invent a historian, a book, a date of publication or a quotation.** If you are unsure, write the argument without a name ("some historians stress…") and say so in the ledger.
- Teach historiography as evidence to evaluate ("Taylor's case rests on…; it is weakened by…"), not as a list of names: the markbands reward evaluation of perspectives, and name-dropping earns nothing.

### Sources (Paper 1 lessons and P1 skills)
- **Never use an IB booklet source** (the pack holds them; the originality lint checks against them).
- Use **real** primary and secondary sources: a speech, treaty, report, newspaper, cartoon, photograph, memoir, government record, or a historian's book. Describe each accurately: author, role, date, place, audience, type. Put each in the ledger with a URL for the text or a reliable description.
- Quote at most two short passages per lesson (≤ 40 words each), only from texts you can source in the ledger; otherwise give a **summary** of the content, labelled as a summary.
- Visual sources (cartoons, posters, photographs) are described in words (what it shows, who drew it, where it was published, when); we don't reproduce images.
- For Q1/Q3/Q4 practice that needs source *content*, you may write **invented teaching sources** only if each is labelled "an invented source for practice", with an origin that is plausible but marked as invented. Never attach an invented text to a real person's name.

## Claims ledger

`R/claims-ledger/<dashed>.json`: a JSON array, one entry per checkable claim in the lesson:

```json
[
  {"claim": "Mukden Incident, 18 September 1931: Kwantung Army officers blew up a section of the South Manchuria Railway", "kind": "date", "source": "https://www.britannica.com/event/Mukden-Incident"},
  {"claim": "Lytton Report published 2 October 1932; adopted by the League Assembly 24 February 1933 (42 to 1, Japan against, Siam abstaining)", "kind": "date", "source": "https://..."},
  {"claim": "Akira Iriye, Power and Culture: The Japanese-American War, 1941–1945 (1981): stresses the shared assumptions of both governments", "kind": "historian", "source": "https://..."},
  {"claim": "May 2026 P1 Q12 mark scheme expects the League's limited effectiveness weighed against delaying wider war", "kind": "exam", "source": "pack:ibhist-2026-may-p1-tz0-q12"}
]
```
- `kind`: `date`, `number`, `person` (role and dates), `event`, `historian`, `quote`, `source-origin`, `exam`.
- `source`: an `https://` URL to a reliable reference (a university or national archive, the Avalon Project, the Office of the Historian (history.state.gov), the UN, the US National Archives, the Imperial War Museum, the Holocaust Memorial Museum (ushmm.org), South African History Online (sahistory.org.za), the King Institute (kinginstitute.stanford.edu), a publisher's page for a book), `pack:<question id as pack_digest prints it>`, or `guide:<page>`. One URL may support several claims; reuse it. Britannica blocks WebFetch, and H-Net `showpdf` links return 403 (use the `showrev` page). **Wikipedia** is fine for undisputed dates and events. A historian's position, a quotation, a contested number, and any fact that decides a check's key need a source that states it: the publisher, a scholarly review, an official record or the primary text (H4).
- **One dated claim per event in a sequence** ("froze assets 26 July; occupied southern Indochina from 28 July"), so an inverted "then" shows up against the ledger (H8). A multi-step process (talks, then a deal) is never one dated event (H12).
- **Every year written in the lesson must appear in some claim** (the lint checks it), and every named historian must be a `historian` claim.
- Work from what you know well, then confirm with WebFetch/WebSearch any date, number or attribution you are less than certain of. Fetch the source for every historian claim and every quotation. Don't fetch what you're sure of just to collect a URL: a stable reference URL for the event is enough. About 8–12 fetches is typical; past 15, you are researching detail the lesson doesn't need. A historian or quotation URL must be readable. When WebFetch is refused (Oxford Reference, De Gruyter, Foreign Affairs, PDFs), `$AA_NOTES_PYTHON -I $R/scripts/pdf_text.py <url> <search words>` reads PDFs and web pages and prints the matching paragraphs; web.archive.org is blocked here. Never cite a shadow-library copy (dokumen.pub and similar; the lint rejects them). When the source is a review, keep what the reviewer reports as the author's view apart from the reviewer's own view. A historian's number ("Conquest estimated…") is a historian claim: source it to their own book or a review, never a Wikipedia summary. Goodreads, Amazon and bookshop listings are unreadable here and are not sources for a historian's view; use the publisher's page or a scholarly review. A range ("between 300,000 and 500,000") needs a source for each bound. Keep a historian's view to the country, period or case they wrote about: a review of a book on Peru is not evidence for their view of Latin America. H-Net reviews (`showrev.php?id=…`) read through `pdf_text.py` even when WebFetch gets 403; for South Asia, Dawn and EPW review pages, and for Africa, the Journal of Southern African Studies and H-Africa reviews, usually state a historian's thesis. Never state a person's age unless you compute it from a sourced birth date. Votes, resignations and diplomatic breaks (who acted, at what rank, how the vote was taken) need an official record or a scholarly account: Wikipedia got the 1948 Czechoslovak resignations and Canada's 1939 war vote wrong (H10).

## Figures
- Timelines only, from `hist_figures.py`: write the spec, then `python3 -I R/scripts/hist_figures.py render R/figure-specs/<id>.json`. Never hand-edit an SVG.
- Preview: `zsh R/scripts/preview_svg.sh /tmp/hist-<dashed> <svg files>` and Read each PNG: every label legible, dates right. The helper places labels so they never overlap, and fails on a crowded cluster: then drop or merge events (at most three within any 10 days), don't fight the layout. A month-only date can't share a month with a dated event. Period bars show their dates only when they fit; keep bar labels short.
- The figure block's `alt` is exactly the spec's `alt` and lists every event with its date in order. `python3 -I R/scripts/check_figures.py . <item>` checks it.
- No maps, no portraits, no reproduced cartoons.

## Answers: every example and check carries `verify`
- **Checks** are multiple choice (`choice`, truth = the key's text). ~40–80 words each, testing historical skill, not the sentence just read:
  - **chronology:** put four events in order (each option an order, written "A, C, B, D" with the events listed in the prompt), or which came first, using events not all on the figure just above. No year arithmetic ("how many years between") and no `numeric` checks: they test subtraction, not history;
  - **causation and significance:** which factor best explains X; which consequence followed from Y; which was a precondition rather than a trigger;
  - **evidence:** which piece of evidence best supports (or undermines) a claim; which detail of a source's origin limits its value for a stated purpose;
  - **matching:** which policy belongs to which leader or year (options are full pairings);
  - **accuracy:** which of four statements is accurate (distractors are the confusions students make: wrong year, wrong actor, swapped cause and effect);
  - **exam judgement:** which thesis answers the question; which paragraph reaches the higher band and why; what a command term demands.
- An `explain` names each option by what it says, never by position ("the second option"): options are easy to misnumber (H3; the lint flags it).
- In an evidence check ("which supports the intentionalist view?"), every distractor clearly belongs to another reading; a distractor that also supports the claim makes two keys (H5).
- A distractor's own facts are true; only the confusion it tests is wrong. Don't make the distractors absolute ("the only cause", "entirely") while the key is qualified: the moderate key then stands out (the lint flags it). Likewise, when the key is the only balanced option ("both…", "…, but…"), give at least one distractor the same shape.
- Each distractor is a real confusion (errata 47); the key never stands out by length, hedging or form (errata 54); hints name the method, never the deciding fact (errata 46); a check never repeats a sentence from its own section (the lint flags it): principle in the text, case in the check. No two checks in the lesson ask the same thing.
- **Worked examples** use `explanation`: `requires` = the marking points as short phrases (an entry may be a list of alternatives), `forbids` = the misconceptions it must not contain, each one false as a statement (a forbid that is true blocks a correct answer). Give each phrase its direction (errata 59).
- `choice` options are words, no `$` maths; every option needs a 3+ letter word.

## Originality, glossary, length
- **Originality:** your own words throughout. The lint fails any 8-word run shared with the pack (questions, sources, mark schemes, guide); the standard stems "Using the sources and your own knowledge…" and "With reference to its origin, purpose and content, analyse the value and limitations of…" are allowed. Headings name the idea in your words, never the guide bullet verbatim. Never reuse a past question's demand for a worked plan (the History lint flags close matches; avoid near-matches too) or a past source's set-up for a source example.
- **Glossary links:** the first prose use of each planned term you own or use is a `[[id|label]]` link; `validate-lesson.mjs --fix` adds them. Then remove duplicates (one link per term per section, at most two in a goal line). Link to terms other items own; never define them. When you edit text after `--fix`, match it with the links stripped ("[[structuralist|Structuralists]]" no longer contains "Structuralists were").
- **Prerequisites:** from the pack (earlier lessons whose terms you use) plus the lesson your content builds on.
- **`papers`:** P1 for PS and P1.x lessons; P2 for T and P2.x lessons; P3 for region and P3.x lessons. A T lesson whose content is also a P3 section's adds "P3".
- **`synonyms`:** 4–6 phrases students search ("causes of Japanese expansion 1930s", "Manchurian crisis IB history").
- No markdown bold or italics in text blocks; book titles in plain text with the year in brackets.

## Writer: done when

All four print PASS (or flags you can justify in writer notes), run together in one Bash call:
```
export AA_RESEARCH_DIR=/Users/sakshamgoel/Documents/ProjectsInternships/research AA_NOTES_PYTHON=/Users/sakshamgoel/Documents/ProjectsInternships/research/aa-course-notes/.venv/bin/python
R=$AA_RESEARCH_DIR/course-notes-history
node scripts/notes/validate-lesson.mjs --course ib-history --fix <item>; $AA_NOTES_PYTHON -I $R/scripts/check_figures.py . <item>; python3 $R/scripts/lint_practice.py . <item>; python3 $R/scripts/lint_history.py . <item>
```
Then reply with only:
```
SECTION: <item> <title>
STATUS: done | blocked
COVERAGE: <guide bullet id> -> <section ids>, one line per bullet
JUDGEMENT CALLS: <scope choices, anything uncertain, or none>
```

## Verifier

Read the lesson blind, against the pack, the guide and this brief. You haven't seen how it was written.

1. **Every fact against its source.** Read the claims ledger. For every date, number, name-role pairing and event: check it against the ledger's source (WebFetch) or a second reliable source when you are not certain. Check **every** historian claim and **every** quotation at the source. A wrong date, a misattributed view, an invented quotation, a wrong role or a single contested figure stated as settled is critical. Add `"verified": true` (or a corrected claim) to each entry you checked. Read every "then", "after", "in response" and every prose month against the ledger's dates (H8: writers often get the ledger right and the prose loose). Every historian clause against that historian's own work (H9).
2. **General statements.** Every definition, takeaway, cheat-sheet fact, mistake line and exam tip: look for a counterexample, a missing condition or a date range it doesn't cover (errata 1, 68). Monocausal claims ("X caused Y") where historians weigh several causes are critical.
3. **Classic errors to check explicitly** (content lessons; for skills lessons see the end of this brief): Julian/Gregorian dates in Russia 1917; Manchukuo (1932) vs the Mukden Incident (1931); the Lytton Report's findings (it did not recommend sanctions; it rejected Manchukuo's legitimacy and proposed autonomy under Chinese sovereignty); the Anschluss (March 1938) vs the Sudetenland (Munich, September 1938) vs the rest of Czechoslovakia (March 1939); the Nazi–Soviet Pact (23 August 1939) and its secret protocol; Abyssinia sanctions excluded oil; Brown v. Board (1954) vs Brown II (1955); the Civil Rights Act (1964) vs the Voting Rights Act (1965); Sharpeville (21 March 1960) and the ANC/PAC bans; Rivonia (1963–64) sentences of life, not death; Hitler appointed chancellor (30 January 1933), Enabling Act (23 March 1933), Night of the Long Knives (30 June–2 July 1934), Führer on Hindenburg's death (August 1934); Stalin's power struggle (Left and Right oppositions, 1924–29); the Great Leap Forward (1958–62) famine ranges; Cuban Revolution (1953 Moncada to January 1959); the Truman Doctrine and Marshall Plan (1947); NATO (1949), Warsaw Pact (1955); Berlin Blockade (June 1948–May 1949), Wall (August 1961); Hungary (October–November 1956); Prague Spring (1968); Cuban Missile Crisis (October 1962); SALT I (1972); the Soviet invasion of Afghanistan (December 1979); Berlin Wall's fall (9 November 1989); USSR dissolved (December 1991); Papen and Hitler met on 4 January 1933 and only agreed to keep talking (the cabinet deal came 22–29 January); the Czechoslovak ministers resigned on 20 February 1948; the US froze Japanese assets on 26 July 1941, before the main landings in southern Indochina (from 28 July); MacArthur's letter (dated 20 March 1951) was read in the House on 5 April; the US export ban on Cuba was announced on 19 October 1960; Canada's 9 September 1939 approval of war had no recorded division. The Julian calendar ran 12 days behind until 28 February 1900 (Julian) and 13 days after, so a lesson spanning 1900 never states one gap. A law has separate dates for passing, assent and coming into force (name which you give), and its legal reach is not its enforcement (the 1952 pass law covered women in law; their books came from 1956 and were compulsory from 1963). Terror figures give their measure (arrested, sentenced, shot) and the archival tally, not one author's number via Wikipedia. An exam tip or plan that names an actor, perspective or historian the lesson body never teaches leaves the student unable to use it: teach it or cut it. Introduce a paraphrase as "what X called…", never "in X's words"; quote exact words or none. Phase 2a classic errors: Mountbatten named viceroy 20 February 1947, in office 24 March; Nehru was vice-president of the viceroy's council in the 1946 interim government; Liu Shaoqi's succession as head of state was decided in December 1958 (Wuchang plenum), before Lushan, and taken up in April 1959; UNAMIR's rules of engagement allowed force to prevent crimes against humanity, not only in self-defence; date the 1994 genocide's events from HRW's Leave None to Tell the Story or the UN Independent Inquiry, not Wikipedia; ANC/PAC banned 8 April 1960, MK launched 16 December 1961, the Soweto uprising 16 June 1976. Also check H19–H22 (signatories, refusals, primacy, institutions on the date, reaction verbs; percentage endpoints, series dates, stepped limits, enlisted vs engaged, one source per death toll; spans in lists, phased laws, run-off dates, whole-period sweeps; mark-scheme predicates and dates, counts from the bank, procedure articles, reviewers' attribution verbs) and H14–H18: a share without its denominator or a strength number without its day and army; a role that does not hold on the lesson's date; a list whose items borrow one anchor date or one qualifier ("briefly"); a thesis key whose span does not fit every actor it names; a day-precise date whose source does not print the day. Also check "each time", "every", "none", "only" and "the two" sweep claims in overviews, takeaways, plans and tips against every case the lesson itself names (H13): a mark scheme's example for one country is not a rule for the region, and a historian's argument about one country doesn't carry to another.
4. **Historiography and perspectives:** every named historian real, the position correctly attributed, the book and year right; debates presented fairly; no invented school or label.
5. **Sensitive history:** factual, respectful, sourced numbers, regime terms in quotation marks, no euphemism and no sensational detail.
6. **Coverage and levels:** every guide bullet taught (P3: every named person and event); the lesson stands on its own in its unit; SL lessons never need P3 content.
7. **Exam fit:** command terms right; worked plans answer the question set and model analysis, not narrative; the plan's demand is a new one from the unit's commonest family (H7), its thesis dates match its evidence (H2), and the check after it doesn't test its thesis; mark-scheme claims carry their session; the markbands are described by what they reward, not copied.
8. **Originality:** no worked plan on a past question's demand (read the pack's unit list); no IB source used; no 8-word copy.
9. **Teaching:** a stuck 16-year-old could follow it; checks test historical skill; timeline right.

Run the four gates, preview every figure and Read the PNGs, and probe one `choice` check with a wrong option: `$AA_NOTES_PYTHON scripts/notes/check-math.py --course ib-history --verify <item> <id> '<wrong option text>'` must FAIL.

**Fix minors yourself** (edit only this item's lesson, glossary, figures, specs and ledger; rerun the gates). **Report criticals** with the correct history and its source; a fixer applies them.
- **critical:** a wrong fact, date, number, name or attribution; an invented historian, quotation or source; a general statement false as written; a monocausal or one-sided claim taught as fact; a bullet (or a named person/event in P3) not taught; a worked plan on a past question's demand or a copied IB source; disrespectful or sensational handling of atrocity; a key that gives itself away.
- **minor:** everything else worth fixing.

Then make **the single change that most improves this lesson** for a student sitting the paper (a missing check type such as chronology or evidence; a weak counter-claim in the plan; a perspective missing) and apply it yourself. Report it as `upgrade: applied: <what>` or `none: <why>`.

## Exam-skills lessons (P1.x, P2.x, P3.x)

The content shape doesn't apply. A skills lesson teaches how one question type or paper is answered and marked:
- what it is (time, marks, choice) and how marks are given, from the guide's assessment pages and the pack's full mark schemes, in your own words (never copy the markbands; describe what each band rewards);
- a reusable method: P1 Q1 (find the explicit points; one mark per point; for a visual, the message plus the details that show it), Q2 (origin, purpose and content each turned into a value or a limitation for the stated question, never generic: "a primary source is biased"), Q3 (linked comparison point by point, not two separate descriptions; both similarities and differences), Q4 (a thesis; sources used as evidence and grouped by argument; own knowledge that adds to the sources; a judgement); P2/P3 (choosing questions, planning in five minutes, thesis, analytical paragraphs, counter-claims, perspectives, conclusion, timing);
- worked examples on real sources (P1, see Sources) or on questions you wrote (P2/P3): a weak and a strong answer side by side, each tagged with the band or marks it earns and why;
- checks that test exam judgement: which point earns a mark, which value claim is specific to the stated purpose, which comparison is linked, which thesis answers the question, which paragraph reaches the higher band; no recall checks ("how long is Paper 1?");
- Paper 1 has five minutes' reading time before the hour (as every IB paper does); model answers in a skills lesson are standalone student text, so they follow the calendar rule on their own;
- the current paper's shape from the latest session in the pack (count distinct questions, not time-zone copies);
- the commonest ways marks are lost, from the pack's mark schemes, with the session.
- P1.x lessons use examples from both phase-1 prescribed subjects (PS3 and PS4) so every student recognises the content; P2.x lessons use T10–T12 questions you wrote; P3.x use Europe and Americas sections.
3–4 sections, aim 24–28 minutes (32 maximum), links to content lessons with `{{lesson:x.y}}`. No timeline and no "How historians see it" passage (except P3.2, which owns historiography): space goes to worked answers on real sources of different types (written, visual, secondary). The pack's unit list for P1.x holds every past question of that type with its sources: use none of those sources or studies, and record yours in writer notes.

**Verifying a skills lesson**, instead of the classic-errors list: marks, timing and question numbers right for the current papers; every mark-scheme rule carries its session; each real source's origin (author, role, date, publication) checked at a source; the weak and strong answers earn what the lesson says they earn; explains name options by content; no IB source or study reused. P2.1 owns the command terms (`command-terms.json` gives their meanings) and the shared essay markbands; P3.2 owns historiography at HL.
