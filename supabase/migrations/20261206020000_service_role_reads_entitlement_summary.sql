-- The "your access ends soon" job (/api/cron/access-end-reminders) and the on-site strip
-- (/api/billing/payment-notice) read a student's entitlements with the service-role client to
-- check for Lifetime or complimentary All Access before reminding them. Tables created by
-- `postgres` on this project don't grant SELECT to service_role by default, so that read failed:
-- every due reminder ended as `lookup_failed` and the strip never showed.
--
-- Read-only, and only the columns those two callers select. Writes still go through the
-- existing RPCs; anon and authenticated are unchanged (authenticated keeps its RLS-scoped read).
grant select (user_id, product_id, status, source, expires_at) on table public.entitlements to service_role;
