# IB Environmental Systems and Societies HL and SL: release receipt (16 December 2026)

The owner approved the private R2 upload and the free-bucket copy for this release overnight (15–16 December 2026). The billing migration is written and tested but **not applied**; it waits for the owner.

## Source
- Workspace: `ib-ess-topic-practice` at commit `bef5f69` (local git). Source pins: `SOURCE_SHA256` in `scripts/generate-ib-ess-runtime.mjs`.
- Papers: IB Docs for May 2019 to Nov 2025 (2017 guide), and papers.xtremepape.rs for May 2026 only (first assessment of the 2024 guide, and the first HL papers). No May 2020 session was set. Older xtreme copies are stamped and are never used.
- Rights: user-attested (`user_attested_rights_authorized`).
- Free years: 2019 and 2020 (May 2019, Nov 2019, Nov 2020): 49 questions per bank.
- Held: none. All 50 paper sets in scope are served.

## What a student gets
- 380 source questions: Paper 1 198 (case study, with resource booklet), Paper 2 Section A 87, Paper 2 Section B 95 (essays).
- Paper 1 questions show the resource-booklet pages they cite before the question (31 that cite the booklet as a whole get every page). The booklet text is also in the question's accessible text; search uses the question text alone.
- Paper 2 Section B mark schemes are followed by the shared markband page.
- One record per printed question. A question printed identically in two time zones is one record carrying `alsoIn`, so the time-zone filter finds it under both (9 records).
- `ib-ess-sl` = every SL-printed question (326). `ib-ess-hl` = all of those plus the 54 questions of the HL-only May 2026 papers (380). The HL bank serves SL-printed questions from their SL printing.
- By session: 2019 May 22, Nov 13; 2020 Nov 14; 2021 May 17, Nov 13; 2022 May 17, Nov 13; 2023 May 25, Nov 21; 2024 May 28, Nov 25; 2025 May 48, Nov 28; 2026 May 96 (SL 42, HL 54).

## Labels (IB CS rule)
- A question gets a current-guide (first assessment 2026) subtopic where its assessed content maps cleanly. Otherwise it keeps its real 2017-guide subtopic, shown as "(earlier syllabus)" at the end of the topic list. Multi-label is allowed, and the primary carries the most marks. HL-lens labels never reach the SL bank.
- Primary era: current guide 379 of 380. That is 283 of the 284 old-guide questions (99.6%). One question keeps an earlier-syllabus primary: plate tectonics and evolution, 2017 3.2, ess-2025-may-p1-tz1-sl-q2. 228 questions carry secondaries.
- Method:
  - two blind Sonnet passes (primary agreement 355/380);
  - Drex triage (drex-max-v1.2, agreement 295/352);
  - full-mark-scheme adjudication of 59 rows: 25 disagreements, 20 Drex flags, 12 low-confidence, 9 HL-flag disagreements;
  - a blind 30-row audit of agreed rows: 29/30 primaries, and 30/30 audit primaries are among the final codes.
- Primaries by topic: T1 Foundation 41, T2 Ecology 63, T3 Biodiversity and conservation 70, T4 Water 49, T5 Land 29, T6 Atmosphere and climate change 29, T7 Natural resources 46, T8 Human populations and urban systems 48, HL lenses 4, earlier syllabus 1.

## Crops
- Segmentation (`scripts/segment.py`) works from PDF text geometry and is deterministic: a full rerun is byte-identical.
- Crop QA covered all 380 records in 16 batches, each with planted controls. The defects it found were fixed in the generator, never by hand. The 59 changed records were re-reviewed with fresh controls: 3/3 batches accepted, 6/6 controls caught. The one remaining real defect was fixed and re-checked.

## Banks
| Bank | Questions | Papers | Sections shown | Crops | Bytes | Candidate | Finalized runtime |
|---|---:|---:|---:|---:|---:|---|---|
| ib-ess-hl | 380 | 50 | 34 | 1,517 | 76,732,300 | `bd4a8e38…` | `c1924577e9f04be65fc428b44b0c3e41a6b90105732fd3d6b5e1e9813fb24011` |
| ib-ess-sl | 326 | 44 | 31 | 1,263 | 61,369,464 | `2324bc91…` | `80c1a640f26853cd36ff5ccfee9c2f3aa3a26b29971091a77d41f1adb0dfea2c` |

Finalized content seals (`finalizedContentSha256`): HL `a4f1e31761775f911ace92ced4eab88a201a0e9bd28a80cfdbaf7f0a473812e1`, SL `bd7a9a941e99984782f47c90305ac6fc562145da68e9fa7817a72a7afe909216`.

## Private storage (bucket `pastpaperprep-assets`)
- Upload: create-only through the temporary `ppp-asset-upload` Worker (R2 checks the SHA-256 on put), then every object read back and re-hashed. The Worker was deleted afterwards and confirmed gone.
- Results: 1,517 of 1,517 (HL) and 1,263 of 1,263 (SL) verified, 0 failed, 0 existed before.
- Logs: `docs/ib-ess-{hl,sl}-r2-upload-log.jsonl`. Receipts: `data/storage/ib-ess-{hl,sl}.receipt.json`.
- Log hashes: HL `0150b3364bef17ff55dee1df756925dec6ffcd6229a80e909a19c254778b35a2`, SL `8f4fed374e4a9423fa9d729a4a9686af907a8a2e9421dbf8628b10a9c3aad79a`.
- Asset manifest hashes (as sealed in the runtimes): HL `23a898a145cfabebf57edbf7096e3104e12e6155f158c638629a1beb2fffb249`, SL `9607ed67060e26611c71e1fd7bc36c620d202b79f1e0e8f78e09871feba14ca8`.
- The runtimes were finalized with `node scripts/generate-igcse-release.mjs --finalize <bank>`.

## Free bucket (`free.pastpaperprep.com`)
- 354 of 354 free-year files copied with the temporary `ppp-free-copy` Worker (create-only, self-tested). Each was verified by a public fetch and re-hash, with 0 failed. The Worker was deleted and confirmed gone.
- Copy log SHA-256 `4a8e01cf9451d7d6cc311e446beac9eb8d7d0c01ff0ad853a7ac8dca7714fffe`; verify log SHA-256 `b0de5c759c02dc0160c70f8b99adcd2df0a6f2fce07abc410b2b2d080a203641`.
- The only free objects also used by paid questions are the Paper 2 Section B markband crops, printed identically across sessions. No question, mark-scheme or booklet crop is shared.

## Billing migration (not applied)
- `supabase/migrations/20261216020000_ib_ess_release.sql` (SHA-256 `1efde580189f21171afd6b7d0e05101a19e0106c514ad29bb9587c843c52a767`).
- It copies the latest definitions on main (`20261205000000_exam_pass.sql`, `20261129000000_cbse_commerce_banks.sql`, `20261204150000_practice_results.sql`), and adds `bank_ib_ess_hl` / `_sl` and their slugs. It also adds the IB Psychology (`20261216000000`, #681) and IB History (`20261216010000`, #682) ids, so applying it after them never drops theirs. Product and price-catalog rows are upserted for all six products, with price rows copied from the generic `bank_igcse` rows. No Stripe object is created or changed.
- Check: once the six new ids are removed, 9 of the 10 objects match main's latest definitions exactly. The 10th, `practice_results_bank`, is defined inline on main; its list is main's 39 slugs plus the six, in order.
- Apply only after the owner says yes, and after Psychology's and History's migrations. Then read back `schema_migrations`, the two products, their 3 price rows each, and `is_valid_custom_bank_ids` for both slugs.
