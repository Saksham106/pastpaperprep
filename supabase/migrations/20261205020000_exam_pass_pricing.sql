begin;

-- Exam pass pricing v2 (owner-approved 2026-12-05). A pass never costs less per month than the annual plan:
--   * the short-pass rate (between monthly and annual) per month: 1 bank 500, 2 banks 900, +300 a bank, All Access 2200;
--   * but never more than the annual price for the same banks while it covers 12 months or less;
--   * longer than 12 months: the annual plan's monthly rate (exam_pass_monthly_cents) per month.
-- Total (USD cents) = least(short rate x months, annual rate x greatest(months, 12)). Repeated from src/lib/exam-pass.ts.
--
-- fulfill_exam_pass is carried forward from 20261205000000_exam_pass.sql with only its amount check changed.
-- NOT APPLIED. Applying this to production needs fresh owner approval, and it must be applied before the code deploys:
-- the production function from 20261205000000 rejects the new totals.

create or replace function public.exam_pass_short_rate_cents(p_product_id text, p_selected_bank_ids text[])
returns integer language sql immutable set search_path = '' as $$
  select case
    when p_product_id = 'exam_pass_all' and p_selected_bank_ids is null then 2200
    when p_product_id = 'exam_pass_banks' and public.is_valid_custom_bank_ids(p_selected_bank_ids)
      then case when cardinality(p_selected_bank_ids) = 1 then 500 else 900 + (cardinality(p_selected_bank_ids) - 2) * 300 end
  end
$$;

create or replace function public.exam_pass_total_cents(p_product_id text, p_selected_bank_ids text[], p_months integer)
returns integer language sql immutable set search_path = '' as $$
  select case when p_months between 1 and 36 then least(
    public.exam_pass_short_rate_cents(p_product_id, p_selected_bank_ids) * p_months,
    public.exam_pass_monthly_cents(p_product_id, p_selected_bank_ids) * greatest(p_months, 12)
  ) end
$$;

-- Webhook fulfilment of a verified, paid pass Checkout. Returns 'applied', 'duplicate' (the same payment again) or
-- 'revoked' (refunded or disputed first). One current pass per product per account: a second one raises and the
-- webhook retries until support resolves it. The checkout route already refuses a second pass, so this only guards
-- a race. A pass that has ended or been revoked is replaced.
create or replace function public.fulfill_exam_pass(
  p_user_id uuid, p_session_id text, p_payment_intent_id text, p_product_id text, p_selected_bank_ids text[],
  p_pass_session text, p_months integer, p_amount_cents integer, p_currency text, p_access_until timestamptz, p_purchased_at timestamptz
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_existing public.exam_pass_purchases%rowtype;
  v_current public.entitlements%rowtype;
  v_rows integer;
begin
  if coalesce(auth.role(), '') <> 'service_role' then raise exception 'server-only function' using errcode = '42501'; end if;
  if p_user_id is null or nullif(btrim(p_session_id), '') is null or nullif(btrim(p_payment_intent_id), '') is null
     or p_product_id is null or p_pass_session is null or p_access_until is null or p_purchased_at is null
     or p_currency is distinct from 'usd'
     or p_months is null or p_months not between 1 and 36
     or p_amount_cents is distinct from public.exam_pass_total_cents(p_product_id, p_selected_bank_ids, p_months)
     or p_access_until <= p_purchased_at
     -- The months paid must reach the session end (a day's slack for clocks); the app checks the exact count.
     or p_purchased_at + pg_catalog.make_interval(months => p_months) + interval '1 day' < p_access_until then
    raise exception 'invalid exam pass payment' using errcode = '22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('exam_pass:' || p_payment_intent_id, 1));
  if exists (select 1 from public.exam_pass_revoked_payments where payment_intent_id = p_payment_intent_id) then
    return 'revoked';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user_id::text, 0));

  select * into v_existing from public.exam_pass_purchases
    where checkout_session_id = p_session_id or payment_intent_id = p_payment_intent_id limit 1;
  if found then
    if v_existing.user_id = p_user_id and v_existing.checkout_session_id = p_session_id
       and v_existing.payment_intent_id = p_payment_intent_id and v_existing.product_id = p_product_id
       and v_existing.selected_bank_ids is not distinct from p_selected_bank_ids and v_existing.pass_session = p_pass_session then
      return 'duplicate';
    end if;
    raise exception 'exam pass payment identity conflict' using errcode = '23505';
  end if;

  select * into v_current from public.entitlements where user_id = p_user_id and product_id = p_product_id for update;
  if found and v_current.status in ('active', 'trialing') and v_current.starts_at <= now()
     and (v_current.expires_at is null or v_current.expires_at > now()) then
    raise exception 'exam pass already current' using errcode = '23505';
  end if;

  insert into public.exam_pass_purchases (user_id, checkout_session_id, payment_intent_id, product_id, selected_bank_ids,
    pass_session, months, amount_cents, currency, access_until, status, purchased_at)
  values (p_user_id, p_session_id, p_payment_intent_id, p_product_id, p_selected_bank_ids,
    p_pass_session, p_months, p_amount_cents, p_currency, p_access_until, 'paid', p_purchased_at);

  insert into public.entitlements (user_id, product_id, selected_bank_ids, status, starts_at, expires_at, source, source_reference)
  values (p_user_id, p_product_id, p_selected_bank_ids, 'active', p_purchased_at, p_access_until, 'stripe', 'exam_pass:' || p_payment_intent_id)
  on conflict (user_id, product_id) do update set
    selected_bank_ids = excluded.selected_bank_ids, status = 'active', starts_at = excluded.starts_at,
    expires_at = excluded.expires_at, source = 'stripe', source_reference = excluded.source_reference, updated_at = now();
  get diagnostics v_rows = row_count;
  if v_rows <> 1 then raise exception 'exam pass entitlement was not written'; end if;
  return 'applied';
end;
$$;

revoke all on function public.exam_pass_short_rate_cents(text, text[]) from public, anon, authenticated;
grant execute on function public.exam_pass_short_rate_cents(text, text[]) to service_role;
revoke all on function public.exam_pass_total_cents(text, text[], integer) from public, anon, authenticated;
grant execute on function public.exam_pass_total_cents(text, text[], integer) to service_role;
revoke all on function public.fulfill_exam_pass(uuid, text, text, text, text[], text, integer, integer, text, timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.fulfill_exam_pass(uuid, text, text, text, text[], text, integer, integer, text, timestamptz, timestamptz) to service_role;

notify pgrst, 'reload schema';
commit;
