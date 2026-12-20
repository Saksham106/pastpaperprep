# IB Psychology HL and SL: release receipt (16 December 2026)

The owner approved the private R2 upload and the free-bucket copy for this release overnight (15–16 December 2026). The billing migration was applied to production on 20 December 2026, with the owner's direct approval.

## Source
- Workspace: `ib-psychology-topic-practice` at commit `68f41ae` (local git). Source pins: `SOURCE_SHA256` in `scripts/generate-ib-psychology-runtime.mjs`.
- Papers: IB Docs and papers.xtremepape.rs, old (2019) guide, May 2019 to May 2026. No May 2020 session was set. Paper 3 was not set in 2021 or 2022.
- Rights: user-attested (`user_attested_rights_authorized`).
- Free years: 2019 and 2020 (May 2019, Nov 2019, Nov 2020).
- Held: none. One extra file, an image-only phone scan of May 2023 SL Paper 1, was not used: the clean TZ1 and TZ2 papers for that session are served.

## What a student gets
- 431 source questions: Paper 1 171 (SAQs and ERQs), Paper 2 230 (option ERQs), Paper 3 30 (HL research methods).
- One record per printed prompt. When the same prompt is printed in another time zone, the record carries `alsoIn`, so the time-zone filter finds it under both zones (18 records per bank).
- SL Paper 2 for May/Nov 2021 and May/Nov 2022 is not on any host. Those sessions' SL rows are served from the HL printing (identical option ERQs) with the SL 22-mark paper maximum.
- Mark schemes are followed by the paper's markband crops (SAQ markbands, ERQ criteria A–E). The Paper 3 stimulus is shown before each Paper 3 question and is in its accessible text.

## Labels (IB CS rule)
- A question gets a 2027-guide topic where it maps cleanly; otherwise it keeps its real old-guide topic, shown as "(earlier syllabus)" at the end of the topic list. Multi-label allowed; the primary carries the most marks.
- Primary era: 2027 guide 332 (77.0%), earlier syllabus 99 (23.0%). 54 questions carry secondaries.
- Method: two blind Sonnet passes (A, B; 388/401 primary agreement on P1/P2), full-mark-scheme adjudication of 100 rows (23 disagreements plus 77 agreed-but-flagged), a blind 30-row audit of agreed rows (30/30), three consistency overrides for repeated prompts, and rule labels for Paper 3 (Research methodology).
- Primaries by topic: Research methodology 73, Health and well-being 68, Biological approach 48, Human development 45, Sociocultural approach 36, Psychology of human relationships (earlier) 34, Cognitive approach 22, Abnormal psychology (earlier) 19, Core approaches (earlier) 18, Health psychology (earlier) 18, Human relationships 15, HL extensions 14, Learning and cognition 11, Developmental psychology (earlier) 10.
- By session: 2019 May 28, Nov 22; 2020 Nov 23; 2021 May 25, Nov 19; 2022 May 26, Nov 19; 2023 May 31, Nov 32; 2024 May 35, Nov 22; 2025 May 48, Nov 41; 2026 May 60.

## Banks
| Bank | Questions | Papers | Sections shown | Crops | Bytes | Candidate | Finalized runtime |
|---|---:|---:|---:|---:|---:|---|---|
| ib-psychology-hl | 402 | 55 | 40 | 911 | 22,997,258 | `60957793…` | `d488b50411c6ca052d6e1a7aa0e4034ce95d1e1b09129d098bacf86fec864bec` |
| ib-psychology-sl | 372 | 45 | 35 | 824 | 19,821,430 | `7ffe49ad…` | `6a4c70e1cc9ee7b14a19cdb35a9479b70404d3d94e1515de943b62aa376775be` |

Finalized content seals (`finalizedContentSha256`): HL `152b7b957239a9606ab29e016a3fb3aeb15a5e887153c1105b6daff80f9deba9`, SL `459028ec876bdc634b05c07592994b0c475f36a670c4ac2f715ad2de2f5f222b`.

## Private storage (bucket `pastpaperprep-assets`)
- Upload: create-only through a temporary Worker binding (R2 checks the SHA-256 on put), then each object read back and re-hashed. The Worker was deleted afterwards and confirmed gone.
- Results: 911 of 911 (HL) and 824 of 824 (SL) verified, 0 failed, 0 existed before.
- Logs: `docs/ib-psychology-{hl,sl}-r2-upload-log.jsonl`. Receipts: `data/storage/ib-psychology-{hl,sl}.receipt.json`.
- Log hashes: HL `9909ce092e16ba256d7b32a0e9373c4c1e15cbcde3e40defc5338a3788eb6bbd`, SL `bfe8c6713383102444b2d672bb3c51015f9cae4bc1aab8b2ca758004d0b23e45`.
- Asset manifest hashes: HL `ffa93141f9f21e6a4d2cd60decfddc767e018cea73196ef24b1df0b21fb9b0e8`, SL `855285c717b6bc961d11218b5ccdf46a37a96fc241324bf73803a52811f2ef3a`.
- Runtimes were finalized with `node scripts/generate-igcse-release.mjs --finalize <bank>`.

## Free bucket (`free.pastpaperprep.com`)
- 295 of 295 free-year crops copied and verified by a public fetch re-hash (HL 160, SL 135), 0 failed. The copy Worker was deleted and confirmed gone.
- Copy log SHA-256 `967d3109952158c96d0ca791affb5a96d3c2f05d1d5b37392dc7354d0944c6fa`; verify log SHA-256 `2ca3fdbd60563f174495f5a863082c177da846a5f5c028f8ebb9accb69e3b20f`.
- The only free objects also used by paid questions are generic markband crops (12 HL, 15 SL), printed identically in many sessions. No question, mark scheme or stimulus crop is shared.

## Billing migration (applied 20 December 2026)
- `supabase/migrations/20261216000000_ib_psychology_release.sql` (SHA-256 `9d89ac57d7696e4d1fc03015f6a4bc70309f5be7943dc1f9f65225a024b8015d`, identical to the PR head) was applied to production on 20 December 2026, with the owner's direct approval, through the linked Supabase CLI (`db query --linked -f`).
  - Production was on `20261212000000` beforehand, and nothing on `main` after `20261205000000` redefines an object this file replaces.
  - Psychology went first of three; History (`20261216010000`) and ESS (`20261216020000`) follow, each re-declaring the bank lists with the earlier banks.
  - `migration repair` needs the file in the linked checkout, so the history row was inserted directly (`version 20261216000000`, `name ib_psychology_release`, `statements` NULL).
- It copies the latest definitions (`20261205000000_exam_pass.sql`, `20261129000000_cbse_commerce_banks.sql`, `20261204150000_practice_results.sql`) and adds `bank_ib_psychology_hl` / `_sl` and their slugs. Price catalog rows are copied from the generic `bank_igcse` rows. No Stripe object was created or changed.
- Read back from production:
  - `schema_migrations` contains `20261216000000 ib_psychology_release`;
  - both products are active, with 3 `stripe_price_catalog` rows each (the same as `bank_igcse`);
  - `is_valid_custom_bank_ids` accepts both slugs and rejects an unknown one;
  - `saved_questions_bank`, `attempts_bank`, `practice_results_bank`, `products_known_id`, `stripe_subscriptions_product` and `stripe_price_catalog_product_id_check` list both banks;
  - the three billing functions name the new products.
