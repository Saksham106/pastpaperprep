# Brief: tag old past-paper questions with the CURRENT syllabus point they test

You classify exam questions (mostly from older syllabuses) onto ONE point of the current syllabus, so a revision
lesson's "Practise" link can find them. Work carefully; a wrong tag sends a student to an irrelevant question.

## Inputs
- Your batch file(s): a JSON array of questions. Fields: `id`, `bank`, `year`, `paper`, `option` (IB HL Paper 3 option),
  `questionText` (PDF text; maths may be garbled), `markschemeText` (may be empty or garbled), `questionImages` and
  `markschemeImages` (absolute paths of PNG/WebP crops; open them with the Read tool), and sometimes `oldLabels`
  (the old-syllabus topic labels; a hint only, they can be wrong) and `tier` (IGCSE core/extended paper).
- Your reference file: the allowed current-syllabus points, each `**code** [level] name` followed by its statements.
  Only codes in that file are allowed.

## What to decide for every question
1. Work out what the marks reward: use the markscheme (text or image) when you can, else the question's parts and
   their marks.
2. Find the current point whose statements cover the content earning the MOST marks. That is `primary`.
3. `verdict`:
   - `"tag"`: the most-marks content is clearly in the current point's statements.
   - `"off"`: the most-marks content is NOT in the current syllabus (dropped topics, e.g. old options). Never force
     the nearest point. If a smaller part is current, put that code in `partial`.
   - `"hl"` (IB SL banks only, and IGCSE never): the content is current but only in HL/AHL points, which you were not given.
   - `"unsure"`: you cannot tell (unreadable, missing crop). Say why.
4. `secondary`: up to 2 other allowed codes that also earn at least 2 marks each (omit if none). Only for "tag".
5. `confidence`: "high" | "medium" | "low".
6. `readMarks`: the question's total marks as printed IN THE IMAGE (e.g. "[Maximum mark: 13]" or the sum of the part
   marks in brackets). Marks in the text have been replaced with "?" on purpose, so this proves you opened the image.
   Use null only when the question has no image. Some rows are spot-checks with known answers; batches that skip
   images or get them wrong are rejected and rerun.
7. `reason`: at most 20 words: what the marks test and why that point (or why off).

## Bank-specific rules
- **IB Maths AA** (bank ib-sl / ib-hl): codes are AA syllabus items like "5.4". ib-sl rows only get SL items (you get
  only SL items in the SL reference). Old HL options: sets/relations/groups, graph theory, number theory/modular
  arithmetic, recurrence relations, hypothesis tests/confidence intervals, probability generating functions,
  convergence tests for series (integral, ratio, comparison tests) are NOT in AA → "off". Limits/l'Hôpital,
  Maclaurin series, differential equations, continuous random variables, Bayes are in AA HL → tag.
- **IB Physics** (2025 guide items): standard-model particle physics (quarks, leptons, Feynman diagrams, exchange
  particles, conservation of lepton/baryon number), capacitors/RC circuits, Hubble law / cosmology / dark matter /
  CMB, general relativity / black holes, optical instruments / fibre optics / medical imaging are NOT in the guide →
  "off" (unless the most-marks part is e.g. beta decay, binding energy, stellar parallax/luminosity, HR diagram,
  stellar evolution, which ARE in the guide). Codes are the course lesson items ("5.6"), each shown with its bank label.
- **IB Computer Science** (2027 guide items): the owner's rule is "map only when it maps cleanly": the marks must be
  for content the new-guide statements actually name. Systems in organisations (change management, legacy systems,
  user documentation, training, data loss/backups policy), system design (UML, prototypes, usability), modelling &
  simulation, most of web science (search engine algorithms, semantic web, web 2.0 social), OSI model are NOT
  in the new guide → "off" unless the item's statements name them. TCP/IP, LAN/WAN/VPN, CPU/memory, binary/logic,
  OS, compilers/interpreters, databases/SQL, programming constructs, OOP, ADTs are in → tag.
- **IB Economics** (current guide items): legacy (pre-2022) essays mostly map; pick the item whose content the
  essay question is mainly about. SL-bank rows (bank ends "-sl") only get items marked [SL].
- **IGCSE Physics 0625** (2023+ syllabus leaf codes, e.g. "1.5.2", or "7" for practical skills): old thermometer
  design (sensitivity, range, linearity, thermocouples, fixed points) and logic gates / digital electronics are NOT in
  the current syllabus → "off". Practical-skill questions (measuring, planning, recording, graphs, evaluating an
  experiment) → "7" when the skill earns most marks, else the physics content code.

## Output
Write ONE JSON file per batch to the output path you were given: an array with one object per input row, same
order, every row (including spot-check rows):
`{"id": "...", "verdict": "tag|off|hl|unsure", "primary": "code or null", "secondary": [], "partial": "code or null",
"confidence": "high|medium|low", "readMarks": 13, "reason": "..."}`
Validate it parses (e.g. `python3 -c "import json;json.load(open(PATH))"`) and has as many rows as the input.
Do not edit anything else. Reply with one line: batch name, row count, counts per verdict.
