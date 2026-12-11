# IGCSE Computer Science 0478 notes: writer and verifier brief

This brief covers one lesson per item of Cambridge IGCSE Computer Science 0478 (syllabus for 2026, 2027 and 2028; the 2023–2025 syllabus has the same content). There are 62 content lessons in topics 1–10 and 2 exam-skills lessons (11.1 Paper 1, 11.2 Paper 2).

**Audience:** students aged 14–16, including students who are stuck and learning the topic from this lesson alone. An IGCSE Computer Science teacher will review the lessons.

**Paths:** `R` means `/Users/sakshamgoel/Documents/ProjectsInternships/research/course-notes-0478`. Run every command from the worktree root.

**Read first:**
- `docs/course-notes/aa-style-guide.md` §1–4, §6, §7, §9, §10, §13, §16 and §19 only: voice, lesson shape, blocks, worked examples, checks, glossary, links, mistakes, figures and the "don't" list. Skip §5, §8 (no interactives), §11–12, §14–15, §17–18. These parts of it are void here: IB command terms (use `command-terms.json`), calculator blocks, "two examples per section" (see the budget below), and `hlNote`, SL/HL and `level` inside the lesson.
- `docs/course-notes/review-errata.md`: the errors owner reviews caught in earlier courses. Build to them from the start; the verifier checks every rule that applies. The ones that bite here most: 1 and 32 (a standalone line keeps its conditions), 28 (a check's key follows from what the question states), 33 and 43 (figures and alt text), 35 (lesson links), 45–67 (practice quality), 61 and 64 (originality of set-ups and option grids), 67 (zero tolerance), 68 (a rule must survive every case the lesson teaches).

**Examples of the standard (this course's verified pilot; copy their shape and depth, never their content or contexts):**
- `src/content/notes/igcse-computer-science-0478/lessons/1-1-5.json`: data representation, conversions with `base`/`exact`, cells figures.
- `3-1-1.json`: Paper 1 theory, `explanation` examples, a CPU figure in the exam layout, register traces.
- `7-9.json`: trace tables (KaTeX layout), flowchart figure, a `numbered` find-the-error block, reverse questions.
- `8-1-3.json`: pseudocode with Python tabs, `input`, a rewrite-the-loop construct.
- `10-2.json`: logic circuits, `boolean` expressions and columns, truth tables.

## Inputs

| What | Where |
|---|---|
| Your item, e.g. `7.9` (dashed `7-9`) | the task message |
| Pack overview | `python3 R/scripts/pack_digest.py <item>`: your statements, glossary duties, prerequisites, real mistakes and the relevant past questions with our worked mark-scheme steps. `--all` shows every relevant question, `--contexts` every pack question in one line (for originality), `--steps` every worked step |
| Full pack | `R/packs/<dashed>.json`. Never copy question text, code, tables, scenarios or syllabus wording from it |
| Syllabus | `R/sources/syllabus-2026-2028.txt` (statements with "notes and guidance"; section 4 "Pseudocode" is how pseudocode appears in exams) and `R/extract/statements.txt` |
| Items and their statements | `src/content/notes/igcse-computer-science-0478/items.json` |
| Command words | `src/content/notes/igcse-computer-science-0478/command-terms.json` |
| Format and rules | `src/lib/course-notes/types.ts`, `validate.ts` and `inline.ts`; `scripts/notes/verify_kinds.py` (`KINDS` and each checker's docstring); `scripts/notes/cs_run.py`; `scripts/notes/pseudocode.py` (its docstring is the exact pseudocode the gate runs) |
| Figure helper | `R/scripts/cs_diagrams.py` (usage at the top; shared with IB Computer Science) |

## Outputs (only these files; several writers share the worktree)

1. `src/content/notes/igcse-computer-science-0478/lessons/<dashed>.json`, with `"edition": "igcse-computer-science-0478-2026"`, `"level": "0478"`, and `"item"`, `"topic"` as in `items.json`.
2. `src/content/notes/igcse-computer-science-0478/glossary/<dashed>.json`. It holds `TODO:` stubs for the terms the glossary plan says you own. Write a real definition for every one. Don't add terms the plan doesn't list, and don't touch other items' glossary files.
3. `src/content/notes/igcse-computer-science-0478/figures/<dashed>-<what>.svg`, made with the figure helper, and their specs in `R/figure-specs/<figure id>.json`.
4. `R/writer-notes/<dashed>.md`, only for a deliberate deviation, one line each, with the reason.

Never run git, vitest, `build-content-index.mjs` or `write-receipts.mjs`. No sidecars: every answer fits a verify kind.

**The gate** (this worktree sits under `.claude/worktrees`, so the research path is passed in):

```
AA_RESEARCH_DIR=/Users/sakshamgoel/Documents/ProjectsInternships/research \
AA_NOTES_PYTHON=/Users/sakshamgoel/Documents/ProjectsInternships/research/aa-course-notes/.venv/bin/python \
node scripts/notes/validate-lesson.mjs --course igcse-computer-science-0478 --fix <item>
```

## One tier, two papers

0478 has one tier: every student studies every statement and sits both papers. The lesson's `level` is `"0478"`. Never put a `level` field on a goal, section, block or check, and never use `hlNote`. Every bullet id (`<item>-1`, `<item>-2`, …) is covered by a goal. A bullet's "Notes" set the scope (what is included, what is not required): teach what they include and respect their limits ("up to three inputs", "up to three parameters", "no more than three levels of nesting", "limited to SELECT, FROM …").

| Paper | Topics | What |
|---|---|---|
| Paper 1 Computer Systems | 1–6 | short-answer and structured questions, 1 h 45 min, 75 marks |
| Paper 2 Algorithms, Programming and Logic | 7–10 | short-answer and structured questions, 1 h 45 min, 75 marks; it ends with a 15-mark scenario question answered in pseudocode or in Python, Visual Basic or Java; every other code answer is pseudocode |

No calculators in either paper. `papers` is `["P1"]` for topics 1–6 and `["P2"]` for topics 7–10. Name the paper where it helps ("Paper 1 often asks you to describe…", "the Paper 2 scenario question").

Some statements are split across lessons (the pack names the neighbours): 7.2c (decomposition, 7.2; flowcharts 7.3; pseudocode 7.4), 7.4 (standard methods: totalling and counting 7.5, search and sort 7.6), 8.2.1 (1D arrays 8.2.1, 2D arrays 8.2.2), 10.3a (circuits from expressions 10.2, from problem statements 10.3). Teach your part and link the other half with `{{lesson:x.y}}`.

## Lesson shape (every content lesson)

1. **Each teaching section runs:** an everyday situation in one or two sentences ("A school canteen card stores the balance in one byte…"); the exact `definition` block; the explanation; a figure, a code block or a table where it helps; for an algorithm, a trace on a small input; a check.
2. **Paper 1 lessons (topics 1–6)** teach the "state / describe / explain / compare" answers Paper 1 asks, plus its calculations (conversions, file sizes, check digits, parity). Worked prose answers are `explanation` examples sized to their marks, one marking point per sentence.
3. **Paper 2 lessons (topics 7–10)** teach algorithms in Cambridge pseudocode that runs. Each algorithm is a `code` block traced on a small input; checks ask what it outputs, what a variable holds, the next trace-table row, which line has the error and how to correct it, or what test data to use. Each Paper 2 programming lesson has at least one "write the pseudocode" worked example (the construct layout under Answers).
4. **Topics 9 and 10** are Paper 2 but have their own shape: SQL lessons teach queries on small tables with their output; logic lessons teach gates, truth tables, expressions and circuits, converting between all three forms. They have no pseudocode and no "write the pseudocode" example.
5. **Content owned elsewhere** is linked with `{{lesson:x.y}}`, not re-taught.

## Computer science writing (Cambridge IGCSE style)

- **Terms are the syllabus's:** "fetch–decode–execute (FDE) cycle", "program counter (PC)", "memory address register (MAR)", "memory data register (MDR)", "current instruction register (CIR)", "accumulator (ACC)", "arithmetic logic unit (ALU)", "control unit (CU)", "address bus", "data bus", "control bus", "kibibyte (KiB)", "logical shift", "two's complement", "packet switching", "automatic repeat query (ARQ)", "check digit", "symmetric / asymmetric encryption", "interrupt service routine (ISR)", "integrated development environment (IDE)", "primary key", "normal / abnormal / extreme / boundary data", "count-controlled / pre-condition / post-condition loop". UK spelling.
- **Precision the mark schemes reward:** the PC holds the *address of the next instruction*; RAM is volatile and ROM is not; a compiler translates the whole program and produces an executable file, an interpreter translates and executes one line at a time; validation checks data is *reasonable/sensible*, verification checks it was *copied or entered accurately*, and neither checks the data is correct; a primary key *uniquely identifies each record*; encryption doesn't stop data being intercepted, it makes intercepted data meaningless without the key.
- **Definitions:** a "Define" earns 1–2 marks. Every `definition` block and glossary entry gives the full meaning that earns them, as the pack's worked answers show.
- **Explanations:** cause → mechanism → effect, one link per sentence. Mark schemes award each link.
- **Compare** names both items in every point ("an SSD has no moving parts, whereas an HDD has a spinning platter and a moving read/write head"). **Evaluate** weighs both sides for the situation given and ends with a judgement.
- **Real-world claims:** describe how technologies work, not market facts. No live statistics (speeds, prices, sizes of current products) and no product claims that change. A named standard or event must be checked against a primary source and the URL put in writer notes.

## Pseudocode (how Cambridge writes it; the gate runs it)

- **Every algorithm is a `code` block with `pseudocode`**, laid out exactly as the syllabus's section 4:
  - keywords in upper case; identifiers in PascalCase (`TotalScore`, `NumberOfPlayers`), letters and digits only, no underscores; single letters only where conventional (`i`, `j` for indexes, `X`, `Y` for coordinates);
  - assignment `←` (write the arrow character; the gate also accepts `<-` but students should see the arrow); never `=` for assignment;
  - indent contained lines by four spaces; `THEN` and `ELSE` by two spaces under `IF`, their statements two more (four past `IF`); `CASE` labels by two spaces, and `OTHERWISE <statement>` with no colon, as the syllabus prints it; `NEXT Counter` names its variable;
  - `DECLARE Counter : INTEGER`, `DECLARE Marks : ARRAY[1:30] OF INTEGER`, `DECLARE Grid : ARRAY[1:3, 1:4] OF CHAR`, `CONSTANT MaxSize ← 50`; arrays index from 1 unless the question says otherwise;
  - `INPUT Answer`; `OUTPUT "You have ", Lives, " lives left"` (the values are joined with no separator, so put spaces inside the quotes); there is no `&` in 0478 pseudocode;
  - REAL literals have a digit on both sides of the point (`0.0`, `4.5`); strings in double quotes, characters in single quotes;
  - operators: `*` and `/` before `+` and `-`; operators of the same rank work left to right; DIV and MOD are written as functions, so they need no precedence rule;
  - library routines `DIV(17, 5)`, `MOD(17, 5)`, `ROUND(Value, 2)`, `RANDOM()`, `LENGTH(Name)`, `LCASE(Name)`, `UCASE(Name)`, `SUBSTRING(Name, 1, 3)` (start position 1 is the first character); `/` always gives a REAL;
  - `PROCEDURE`/`FUNCTION … RETURNS <type>` with up to three parameters, defined before the main program; `CALL ProcName(…)` for procedures; functions are used in expressions;
  - files: `OPENFILE "Scores.txt" FOR READ`, `READFILE "Scores.txt", Line`, `WRITEFILE …`, `CLOSEFILE …`.
- **Find-the-error code** sets `"numbered": true` on the block so the reader sees line numbers, as exam papers print them, and questions refer to "line 4". Code with an error can't be run: its check is a `choice` about the code ("line 6: `Count ← Count + 1` should be `Total ← Total + Number`"), and the corrected version is a separate block with its own `output` check.
- **A Python version** is added as a second tab (`"python"` beside `"pseudocode"`) in topic 8 lessons and wherever the lesson teaches a standard method students may code in the scenario question (7.5, 7.6, 7.11). Topics 7 (other lessons), 9 and 10 use pseudocode alone. The Python must be the same algorithm with the same meaning of each name, in idiomatic Python 3 (`snake_case`, 4-space indents, lists indexed from 0: say so where an index appears in the text). Rules that keep the two outputs identical:
  - prompts: Python `print("Enter a mark")` then `input()`, never `input("Enter a mark")` (the prompt would print without a new line);
  - output: one `print(...)` per `OUTPUT`, joined the same way (f-strings: `print(f"You have {lives} lives left")`);
  - `/` gives a float in both (8 / 2 prints 4.0); use `//` and `%` for DIV and MOD, and only with non-negative values (Python and Cambridge disagree on negatives);
  - never `round()` on a value ending in exactly 5 (Python rounds halves to even, Cambridge `ROUND` rounds them up);
  - never `RANDOM()` / `random` in code that has an `output` check.
- **Spaces only**; the validator rejects tab characters.
- **SQL lessons (9.2)** use `sql` code blocks alone, in the syllabus's subset (`SELECT`, `FROM`, `WHERE`, `ORDER BY … ASC/DESC`, `SUM`, `COUNT`, `AND`, `OR`) as SQLite runs it. A query whose output has several rows ends with `ORDER BY`.
- **Algorithms by hand:** searches, sorts, max/min, totals, counts and averages are explicit loops, never built-ins (`max`, `sort`, `sum` are not 0478 pseudocode). In a Python tab you may mention the built-in in one line, as the shortcut it is.
- **Inline code** goes in backticks in any prose: `` `Total ← Total + Mark` ``. Don't put a backtick or a `$` inside code.
- **Trace tables** are a KaTeX `array` in a text block or a check prompt, as Cambridge prints them: one column per variable in the order they first change, then an `OUTPUT` column. Start a new row at the start of every loop pass (the FOR variable's new value, or the first change in a WHILE/REPEAT pass, opens it), and also when a column already filled in the current row changes again; values before the loop share the first row. In nested loops the first inner pass shares the outer pass's row. Array elements get one column each (`Marks[1]`, `Marks[2]`). Leave a cell blank when the variable isn't given a value in that step (by an assignment or an INPUT); a variable assigned the same value again is written again, as mark schemes and the runner do. Include prompts that the algorithm outputs in the OUTPUT column (the syllabus says "outputs and user prompts"). Strings in straight double quotes inside `\text{}`. Generate the rows with `python3 -I scripts/notes/pseudocode.py --lesson <lesson.json> <code id> --trace --input "…"` (it lays them out this way); `--katex` prints the finished KaTeX array to paste, so never retype a table by hand or trace by eye alone. Pass `--input` values separated by `\n`. A whole REAL is written 120, not 120.0, as Cambridge prints it: the runner does this in variable columns, but a REAL inside an OUTPUT line still prints 120.0, so write that cell by hand.
- **Flowcharts** are figures (below). Trace a flowchart through an equivalent pseudocode block run with `--trace`, and start a new row where the loop-back arrow re-enters; a flowchart that inputs inside its loop matches a REPEAT (or a WHILE with an input before the loop and at the end of the body), so check the rows by hand too.
- **Layout, literally** (spaces matter):

  ```
  IF Mark >= 50
    THEN
      OUTPUT "Pass"
    ELSE
      OUTPUT "Retake"
  ENDIF
  CASE OF Choice
    1 : OUTPUT "Start"
    2 : OUTPUT "Stop"
    OTHERWISE OUTPUT "Unknown"
  ENDCASE
  WHILE Count < 5 DO
      Count ← Count + 1
  ENDWHILE
  ```

  (THEN/ELSE and CASE labels two spaces in; statements under THEN/ELSE two more; loop and routine bodies four spaces in.)

## Data representation and logic

- **Bases:** in maths, `$1011\,0110_2$`, `$B6_{16}$`, `$182_{10}$`; binary digits grouped in fours with `\,`; hexadecimal letters upper case. Registers are 8 bits unless the question says otherwise; hexadecimal up to 16 bits (4 digits).
- **Units:** 0478 uses binary prefixes only: 1 KiB = 1024 bytes, 1 MiB = 1024 KiB, and so on up to EiB; 8 bits = 1 byte, 4 bits = 1 nibble. Write KiB, MiB, GiB (never KB, kB, MB in this course; the practice lint flags them). Image file size = resolution (width × height in pixels) × colour depth in bits; sound file size = sample rate × sample resolution × length in seconds; both give bits, then ÷ 8 for bytes, then ÷ 1024 per step. No calculator: choose numbers that divide cleanly.
- **Two's complement** is 8-bit in this course; say "8-bit two's complement" every time. Range −128 to +127. The most significant bit has place value −128.
- **Logical shifts** are on 8-bit positive integers: bits shifted out are lost and zeros come in. A left shift of n places multiplies by 2ⁿ and a right shift divides by 2ⁿ, *as long as no 1 is shifted out* (that line must carry the condition).
- **Overflow:** the result needs more than 8 bits (above 255 for unsigned 8-bit addition); the ninth bit is lost.
- **Logic gates:** NOT, AND, OR, NAND, NOR, XOR, each with the standard symbol (the helper draws them); NOT has one input, every other gate two. Circuits have up to three inputs.
- **Logic expressions** are written as the syllabus writes them: `X = (A AND B) OR (NOT C)`, fully bracketed, because 0478 defines no precedence between AND, OR and XOR (`(A AND B) OR C`, never `A AND B OR C`); the checker would apply its own precedence silently. XNOR is not in 0478: never use it. NOT acts on the single input or bracket straight after it, as Cambridge writes it: `NOT B AND (A XOR C)` is fine, `NOT (A OR C)` inverts the whole bracket. No overbar or dot notation, and no simplification: a circuit or expression is drawn or written exactly as the statement or other form gives it (0478 doesn't require simplifying).
- **Truth tables** are KaTeX arrays: inputs first, rows counting up in binary (000, 001, …), working columns where they help, then the output column. One mark per row-pair is how mark schemes usually split 8 rows; don't claim a mark split the pack doesn't show.

## Figures

- **CPU diagrams** follow the exam layout: the CIR inside the CU and the ACC inside the ALU (nested `groups` frames, with an inner node such as "Decodes; sends control signals" as the end of the CU's arrows, because an edge can't start at a frame).
- **Use a figure where a picture teaches:** the CPU and buses, the FDE cycle, packets and routes, data transmission modes, storage devices' principles, an automated system (sensor → microprocessor → actuator), a structure diagram, a flowchart, a logic circuit, an array being searched or sorted.
- Make every figure with `cs_diagrams.py`; never hand-write or hand-edit an SVG. Write the spec to `R/figure-specs/<figure id>.json` and render it: `python3 -I R/scripts/cs_diagrams.py <spec> src/content/notes/igcse-computer-science-0478/figures/<figure id>.svg`. Fix every `WARNING:` it prints.
- Look at it: `zsh R/scripts/preview_svg.sh /tmp/0478-<dashed item> <svg files>` writes PNGs you Read. Check that nothing overlaps, every box and arrow is labelled, and the picture matches the text.
- **"Draw the circuit" examples:** the ANSWER ends with `X = <expression>` of exactly the circuit drawn, verified with `boolean` against the question's expression; the gates and their inputs are listed in the steps; the answer figure (straight after the example) has the same expression in its spec. The checker reads only the expression, so the verifier compares the figure with the steps by eye.
- **"Identify the gate" figures:** the alt text describes each gate by its shape ("a D-shaped gate with a small circle at its output"), not its name, because the alt shows as a tooltip.
- **Logic circuits** give `"expression"` in the spec, in AND/OR/NOT/NAND/NOR/XOR words; the renderer fails unless the circuit computes it. Use two-input gates only. Only the order of the spec's `inputs` changes the layout: try input orders until the preview is clean (no wire crossing a gate). Some three-input circuits can't avoid a wire crossing another wire: that is allowed if the alt and caption say "wires that cross without a dot are not connected". The helper prints no warning for crossings, so check the PNG.
- **Logic originality:** a circuit or expression that shares two or more gates (same gate, same inputs) with one pack circuit is a reused set-up even with a different last gate; lint_practice compares every `boolean` truth and logic figure with the pack's questions and worked answers.
- **Flowcharts** use the standard symbols: terminator (START/STOP), process, input/output, decision (exits labelled Yes/No), subroutine. Write the text in the boxes in pseudocode style (`Total ← Total + Mark`, `INPUT Mark`, `Mark > 0?`).
- **Structure diagrams** use the `blocks` form with `"arrow": "none"` (the `tree` form draws binary trees): the system at the top, sub-systems below. A structure diagram shows decomposition, not the order of execution; mark schemes often put Input / Process / Output parts on level 2.
- **Arrays** being searched or sorted use `cells`; grey out finished parts with `dim`.
- **The figure block's `alt` is exactly the spec's `alt`.** It becomes the SVG `<title>`; `python3 -I R/scripts/check_figures.py . <item>` checks it. Alt text describes exactly what is drawn: every box, arrow and label, and each arrow's direction (errata 33, 43).
- A figure that only repeats another lesson's diagram links to that lesson instead.

## Answers: every example and check carries `verify`

Each example and check carries `"verify": { "kind": …, "truth": …, …options }`. The gate checks the published answer, and every multiple-choice distractor must fail.

- **What code outputs: `output`.** `truth` is the id of a code block in this lesson; the gate runs it.
  - Pseudocode blocks take optional `"input": "12\n7\n-1"` (the values INPUT reads, one per line), `"setup"` (pseudocode run first, e.g. filling an array the question gives) and `"pseudocode"` (lines run after the block, such as the call the question makes: `"OUTPUT Largest(Scores)"`). When the block also has Python, give `"pythonSetup"` with `"setup"` and `"python"` with `"pseudocode"` (both or neither). The gate runs both and fails if they print differently.
  - `"uses": ["code-swap"]` runs earlier blocks of the same kind first. Show a procedure once and let later blocks use it.
  - SQL: `setup` holds the `CREATE TABLE` and `INSERT` lines that build the question's table.
  - An example's ANSWER is the bare output, with no other numbers ("It outputs 3 7 11."; put line numbers and reasons in the steps). A multiple-choice option must be exactly the output. A numeric check's value must equal the printed number.
  - Code that stops with an error fails the gate, so a "find the error" check is a `choice` about the block, never an `output` check on the faulty code.
  - **Every working code block has an `output` check** (an example, a check, or a `uses` entry), so the gate runs it and its Python tab; only a `numbered` block that is faulty on purpose may go without. lint_practice flags the rest. An answer block's check uses `input` that exercises it.
- **Number bases: `base`.** `"base": 2 | 10 | 16` is the base of the *answer*, with `"bits": 8` (or 16) where the answer has a fixed width. `truth` is the value computed from the question: `"128 + 32 + 16 + 4 + 2"`, `"11*16 + 6"`, `"Integer(157)"` for a given denary number. An 8-bit two's complement pattern for −45 has truth `"2**8 - 45"` (the bit pattern's unsigned value). A negative denary answer: in an example or a multiple-choice check use `exact` with truth `"-128 + 64 + 16 + 2 + 1"`; in a numeric check use `numeric` with `"dp": 0` and `"signed": true`.
- **Logic: `boolean`.** `truth` is the question's expression or circuit in words: `"(A AND B) OR NOT C"`. The answer must be logically equivalent; write it as `X = …` (the checker reads after the last `=`). `"column": true` with `"vars": "A B C"` checks a truth-table output column written as `$0\ 1\ 1\ 0\ 0\ 1\ 1\ 1$`. For a problem statement ("the alarm sounds when…"), `truth` is your reading of the words; the gate can't check that reading, so state it in the steps, phrase by phrase.
- **Calculations** (file sizes, check digits, parity bits, sizes in KiB): `numeric` with `"dp"` stated in the prompt ("give your answer in KiB", "as a whole number") and `tolerance` 0 (errata 67), `unit` where it matters. Truth is the computation: `"640*480*8/8/1024"`. The validator rejects `exact` on numeric checks.
- **Answer endings.** The checkers read the value after the answer's last `=` or `:`, so an ANSWER ends with the value, column or expression and nothing after it.
- **Word answers in multiple choice:** `choice`, options as words or short phrases (each needs a word of 3+ letters and no maths). Distractors are real misconceptions: the pack's mistakes and the verifier list below.
- **Prose answers in worked examples** ("State", "Describe", "Explain", "Compare", "Evaluate", "Write the pseudocode"): `explanation`. `requires` lists the marking points as phrases the answer must contain (an entry can be a list of alternatives); `forbids` lists misconception phrases. Write the full answer, one marking point per sentence, sized to the marks. Example: "Explain why an interpreter is useful while a program is being developed. [2]" → `{"kind": "explanation", "truth": "stops at the first error; error is reported for that line", "requires": [["stops", "halts"], ["line"]], "forbids": ["executable file"]}`.
  - **Construct layout.** Steps are text and can't hold code, so the answer's code goes in a `code` block straight after the example, with a caption ("Answer to the example above"). The ANSWER says what the code does and the marks it earns. Give that block its own `output` check with `input` that exercises it (a normal value, a rejected value, the rogue value). The question must state every value the answer uses (errata 28). Mark schemes for 0478 writing tasks give marks for each feature (input with prompt, loop, validation, total, output with message); the steps list them.
- **Checks** are multiple choice or numeric only. Test exam skill, not the sentence just read: what an algorithm outputs; a variable's value after a loop; the next trace-table row; which line has the error and the correction; the test data of each type for a range check; a conversion; a truth-table row; a file size; which device, protocol, check or threat fits a scenario. Every check about code points to a code block with an `output` check, or is a `choice` about the code. At least one check per Paper 2 section makes the student run code in their head.
- **`truth` is computed, never typed back in.**

## Practice that is exam-ready (errata 45–67)

- **A check applies the idea** to a new case: a new scenario, a new number, a new program or a new table. Never ask a student to recognise a sentence they just read.
- **A check is never the worked example above it again** (rules 48, 60): change the deciding condition, not just the numbers, and the answer must not be printed anywhere above it in the section.
- **Hints name the method, never the deciding fact** (rules 45, 46): "Work through the loop one pass at a time", not "the loop runs 4 times"; "Work out what each register holds at that point", not the register role that picks the option.
- **The key's form gives nothing away:** it isn't the only option whose two halves match, or the only one with a different structure.
- **Four options, each a real slip** (rule 47; three when no fourth real slip exists): off by one pass, the condition the wrong way round, MOD and DIV swapped, the right value in the wrong unit (KiB vs bytes), the most significant bit read as +128, validation confused with verification, a true statement that doesn't answer the question. The explain traces the most tempting wrong option to its slip, and that slip's value is recomputed. A wrong option has a different value from the key (rule 53).
- **The key never stands out** (rules 47, 54): not much longer than the longest distractor; not the only option with a qualifier the lesson has just stressed ("only", "next", "unique"); not the only negated option; the distractors don't all share a phrase the key lacks.
- **Include the exam's reverse question** where the topic has one (rule 56): from a trace table back to the input; from an output back to the faulty line; from a truth table back to the expression; from a file size back to the colour depth; from a received byte back to whether an error occurred.
- **Avoid number collisions** (rule 55): data where a confused method lands on the key.
- **Multi-part worked examples:** the ANSWER covers every part, and the verify checks every part (rule 49).
- **An `explanation` example's steps are its marking points**, one per step in exam language, not advice about how to answer.
- **A range or limit check makes the student compute something** (a pattern's value, a conversion, a size), never just compare values with a range printed above it.
- **Output checks on programs with prompts:** an option or answer must repeat every printed line, prompts included. Where a check needs one value, use a prompt-free program, or ask for a variable's final value with `numeric` and a computed truth.
- **Exam favourites per topic** (include the ones your lesson's topic has): a positive (MSB 0) two's complement pattern read as well as a negative one; a value outside the range written as unsigned binary and read back; a file size worked back to colour depth or sample rate; a received byte checked for a parity error; an output worked back to its input; a trace with array-element columns; a nested-loop trace; one algorithm traced with two sets of input; a loop rewritten as another kind (FOR → WHILE/REPEAT) with the same output; the next trace-table row; a faulty line found and corrected; a truth table back to its expression; register contents back to the instruction and FDE stage; a description back to the component or device.
- `python3 R/scripts/lint_practice.py . <item>` flags most of these, plus KB/MB/GB units and pseudocode slips (`<-`, lower-case keywords, underscores in identifiers).

## Originality, glossary, length

- **Originality:** invent every example, program, table and scenario from scratch, with different names, data and contexts from every pack question (rule 61: a pack set-up reused without its numbers is still copied, and so is a pack question's option grid). Compare each one with `pack_digest.py <item> --contexts`. A lint fails any block that shares 3+ numbers (2 not round) with a pack question, and any 8-word run copied from the pack, syllabus statements included. Standard algorithms (linear search, bubble sort, totalling) are common knowledge: write your own version with your own names. Never translate a pack program line by line.
- **Glossary links:** the first prose use of every planned term you own or use must be a `[[id|label]]` link; `--fix` adds missing ones. It links the first exact match only, never inside code, sometimes in a worked answer, a hint or a goal, and misses other forms ("arrays" for "array"). Afterwards read the lesson: move links to the first teaching-text use (if `--fix` keeps re-adding a link in a goal, leave that one), add the ones it missed, and remove crowded ones (one link per term per section, at most two in a goal line). Link to terms other items own; never define them. A longer term that contains a shorter one ("two's complement" and "complement") is matched only as written in the plan: write it in full at its first use. A definition you own covers every case the course uses it for (rule 57).
- **Prerequisites:** start from the pack's `prerequisites`; cite them with `{{lesson:x.y}}` only where that lesson teaches the point (rule 35).
- **Sections, examples and reading time:**
  - group related statements into few sections: 1–2 statements → 2–3 sections; 3–5 → 3–4; 6+ → 4–6;
  - worked examples: about 3–5 per lesson, spent where the papers ask most (a conversion, a file size, a trace, a write-the-pseudocode, an explain); at least one `explanation` example per Paper 1 lesson; a short descriptive section may have none if its check covers it. Every section has at least one check;
  - run `--fix` (it sets `readingMinutes`; code counts). Aim for 15–28 minutes (the low end for an item with one or two short statements); never more than 32. Keep each check to about 60–90 words including its explain. If you're over, merge sections and cut repetition and wordy prose first; then drop the weaker of two similar examples, never the only example of a question type. Don't restate the top-level mistakes and tips inline.
- **Interactives:** none for this course.
- **Mistakes and exam tips:** ground them in the pack's real mistakes and the misconceptions below, rewritten. Exam tips use the command words (`command-terms.json`), say what earns the marks, and name Paper 1 or Paper 2. Don't quote mark splits the pack's mark schemes don't show.
- **Cheat-sheet flags:** flag each definition, fact, formula or rule for the cheat sheet once, where it is taught or in the takeaways, not both. The takeaways section holds 3–6 rows, the two most useful first. A flagged line must be true read alone: it carries its conditions (errata 1, 32, 40).

## Format traps

- **Dollar signs:** `$` delimits KaTeX everywhere. Never use `$` in code, inline code or prose; write "dollars".
- **No markdown bold or italics** in text blocks. Start a line with a label word and a full stop ("Rogue value. …") instead.
- **Code inside JSON:** newlines are `\n`, quotes `\"`, backslashes doubled. Edit lessons with the Edit tool or Python's `json.load`/`json.dump`; never build JSON text in a raw string.
- **The arrow** `←` is fine inside JSON strings as the character itself.
- **Glossary links in definition blocks:** `--fix` may link a used term inside a `definition` statement; leave it there and don't link the same term again in the text just below.
- **A term owned by another item** gets a glossary link and, if needed, a one-line reminder, never a `definition` block.

## Writer: done when

The gate prints PASS for every check, `check_figures.py` prints PASS, and `python3 R/scripts/lint_practice.py . <item>` prints 0 flags (or each remaining flag is a deliberate choice you list under JUDGEMENT CALLS). Then reply with only:

```
SECTION: <item> <title>
STATUS: done | blocked
COVERAGE: <bullet id> -> <section ids>, one line per bullet
JUDGEMENT CALLS: <scope choices, anything uncertain, or none>
```

## Verifier

Read the lesson blind, against the pack, the syllabus, `review-errata.md` and this brief. Work out every answer yourself; trace every program with `pseudocode.py --trace` and by hand; redraw every figure in your head.

1. **Accuracy:** every statement, step, answer, option, trace row, code line and figure is correct computer science at IGCSE level; each `verify.truth` matches the question; each program does what the text says, in pseudocode and in Python; each figure matches its alt text.
2. **General statements.** For every definition, rule, cheat-sheet line, takeaway, mistake, exam tip and glossary entry, look for a counterexample or an unstated condition (errata 1, 68). Check these classic errors explicitly:
   - **Data representation:** n bits give 2ⁿ values, 0 to 2ⁿ − 1 unsigned; 8-bit two's complement range −128 to +127, MSB worth −128; one hex digit is four bits; hex is used because it is shorter and easier for humans to read, *not* because computers use it (they store binary); a shift multiplies or divides by a power of 2 only if no 1 is lost; overflow is a result too large for the register; ASCII is 7-bit (extended ASCII 8-bit) and Unicode uses more bits per character to represent many more characters; higher sample rate or resolution gives a more accurate sound and a larger file; colour depth is bits per pixel; KiB = 1024 bytes; lossy removes data permanently, lossless lets the original be restored exactly; RLE suits runs of repeated data.
   - **Transmission:** a packet has a header (destination and source IP addresses, packet number), payload and trailer; packets may take different routes and arrive out of order, then are reordered; serial sends one bit at a time over one wire, parallel several bits at once over several wires and suffers skew over distance; simplex one direction, half-duplex both directions but not at the same time, full-duplex both at once; parity detects an odd number of flipped bits but not an even number, and a parity byte/block can locate the bit; a checksum is calculated by an algorithm and compared; an echo check sends the data back and can't tell which direction the error happened in; a check digit detects entry errors such as transposed digits; ARQ: the receiver sends a positive acknowledgement when data arrives without error; if the sender has none before its timeout ends, it resends (a negative acknowledgement, where used, also asks for a resend); symmetric uses one key for both, asymmetric encrypts with the receiver's public key and decrypts with their private key.
   - **Hardware:** the PC holds the address of the next instruction and is incremented in the fetch; the address is copied PC → MAR, then sent MAR → RAM on the address bus (some mark schemes word it "sent to the MAR using the address bus": teach the true route and flag that wording); the MAR holds the address of the location to be read from *or written to*, and the MDR the data or instruction just read *or about to be written* (mark schemes give a mark for the write half); the MDR holds the data or instruction fetched; the CIR holds the instruction being decoded and executed; the ALU does calculations and logical comparisons; the address bus is one-way, the data bus two-way; more cores, larger cache and higher clock speed *can* improve performance (not always: extra cores help only when there is work to share, a program that splits its work or several programs at once); an embedded system has a dedicated function inside a larger device; a sensor doesn't make decisions or switch anything on its own: it measures and sends data to a microprocessor which compares with stored values (scenario stems may say a sensor "detects"; answer lines and rules say what it measures and sends); flow is a rate (an amount per second), a pressure sensor measures pressure, not force; one event can often be detected by several kinds of sensor; an actuator acts on the microprocessor's signal; primary storage is RAM, ROM and cache (2025 mark schemes accept cache); RAM is volatile and holds data and programs in use, ROM is non-volatile and holds the start-up instructions (bootloader); virtual memory uses secondary storage when RAM is full, and is slower; an SSD has no moving parts and uses NAND flash; magnetic storage has moving parts; a MAC address is assigned by the manufacturer and identifies the device, an IP address identifies it on a network and may change (dynamic); a router forwards packets between networks using IP addresses.
   - **Software:** the OS manages memory, files, peripherals, multitasking, security, users and interrupts; an interrupt is a signal to the processor; the ISR handles it, then the processor resumes the task it paused; a compiler reports all errors after translating the whole program, an interpreter stops at the first error; an assembler translates assembly language into machine code; high-level languages are portable and easier to read, low-level ones give direct hardware control.
   - **Internet and security:** the internet is the infrastructure, the web is the collection of web pages accessed over it; DNS translates a URL's domain name into an IP address; HTTPS is HTTP with encryption (SSL/TLS); session cookies are deleted when the browser closes, persistent ones are stored until they expire; blockchain is a decentralised digital ledger of time-stamped transactions; phishing is a fake email, pharming malicious code that redirects to a fake website; a firewall monitors traffic against set rules, it doesn't remove malware; two-step verification uses a second factor, it doesn't encrypt; a brute-force attack tries every combination; DDoS floods a server from many devices.
   - **Automated systems and AI:** an automated system uses sensors, a microprocessor and actuators; a robot has a mechanical structure, electrical components and is programmable; AI can learn or adapt its own rules (machine learning) and reason; an expert system has a knowledge base, rule base, inference engine and interface.
   - **Algorithms:** analysis → design → coding → testing in the program development life cycle; a structure diagram shows decomposition, not the order of execution; a linear search checks each item in turn and needs no sorting; bubble sort compares adjacent pairs and swaps, and an optimised version stops after a pass with no swaps; validation checks (range, length, type, presence, format, check digit) vs verification (visual check, double entry); normal data is accepted, abnormal rejected, extreme is the largest/smallest accepted value, boundary data includes the values just inside and just outside the limit; a FOR loop runs a set number of times, WHILE checks before each pass and may run zero times, REPEAT checks after and runs at least once; a rogue value ends input and isn't processed; average = total ÷ count, after the loop.
   - **Programming:** DIV and MOD as defined; a function returns a value, a procedure doesn't; parameters pass values into a routine; local variables exist only inside their routine, global ones throughout the program; arrays in pseudocode start at index 1 unless declared otherwise; SUBSTRING starts at 1; constants can't be changed while the program runs; maintainable programs use meaningful identifiers, comments, procedures and functions.
   - **Databases:** a field is one column, a record one row; a primary key is unique and identifies each record; SQL clause order SELECT → FROM → WHERE → ORDER BY; `ORDER BY` without ASC/DESC is ascending; `COUNT` counts rows, `SUM` adds a numeric field; text values in quotes.
   - **Logic:** XOR is 1 when the inputs differ; NAND is NOT AND, NOR is NOT OR; a word problem's expression re-derived from the words by hand, phrase by phrase (the gate only checks the answer against the writer's reading); truth tables list all 2ⁿ rows in binary order.
   - **Key length and form (rules 47, 54):** compare each check's key with its distractors.
3. **Code really runs.** The gate runs `output` checks; a `choice` that claims what code does ("which input gives the right total") isn't run by the gate, so run every option yourself. Run every other pseudocode block yourself with `pseudocode.py` (with `--input` where it reads input) and confirm the text describes what it does. Check every trace table against `pseudocode.py --trace` and against the convention above. Check the pseudocode follows the syllabus layout (indentation, keywords, PascalCase, `←`).
4. **Coverage:** every bullet taught and covered by a goal; notes-and-guidance limits respected; nothing beyond the syllabus presented as required.
5. **Exam fit:** command words as `command-terms.json` defines them; definitions earn their marks; explanation examples read like full-mark answers with the right number of marking points; code questions look like Paper 2's; exam tips about marks match the pack's mark schemes (rule 38, 69).
6. **Practice.** Every check applies the idea and passes "Practice that is exam-ready". A recall-only check, a giveaway hint, a filler option or a check that repeats the example above it is a finding. Run `lint_practice.py` and judge each flag.
7. **Teaching:** a stuck 14-year-old could follow it; figures match the text; every owned glossary term is linked at least once in teaching prose outside its definition block.
8. **Originality:** no pack set-up, scenario, data, option grid or code reused, and no syllabus wording.

Then run the gate and `check_figures.py`, preview every figure with `preview_svg.sh` and Read the PNGs, and probe one example or multiple-choice id with a wrong answer: `/Users/sakshamgoel/Documents/ProjectsInternships/research/aa-course-notes/.venv/bin/python scripts/notes/check-math.py --course igcse-computer-science-0478 --verify <item> <id> '<wrong answer>'` must FAIL (set the same `AA_RESEARCH_DIR` first).

**You fix minors yourself.** Edit only this item's lesson, glossary, figure and figure-spec files, re-run the gate until it passes, and list each fix. **Don't fix criticals:** report them with the correct computer science; a fixer acts on them.

- **Critical:** wrong computer science, a wrong answer, a wrong trace row or a program that doesn't do what the text says; a general statement false as written; a bullet not taught; a `truth` not computed from the question; copied pack set-ups; a check that fails errata rules 46–49, 53, 54 or 60; pseudocode that breaks the syllabus conventions throughout; anything that would leave a student unable to follow the lesson.
- **Minor:** everything else worth fixing.

Reply with only:

```
SECTION: <item>
VERDICT: pass | minor-fixed | critical
CRITICAL: <numbered: json path — what is wrong, with the correct computer science — the fix>, or none
FIXED: <numbered minors you fixed>, or none
UPGRADE: applied: <what and where> | none: <why>
CHECKS: gate <PASS/FAIL>; check_figures <PASS/FAIL>; lint_practice <n flags>; wrong-answer probe <FAILED as expected / passed wrongly>
BRIEF GAPS: <anything this brief or the tools should change>, or none
```

## Exam-skills lessons (11.1–11.2)

The content-lesson shape doesn't apply. A skills lesson teaches how one paper is answered and marked, from the syllabus's assessment pages (`R/sources/syllabus-2026-2028.txt`, "Details of the assessment" and the command words) and the bank's mark schemes in the packs:
- what the paper is: time, marks, question style, no calculator; for Paper 2, the pseudocode the paper prints, and the scenario question (pseudocode or Python/VB/Java);
- what each command word asks for in this subject and how marks are given, from the worked mark-scheme answers;
- a time plan and a reusable answer plan per question type: state, describe, explain, compare, evaluate, calculate; for Paper 2 also complete a trace table, find and correct errors, write or amend an algorithm, complete a truth table or circuit, write SQL;
- Paper 2 only: how to plan and write the 15-mark scenario answer (read the requirements, list them as marking points, declare and initialise, loop with validation, process, output with messages, comment), and partial-credit habits;
- worked examples on invented questions from different topics, with the marks each part earns;
- checks that test exam judgement: which answer earns which marks, what is missing, which command word asks for what;
- the commonest ways marks are lost, from the packs' real mistakes.

Use 3–4 sections, ≤ 30 minutes. Link content lessons with `{{lesson:x.y}}` instead of re-teaching them.
