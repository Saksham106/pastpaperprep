-- Same gap as 20261206020000/20261206030000, in the cancel flow. Since #543 (2026-11-26),
-- /api/billing/subscription/cancellation (lastStudyActivity) has read the student's latest
-- attempts.updated_at and saved_worksheets.updated_at with the service-role client, to tell
-- "not studying" apart from "too expensive" when no reason is given. service_role had no SELECT
-- on either column, so every read failed with 42501. The route treats a failed read as
-- "unknown", so the predicted reason was always "too expensive".
--
-- Read-only, limited to the columns that read filters, orders and selects.
grant select (updated_at) on table public.attempts to service_role;
grant select (user_id, updated_at) on table public.saved_worksheets to service_role;
