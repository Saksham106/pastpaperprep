# IB Computer Science notes: writer and verifier brief

This brief covers one lesson per item of the IB Computer Science course, SL and HL, on the new guide (first teaching August 2025, first exams May 2027). There are 98 content lessons (topics 1–8 are the guide's A1–A4 and B1–B4) and 2 exam-skills lessons (topic 9).

**Audience:** students aged 16–18, including students who are stuck and learning the topic from this lesson alone. An IB Computer Science teacher will review the lessons.

**Paths:** `R` below means `../../../../research/course-notes-computer-science`, relative to the worktree root (absolute path: `/Users/sakshamgoel/Documents/ProjectsInternships/research/course-notes-computer-science`).

**Read first:**
- `docs/course-notes/aa-style-guide.md` §1–10, §13, §16 and §19: voice, lesson shape, blocks, worked examples, checks, glossary, links, mistakes, figures and the "don't" list. Everything there applies, except where this brief says otherwise.
- `docs/course-notes/process-v3.md`.
- `docs/course-notes/review-errata.md`. These rules apply to computer science directly: 1, 9, 13, 17, 28, 32, 33, 34, 35, 36, 38, 40, 41, 42 and 44.
- `R/SCOPING.md`: the course plan and what the gate can check.

**Examples of the standard:** `src/content/notes/ib-economics/lessons/` and `src/content/notes/ib-biology/lessons/` (IB courses with `explanation` answers). Copy their shape, depth and tone, not their content.

## Inputs

| What | Where |
|---|---|
| Your item, e.g. `6.14` (dashed `6-14`) | the task message |
| Source pack | `R/packs/<dashed>.json`. *Never copy question text, code, case-study material or the guide's wording from it.* |
| What the pack holds | your guide understandings (our wording) and the guide's own text with its bullets; past bank questions whose parts cite your guide codes, with mark-scheme text; mark-scheme lines that refuse wrong answers; glossary terms you own and use; prerequisites; the assessment outline |
| Past questions | 2019–2026 exams on the *previous* guide, mapped onto the new one. Their algorithms are in old IB pseudocode. Use them for what is asked and how marks are given, never for wording or code. |
| The new exams' style | `R/sources/specimen.txt`: the 2027 specimen papers and mark schemes (HL P1, HL P2, SL P1, SL P2, then the case study). Search it for your topic. The Python and Java versions of Paper 2 are both in it. |
| Official guide | `R/sources/cs-guide-2027.pdf`, with its text in `R/sources/guide.txt`. HL-only understandings say "(HL only)"; the pack marks them already. |
| Items and levels | `src/content/notes/ib-computer-science/items.json` |
| Format and rules | `src/lib/course-notes/types.ts`, `validate.ts` and `inline.ts`; `scripts/notes/verify_kinds.py` (the `KINDS` table and each checker's docstring); `scripts/notes/cs_run.py` (how code is run) |
| Figure helper | `R/scripts/cs_diagrams.py` (usage at the top of the file) |

## Outputs (only these files; several writers share the worktree)

1. `src/content/notes/ib-computer-science/lessons/<dashed>.json`
2. `src/content/notes/ib-computer-science/glossary/<dashed>.json`.
   - It holds `TODO:` stubs for the terms the glossary plan says you own. Write a real definition for every one.
   - Don't add terms the plan doesn't list, and don't touch other items' glossary files.
3. `src/content/notes/ib-computer-science/figures/<dashed>-<what>.svg`, made with the figure helper (see Figures), and their specs in `R/figure-specs/`.
4. `R/writer-notes/<dashed>.md`, only for a deliberate deviation, one line each, with the reason.

Never run git, vitest, `build-content-index.mjs` or `write-receipts.mjs`. No sidecars: every answer fits a verify kind.

## SL and HL

- **The lesson's `level`** comes from `items.json`: "SL" or "AHL".
- **SL lesson:**
  - Teach SL understandings in normal content.
  - Teach any HL-only understanding in it (marked `level: "AHL"`, e.g. A1.1.3 in 1.2) in content marked `"level": "AHL"`: a whole section, or single blocks.
  - Give each AHL goal `"level": "AHL"`.
  - The SL path must make complete sense on its own.
- **AHL lesson:** no level marks needed inside.
- **`hlNote`:** use it only for a short pointer from an SL lesson to HL material taught in another lesson.
- **Cover exactly the 2027 guide.** Teach every understanding and every bullet under it, at its level.
  - The old guide's content that the new one dropped is not required. Examples: the old options (web science, modelling and simulation), the systems life cycle, IB pseudocode, and the old resource-management detail. Don't teach it, even when a pack question examines it.
  - A short "beyond the syllabus" aside is allowed only when it prevents a misconception.

## Lesson shape (every content lesson)

Students use these notes to learn a topic from scratch and to revise before Papers 1 and 2. Keep one predictable shape so they can scan:

1. **Each teaching section runs:**
   - an everyday situation in one or two sentences ("A library app has to find one book among 40,000…");
   - the exact `definition` block;
   - the explanation;
   - a figure, a code block or a table where it helps;
   - for an algorithm, a trace on a small input;
   - a check.
2. **Theory lessons (theme A)** teach the "describe / explain / compare / evaluate" answers Paper 1 asks for. Worked examples are `explanation` answers that match their marks: one marking point per sentence. Descriptive sections take one worked example each; keep a theory lesson to about 5–7 examples in all. Where the topic suits the case study (emerging technology, ethics, networks, ML), add one short 4–6 mark "apply to a scenario" example on an invented scenario.
3. **Programming lessons (theme B)** teach code that runs:
   - each algorithm is a code block, traced on a small input in a trace table;
   - then checks that ask what it prints, what a variable holds after a line, which line has the bug, or what the Big O is;
   - at least one worked example per lesson is a "construct" task (write the method), with a full answer in both languages and the marks it would earn (layout under Answers).
4. **The exam's no-code question.** Paper 2 always has one algorithmic-thinking question with no code ("describe the steps", "complete the flowchart"). In programming lessons where it fits, include one "describe the steps without code" example. Its steps must include the loop and when it stops ("repeat from step 2 until…"); mark schemes give a mark for each.
5. **Content owned elsewhere** is linked with `{{lesson:x.y}}`, not re-taught.

## Computer science writing

- **Terms:**
  - Use the guide's terms: "fetch–decode–execute cycle", "memory address register (MAR)", "primary key", "time complexity".
  - Use the precise wording mark schemes reward. The PC holds the *address of the next instruction*, not the instruction. A binary search needs *sorted* data. A primary key *uniquely identifies each record*.
- **Definitions:** a "Define" is usually worth 1–2 marks. Every `definition` block and glossary entry gives the full meaning that earns them, as the pack's mark schemes show. Keep the CS term exact and the rest plain.
- **Explanations:** cause → mechanism → effect, one link per sentence. Mark schemes award each link.
- **Comparisons.** Use the guide's meanings (`command-terms.json`). "Compare" asks for similarities ("both RAM and ROM are primary memory the CPU reads directly"). "Distinguish" asks for differences. "Compare and contrast" (the guide's own wording, e.g. A2.2.3) asks for both. Every point names both items ("RAM is volatile, whereas ROM keeps its contents without power"). Old past papers say "compare" loosely; write new questions with the term that fits the answer.
- **Evaluation:** "evaluate", "discuss" and "to what extent" answers weigh advantages against limitations for the stated scenario, and end with a justified judgement. Paper 1's case-study section rewards this.
- **Real-world claims:** describe how technologies work, not market facts. No live statistics (current speeds, prices, market shares) and no product claims that change. If a named event or law is used (a data-protection law, a well-known breach), check it against a primary source and put the URL in your writer notes.
- **Neutral tone** on ethics: present the stakeholders and both sides, then judge from the scenario.

## Code

- **Every program is a `code` block** with both `python` and `java`, the same algorithm with the same variable meanings. Students sit one version of Paper 2, so each version must be idiomatic and correct on its own.
  - Python 3: `snake_case` names, 4-space indents, lists, `print()`.
  - Java: `camelCase` names, `PascalCase` classes, 4-space indents, `System.out.println()`. Fixed-size data uses arrays (`int[]`); growable data uses `ArrayList`.
  - Spaces only; the validator rejects tab characters.
  - SQL lessons (topic 3) use `sql` code blocks alone, in standard SQL that SQLite also runs. Write `AVG`, not `AVERAGE`.
- **Java form.** A Java version can be:
  - plain statements, which the gate puts inside `main`;
  - static methods, which go in a `Main` class;
  - class declarations, which go beside a `Main` class;
  - or a whole program with `main`.

  Don't write a `main` unless the lesson is about program structure. See `scripts/notes/cs_run.py`.
- **Algorithms by hand.** The papers may forbid named built-ins, such as `sort`, `pop`, `len`, `max` and `min`. Teach searches, sorts, max/min, counting and reversing as explicit loops. Mention the built-in in one line afterwards, as a tool for the IA.
- **Indexes start at 0** in both languages. Say so whenever a trace or a question depends on it.
- **Language differences that change answers.** Name them where the lesson meets them:
  - integer division: Python `//` versus Java `/` on two `int`s;
  - `True`/`False` in Python versus `true`/`false` in Java;
  - strings: `==` compares Java strings by reference, so use `.equals()`;
  - array length: `len()` in Python versus `.length` in Java;
  - `ArrayList` uses `.size()`, `.get(i)` and `.add(x)`;
  - Python has no `++`.
- **Inline code** goes in backticks in any prose: `` `total = total + n` ``. Don't put a backtick or a `$` inside code.
- **Trace tables** are a KaTeX `array` in a text block or a check prompt. Use one column per variable plus an "Output" column, in execution order. Give one row each time a value changes, or, for a loop, one row per pass with the columns in the order the loop body changes them. Leave unchanged cells blank, as the mark schemes do. The traced line must be exactly what the Output column shows (trace `print(f(x))`, not `f(x)`). Write strings in quotes inside `\text{}`.
- **Truth tables** are KaTeX arrays too. Put inputs first, rows counting up in binary (000, 001, …), then the output column. Row labels and 3-bit inputs are written plainly, not grouped in fours. A truth-table construct is worth one mark per two correct rows (8 rows = [4]).

## Figures

- **Use a figure where a picture teaches:** CPU components and buses, memory hierarchy, network topologies and models, packet routes, ER diagrams, UML class diagrams, flowcharts, logic circuits, trees and linked structures, arrays/stacks/queues.
  - Make every figure with `cs_diagrams.py`; never hand-write or hand-edit an SVG.
  - Write the spec to `R/figure-specs/<figure id>.json`.
  - Render it with `python3 -I R/scripts/cs_diagrams.py <spec> src/content/notes/ib-computer-science/figures/<figure id>.svg`.
  - Look at it: `R/scripts/preview_svg.sh /tmp/cs-<item> <svg>` writes a PNG you can Read. Check that nothing overlaps, every box and arrow is labelled, and the picture matches the text.
  - Fix every `WARNING:` it prints.
- **Logic circuits** must give `"expression"`. The renderer fails unless the circuit computes it, so a circuit and its expression can't disagree. Wires tangle when a later gate reads an input directly; feed inputs to the first column of gates where you can, and try input orders until the preview is clean. Use the standard gate shapes (the helper draws them). The guide names AND, OR, NOT, NAND, NOR, XOR and XNOR.
- **Trees** with `"bst": true` are checked for order.
- **K-maps** use the `kmap` form: Gray-code labels, values and group loops (wrap-around groups drawn open at the edge). The helper checks each group and, given `expression`, that the groups give it.
- **Arrays being searched or sorted** use `cells`; grey out discarded parts with `dim`.
- **Flowcharts** use the standard symbols: terminal, process, decision, input/output, subroutine. Label decision exits Yes/No.
- **The figure block's `alt` is exactly the spec's `alt`.** It becomes the SVG `<title>`, and `python3 -I R/scripts/check_figures.py . <item>` checks it.
- **Alt text** describes exactly what the SVG shows: every box, arrow and label, and the direction of each arrow (errata rules 33 and 43).
- A figure that only repeats another lesson's diagram links to that lesson instead.

## Number systems and logic

- **Bases.** Write numbers with their base as a subscript in maths: `$1011\,0110_2$`, `$B6_{16}$`, `$182_{10}$`. Group binary digits in fours with `\,`.
- **Units.** Bits are b and bytes are B. The course uses decimal prefixes (1 kB = 1000 B) and binary prefixes (1 KiB = 1024 B) as the guide does. Say which one a question uses, and never mix them in one calculation.
- **Two's complement:** say the bit width every time.
- **Boolean notation.** Use the words AND, OR, NOT, XOR, NAND, NOR, XNOR, as the guide does. Algebra may use `\overline{A}`, `A \cdot B` and `A + B`, but say once per lesson what each symbol means.

## Answers: every example and check carries `verify`

Each example and check carries `"verify": { "kind": …, "truth": …, …options }`. The gate checks the published answer, and every multiple-choice distractor must fail.

- **What code prints: `output`.** `truth` is the id of a code block in this lesson.
  - Add `python` and `java` lines (both or neither) to run after the block, such as the call the question makes: `"python": "print(find(scores, 42))"`, `"java": "System.out.println(find(scores, 42));"`.
  - For SQL, add `setup` (the `CREATE TABLE` and `INSERT` lines that build the question's table) instead.
  - The gate runs the code. An example's ANSWER is the bare output, with no other numbers ("It prints 3 7 11."; put line numbers and reasons in the steps). A multiple-choice option must be exactly the output (output options are exempt from the 3-letter-word rule). A numeric check's value must equal the printed number.
  - Code that crashes fails the gate, so a "find the bug" check is a `choice` about the block ("the loop condition"), never an `output` check on buggy code.
  - `"uses": ["code-node", "code-insert"]` runs earlier code blocks first, in order. Show a class or helper once and let later blocks use it; never repeat it in every block. In Java each block keeps its own form (classes, static methods, or statements).
  - If the lesson shows the calling code as its own block, repeat those lines in `python`/`java` so the check runs what the student sees.
  - Tree answers (insert, delete, sketch): pin the shape with an `output` check on a traversal (pre-order fixes a BST's shape), and give a sketch example `explanation` phrases, one per parent–child link ("31 is the left child of 47").
  - Python and Java must print the same, so avoid output that the two languages format differently: floats, the way a whole list prints, and `True`/`true`.
  - The gate compiles and runs the Java (OpenJDK) next to the Python and fails if they print differently. Code with no `output` check isn't run, so read that Java line by line.
- **Number bases: `base`.** `"base": 2 | 8 | 10 | 16` is the base of the *answer*, with an optional `"bits"`. `truth` is the value computed from the question: `"128 + 32 + 16 + 4 + 2"`, `"11*16 + 6"`. When the question gives a decimal number to convert, write `"Integer(157)"`. The answer marks its base (`$1011\,0110_2$`).
- **Boolean expressions: `boolean`.** `truth` is the question's expression or circuit in words: `"NOT (A AND B) OR C"`.
  - The answer must be logically equivalent to it.
  - `"minimal": true` also requires the simplest form; use it for simplification and K-map answers. It compares against the simplest AND/OR/NOT form, so write minimal answers with AND, OR and NOT only.
  - `"column": true` (with `"vars": "A B C"`) checks a truth-table output column written as 0s and 1s. Write columns in maths, `$0\ 1\ 1\ 0$`, so reading time counts them as one item, not one word per digit.
  - For a word problem ("the alarm sounds when at least two sensors…"), `truth` is your reading of the words as an expression. The gate can't check that reading, so state it in the steps.
- **Calculations** (file sizes, transmission times, Big O counts, bits needed, a trace value): `numeric` with `dp` (0 for whole numbers) and `unit` where it matters, e.g. `{"kind": "numeric", "truth": "48/4", "dp": 0}`. The validator rejects `exact` on numeric checks.
- **Answer endings.** The checkers read the value after the answer's last `=` or `:`, so an ANSWER ends with the value, column or expression and nothing after it.
- **Word answers in multiple choice:** `choice`, with options as words or short phrases. Write distractors from real misconceptions: the pack's mark-scheme lines and the verifier list below. A Big O option leads with a word: "logarithmic, O(log n)". Each check's `explain` names the mistake behind every wrong option.
- **Prose answers in worked examples** ("Define", "Describe", "Explain", "Compare", "Evaluate", "Discuss", "Construct" with code): `explanation`.
  - `requires` lists the marking points as phrases the answer must contain. An entry can be a list of alternatives.
  - `forbids` lists misconception phrases.
  - Write the full answer, one marking point per sentence, sized to the marks.
  - Example: "Explain why a binary search needs sorted data. [2]" → `{"kind": "explanation", "truth": "compares with the middle; sorted order lets it discard a half", "requires": [["sorted", "in order"], ["discard", "eliminate", "half"]], "forbids": ["faster on unsorted"]}`, with the answer "It compares the target with the middle item. Only sorted data lets it discard the half that can't hold the target."
  - **Construct layout.** Steps are text and can't hold code, so the answer's code goes in a `code` block straight after the example, with a caption ("Answer to the example above"). The ANSWER says what the code does and the marks it earns. Give that block its own `output` check. The question must state every value the answer uses (errata rule 28).
- **Checks** are multiple choice or numeric only. Test exam skill, not the sentence just read:
  - what a code fragment prints;
  - a variable's value after a loop;
  - the next row of a trace table;
  - which line has the bug;
  - the Big O of a fragment;
  - a base conversion;
  - a truth-table row;
  - which protocol or layer;
  - which normal form;
  - which ML algorithm suits a scenario.

  Hints nudge without giving the answer away. Every check that asks about code points to a code block with an `output` check, or is a `choice` about the code. At least one check per programming section must make the student run code in their head.

  Never a check answerable by reading the trace table, example or definition just above it (use a new input or a new case), and no definition-recall multiple choice that restates the block above.
- **`truth` is computed, never typed back in.** For `output`, the code is the truth. For a file size, write `"1920*1080*24/8/10**6"`. A check's key must follow from what the question states (errata rule 28).

## Originality, glossary, length

- **Originality:**
  - Invent every example, program and scenario from scratch. Use different names, data and contexts from every pack question and the specimen.
  - A lint fails any block that shares 3+ numbers with a pack question (2 of them not round), and any 8-word run copied from the pack (including the guide).
  - Pack code is old IB pseudocode; never translate a pack algorithm line by line into Python or Java.
  - Standard algorithms (linear search, bubble sort, a BST insert) are common knowledge. Write your own version with your own names.
  - The lint also catches standard textbook phrases the guide uses ("the address bus carries the address of the memory location"). Reword them in your own sentence.
- **Glossary links:**
  - The first prose use of every planned term you own or use must be a `[[id|label]]` link.
  - `validate-lesson.mjs --fix` adds the links and never links inside code. It links the first exact match only, sometimes inside a worked answer or a goal, and misses other forms ("index" for "indexes"). Afterwards read the lesson: move links to the first prose use, add the ones it missed by hand, and remove duplicate or crowded ones: one link per term per section, at most two in a goal line.
  - Link to terms other items own; never define them.
  - A longer term that contains a shorter one ("binary search tree (BST)" contains "binary search") is matched only as written in the plan. Write it in full at its first use, or `--fix` links the shorter term inside it.
  - In SL content, don't link a term owned by an AHL lesson: explain it in plain words.
- **Prerequisites:** start from the pack's `prerequisites`.
- **Sections and examples:**
  - Group related understandings into few teaching sections: 1 understanding → 2–3 sections; 2–3 → 3–4; more → 4–6. Count an understanding whose bullets list many separate items as several.
  - Two worked examples in a section that teaches an algorithm, a calculation or a conversion; one in a short descriptive section. In a lesson with four or more algorithm sections (an ADT's operations), one worked example plus a code-tracing check per section is enough. AHL examples don't count towards an SL section's number.
  - Every section has at least one check.
- **Length:**
  - Run `validate-lesson.mjs --fix`, which sets `readingMinutes`; code counts towards it.
  - Aim for 15–25 minutes, up to 30 for code-heavy lessons, theory lessons covering four or more understandings or bullets, and exam-skills lessons.
  - In an SL lesson with HL content, the SL path is the binding limit (≤ 25 min), and the HL blocks may take the total to 30.
  - Never more than 35 minutes. Cut repetition and wordy prose before examples, and record any overrun in writer notes.
- **Interactives:** none for this course.
- **Mistakes and exam tips:**
  - Ground them in the pack's mark-scheme lines and the misconceptions below, rewritten.
  - Mistakes and exam tips have no `level` field. In an SL lesson, start an HL-only one with "HL: ".
  - Exam tips use the command terms (`command-terms.json`), say what earns the marks, and name Paper 1 (section A or B) or Paper 2 where it helps. Don't quote mark counts the guide doesn't fix.
- **Takeaways and cheat sheet (the 12-06 short-sheet rules):**
  - The takeaways section holds 3–6 `cheatSheet` rows. Put the two most useful first.
  - Rows are facts that hold on their own (errata rule 1): a definition with its condition, a Big O with its case ("binary search: O(log n) worst case, sorted data only"), a rule with its trap word.
  - Never a row that restates another.

## Writer: done when

`node scripts/notes/validate-lesson.mjs --course ib-computer-science <item> --fix` prints PASS for every check, and `check_figures.py . <item>` prints PASS. This worktree sits under `.claude/worktrees`, so prefix gate commands with `AA_RESEARCH_DIR=/Users/sakshamgoel/Documents/ProjectsInternships/research AA_NOTES_PYTHON=/Users/sakshamgoel/Documents/ProjectsInternships/research/aa-course-notes/.venv/bin/python`. Then reply with only:

```
SECTION: <item> <title>
STATUS: done | blocked
COVERAGE: <guide code> -> <section ids>, one line per understanding
JUDGEMENT CALLS: <scope choices, anything uncertain, or none>
```

## Verifier

Read the lesson blind, against the pack, the guide and this brief. Work out every answer yourself, trace every program by hand, and redraw every figure in your head.

1. **Accuracy:**
   - every statement, step, answer, option, trace row, code line and figure is correct computer science;
   - each `verify.truth` matches the question;
   - each program does what the text says in *both* languages. The gate runs Java for `output` checks; read every Java block anyway, and any block with no `output` check line by line: types, semicolons, `.equals()` for strings, `.length` versus `.size()`, integer division;
   - each figure matches its alt text.
2. **General statements.** For every definition, rule, cheat-sheet line, takeaway and exam tip, look for a counterexample or an unstated condition (errata rule 1). Check these classic errors explicitly:
   - **Hardware:**
     - the PC holds the address of the next instruction, and is incremented during the fetch (a jump overwrites it later);
     - the PC's address goes to the MAR along the address bus (mark schemes give a mark for naming it);
     - the ALU does arithmetic and logic (calculations, comparisons), not loads or stores;
     - clock speed counts pulses, not fetch–decode–execute cycles;
     - the MAR holds an address and the MDR holds data or an instruction;
     - the address bus is one-way (CPU to memory) and the data bus two-way;
     - cache is faster and smaller than RAM, and hit/miss is explained correctly;
     - more cores don't speed up a single-threaded program;
     - RAM is volatile and ROM isn't;
     - an SSD has no moving parts;
     - a GPU suits many parallel simple tasks, not every task.
   - **Data representation:**
     - n bits give 2ⁿ values, from 0 to 2ⁿ − 1 unsigned;
     - two's complement range −2ⁿ⁻¹ to 2ⁿ⁻¹ − 1;
     - one hex digit is four bits;
     - kB versus KiB;
     - lossy versus lossless;
     - ASCII 7-bit (often stored in 8), Unicode many more characters.
   - **Logic:**
     - NAND and NOR are universal;
     - XOR is 1 when the inputs differ;
     - De Morgan's laws stated correctly;
     - K-map groups are powers of 2 and can wrap around;
     - a word problem's expression: re-derive it from the words by hand, because the gate only checks the answer against the writer's expression.
   - **Networks:**
     - the order of the TCP/IP layers and each protocol's layer;
     - IP addresses are logical and MAC addresses physical;
     - a switch forwards by MAC address within a LAN, and a router forwards by IP address between networks;
     - TCP is reliable and connection-oriented, UDP is not;
     - encryption doesn't stop interception, it stops reading;
     - symmetric versus asymmetric keys, and which key encrypts what.
   - **Databases:**
     - a primary key is unique and not null;
     - a foreign key references a primary key in another table;
     - 1NF/2NF/3NF definitions, including partial and transitive dependency;
     - SQL clause order;
     - `WHERE` filters rows and `HAVING` filters groups;
     - ACID properties named correctly.
   - **Machine learning:**
     - supervised learning uses labelled data;
     - overfitting means good on training data and poor on new data;
     - the purposes of training, validation and test sets;
     - classification versus regression versus clustering.
   - **Programming:**
     - off-by-one errors in loop bounds (`range(n)` stops at n − 1);
     - binary search needs sorted data (on unsorted data it can still hit the target by chance, so say "may miss", not "always fails");
     - a "describe the steps" answer includes the loop and the stopping condition;
     - Big O cases named (best, worst, average);
     - bubble sort's early exit makes its best case O(n);
     - selection sort is O(n²) in every case;
     - recursion needs a base case;
     - local versus global scope;
     - pass by value versus reference, as each language really behaves.
   - **OOP:**
     - a class is a template and an object an instance;
     - encapsulation means private attributes reached through methods;
     - inheritance is an "is-a" relationship and aggregation "has-a";
     - overloading (same name, different parameters) versus overriding (a subclass redefines);
     - Python has no true private, only the `_name` / `__name` conventions. Say so when you compare it with Java;
     - Java's defaults (0, false, null) apply only to fields declared without a starting value;
     - static and class methods take no `self`; any assignment to `self.x` creates an attribute, not only the constructor;
     - mark schemes accept `this.x = x` and a constructor whose parameter has a different name;
     - memory answers name the heap: objects are stored on the heap, the class once.
   - **ADTs (HL):**
     - stack LIFO, queue FIFO;
     - BST in-order traversal gives sorted order;
     - a BST search is O(log n) only when the tree is balanced, and O(n) worst case;
     - hash collisions and how they are resolved;
     - linked-list insertion is O(1) only once you have the position.
3. **Code really runs.** Run `check-math.py` (below) and read every `WARN`. Also run any code that has no `output` check yourself in Python, and confirm the text describes what it does.
4. **Coverage and levels:**
   - every guide understanding and its bullets are taught and covered by a goal at its level;
   - HL content is marked, and the SL path stands alone;
   - nothing beyond the 2027 guide is presented as required.
5. **Exam fit:**
   - command terms are used as `command-terms.json` defines them;
   - definitions earn their marks;
   - explanation examples match their marks;
   - code questions look like the specimen's;
   - exam tips about marks match the mark schemes (errata rule 38).
6. **Teaching:**
   - a stuck 16-year-old could follow it;
   - each trace table is complete and right;
   - checks test exam skill and their hints help;
   - figures match the text;
   - every owned glossary term is linked at least once in prose outside its definition block (the gate misses a term that only appears as a definition's term).
7. **Originality:** no pack or specimen set-up, scenario, data or code reused, and no guide wording.

Then:
- run `validate-lesson.mjs` and `check_figures.py`;
- preview every figure with `preview_svg.sh` and read the PNGs;
- probe one example or multiple-choice id with a wrong answer: `../../../../research/aa-course-notes/.venv/bin/python scripts/notes/check-math.py --course ib-computer-science --verify <item> <id> '<wrong answer>'` must FAIL.

**You fix minors yourself.** Edit only this item's lesson, glossary, figure and figure-spec files, re-run `validate-lesson.mjs` until it passes, and list each fix. **Don't fix criticals:** report them with the correct computer science, and a fixer will act on them.

- **critical:**
  - wrong computer science, a wrong answer, a wrong trace or a program that doesn't do what the text says, in either language;
  - a general statement that is false as written;
  - an unsourced or false real-world claim;
  - an understanding not taught;
  - HL content unmarked in an SL lesson;
  - a `truth` that isn't computed from the question;
  - copied pack or specimen set-ups;
  - anything that would leave a student unable to follow the lesson.
- **minor:** everything else worth fixing.

Reply with only:

```
SECTION: <item>
VERDICT: pass | minor-fixed | critical
CRITICAL: <numbered: json path — what is wrong, with the correct computer science — the fix>, or none
FIXED: <numbered minors you fixed>, or none
CHECKS: validate-lesson <PASS/FAIL>; check_figures <PASS/FAIL>; wrong-answer probe <FAILED as expected / passed wrongly>
```

## Format traps

- **Dollar signs.** `$` delimits KaTeX everywhere, and the checkers split on every `$`. Never use `$` in code, in inline code or in prose; write "dollars".
- **`choice` options** are words: each needs a word of 3+ letters and no maths. A code-output option is an `output` check, not a `choice`.
- **No markdown bold or italics** in text blocks: the renderer doesn't draw them. Start a line with a label word and a full stop ("Base case. …") instead.
- **Code inside JSON:** newlines are `\n`, quotes are `\"`, and backslashes are doubled. Read the rendered block back with `node scripts/notes/validate-lesson.mjs`; a code block that doesn't parse fails it.
- **`papers`** follows the 2027 papers, not the pack's old-exam counts: theme A (topics 1–4) → Paper 1, theme B (topics 5–8) → Paper 2, at both levels: `["P1"]` or `["P2"]`.
- **A term owned by another item** gets a glossary link and, if needed, a one-line reminder, never a `definition` block.

## Exam-skills lessons (9.1–9.2)

The content-lesson shape doesn't apply. A skills lesson teaches how one paper is answered and marked, from the guide's assessment pages (`guide.txt`, "External assessment details"), the specimen paper and its mark scheme, and the bank's mark schemes:
- what the paper is (time, marks, sections, SL/HL differences, Python or Java version for Paper 2);
- what each command term asks for in this subject, and how marks are given, from the specimen's mark scheme;
- a time plan and a reusable answer plan per question type: define, describe, explain, compare, evaluate, trace, construct, state the output;
- Paper 1 only: how to research and revise the pre-seen case study and its challenge questions, and how to answer case-study questions (apply course concepts to the scenario, evaluate with its stakeholders). It doesn't discuss any particular year's case study;
- Paper 2 only: how to write code under exam conditions (no IDE, forbidden built-ins, trace your own code, partial-credit habits), and how to answer the no-code algorithmic-thinking question;
- worked examples on invented questions from different topics, with the marks each part earns;
- checks that test exam judgement: which answer earns which marks, what is missing, which command term asks for what;
- the commonest ways marks are lost, from the mark schemes.

Use 3–4 sections, ≤ 30 minutes. Link content lessons with `{{lesson:x.y}}` instead of re-teaching them.
