-- Same gap as 20261206020000, in two more server-side readers that use the service-role client:
--
-- * Parent pay links (src/lib/parent-pay-server.ts hasPaidAccess -> fetchAccessEntitlements) read
--   entitlements with selected_bank_ids, starts_at and an embedded products(name). Without these the
--   "student already has a plan" check throws, so the first parent to open a link gets an error.
-- * The parent weekly email (src/lib/parent-updates-server.ts -> loadPracticeRows) reads the
--   student's attempts; without SELECT every update would end as lookup_failed.
--
-- Read-only, limited to the columns those readers select. products is the public catalog.
grant select (selected_bank_ids, starts_at) on table public.entitlements to service_role;
grant select (id, name) on table public.products to service_role;
grant select (user_id, bank_slug, question_id, created_at) on table public.attempts to service_role;
