begin;
-- Adding subjects to a current exam pass (owner, 2026-12-08). The student pays the difference for the months left:
--   exam_pass_total_cents(bigger pass, months) - exam_pass_total_cents(current pass, months)
-- and keeps the same end date. The pass stays ONE entitlement row: its banks grow (exam_pass_banks), or it becomes
-- exam_pass_all. Its source_reference keeps pointing at the original pass payment, so refunding that payment still
-- ends the whole pass. Refunding or disputing an upgrade payment takes the pass back to what it was before that upgrade
-- (only while it is still the latest change; otherwise it is left for support and reported as 'manual').
--
-- revoke_exam_pass is carried forward from 20261205000000_exam_pass.sql (its only definition) with upgrade payments
-- added. NOT APPLIED. Applying this to the production project needs fresh owner approval.

create table if not exists public.exam_pass_upgrades (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  checkout_session_id text not null unique,
  payment_intent_id text not null unique,
  -- The original pass payment (the entitlement's source_reference without 'exam_pass:').
  base_payment_intent_id text not null,
  pass_session text not null check (pass_session ~ '^[a-z]{3}-[a-z]{3}-20[0-9]{2}$'),
  from_product_id text not null check (from_product_id = 'exam_pass_banks'),
  from_selected_bank_ids text[] not null,
  product_id text not null check (product_id in ('exam_pass_banks', 'exam_pass_all')),
  selected_bank_ids text[],
  months integer not null check (months between 1 and 36),
  amount_cents integer not null check (amount_cents > 0),
  currency text not null check (currency = 'usd'),
  access_until timestamptz not null,
  status text not null check (status in ('paid', 'revoked')),
  purchased_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((product_id = 'exam_pass_banks') = (selected_bank_ids is not null)),
  check (public.is_valid_custom_bank_ids(from_selected_bank_ids)),
  check (access_until > purchased_at)
);
create index if not exists exam_pass_upgrades_user_idx on public.exam_pass_upgrades (user_id, status);
create index if not exists exam_pass_upgrades_base_idx on public.exam_pass_upgrades (base_payment_intent_id);
alter table public.exam_pass_upgrades enable row level security;
revoke all on table public.exam_pass_upgrades from public, anon, authenticated, service_role;
grant select on table public.exam_pass_upgrades to service_role;

-- Webhook fulfilment of a verified, paid upgrade Checkout. Returns 'applied', 'duplicate' (the same payment again),
-- 'revoked' (refunded or disputed first) or 'stale' (the pass is no longer the one priced: ended, revoked or changed
-- since; the webhook reports it so support can refund).
create or replace function public.upgrade_exam_pass(
  p_user_id uuid, p_session_id text, p_payment_intent_id text,
  p_from_product_id text, p_from_selected_bank_ids text[], p_product_id text, p_selected_bank_ids text[],
  p_pass_session text, p_months integer, p_amount_cents integer, p_currency text, p_access_until timestamptz, p_purchased_at timestamptz
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_existing public.exam_pass_upgrades%rowtype;
  v_pass public.entitlements%rowtype;
  v_rows integer;
begin
  if coalesce(auth.role(), '') <> 'service_role' then raise exception 'server-only function' using errcode = '42501'; end if;
  if p_user_id is null or nullif(btrim(p_session_id), '') is null or nullif(btrim(p_payment_intent_id), '') is null
     or p_from_product_id is distinct from 'exam_pass_banks' or not public.is_valid_custom_bank_ids(p_from_selected_bank_ids)
     or p_product_id is null or p_pass_session is null or p_access_until is null or p_purchased_at is null
     or p_currency is distinct from 'usd'
     or p_months is null or p_months not between 1 and 36
     -- A bigger pass: every current bank kept and at least one added, or All Access.
     or not (p_product_id = 'exam_pass_all' and p_selected_bank_ids is null
       or p_product_id = 'exam_pass_banks' and public.is_valid_custom_bank_ids(p_selected_bank_ids)
          and p_from_selected_bank_ids <@ p_selected_bank_ids and cardinality(p_selected_bank_ids) > cardinality(p_from_selected_bank_ids))
     or p_amount_cents is null or p_amount_cents <= 0
     or p_amount_cents is distinct from public.exam_pass_total_cents(p_product_id, p_selected_bank_ids, p_months)
        - public.exam_pass_total_cents(p_from_product_id, p_from_selected_bank_ids, p_months)
     or p_access_until <= p_purchased_at
     or p_purchased_at + pg_catalog.make_interval(months => p_months) + interval '1 day' < p_access_until then
    raise exception 'invalid exam pass upgrade' using errcode = '22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('exam_pass:' || p_payment_intent_id, 1));
  if exists (select 1 from public.exam_pass_revoked_payments where payment_intent_id = p_payment_intent_id) then
    return 'revoked';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user_id::text, 0));

  select * into v_existing from public.exam_pass_upgrades
    where checkout_session_id = p_session_id or payment_intent_id = p_payment_intent_id limit 1;
  if found then
    if v_existing.user_id = p_user_id and v_existing.checkout_session_id = p_session_id and v_existing.payment_intent_id = p_payment_intent_id
       and v_existing.product_id = p_product_id and v_existing.selected_bank_ids is not distinct from p_selected_bank_ids then
      return 'duplicate';
    end if;
    raise exception 'exam pass upgrade payment identity conflict' using errcode = '23505';
  end if;

  -- The pass that was priced: current, paid through Stripe, same end date, exactly these banks.
  select * into v_pass from public.entitlements
    where user_id = p_user_id and product_id = 'exam_pass_banks' for update;
  if not found or v_pass.status not in ('active', 'trialing') or v_pass.starts_at > now()
     or v_pass.expires_at is distinct from p_access_until or v_pass.expires_at <= now()
     or v_pass.source is distinct from 'stripe' or v_pass.source_reference not like 'exam_pass:%'
     or not (v_pass.selected_bank_ids @> p_from_selected_bank_ids and v_pass.selected_bank_ids <@ p_from_selected_bank_ids) then
    return 'stale';
  end if;

  if p_product_id = 'exam_pass_banks' then
    update public.entitlements set selected_bank_ids = p_selected_bank_ids, updated_at = now()
      where user_id = p_user_id and product_id = 'exam_pass_banks';
  else
    -- An ended All Access pass row from an earlier session would block the move; its purchase stays on record.
    if exists (select 1 from public.entitlements where user_id = p_user_id and product_id = 'exam_pass_all'
        and status in ('active', 'trialing') and (expires_at is null or expires_at > now())) then
      return 'stale';
    end if;
    delete from public.entitlements where user_id = p_user_id and product_id = 'exam_pass_all';
    update public.entitlements set product_id = 'exam_pass_all', selected_bank_ids = null, updated_at = now()
      where user_id = p_user_id and product_id = 'exam_pass_banks';
  end if;
  get diagnostics v_rows = row_count;
  if v_rows <> 1 then raise exception 'exam pass upgrade was not written'; end if;

  insert into public.exam_pass_upgrades (user_id, checkout_session_id, payment_intent_id, base_payment_intent_id, pass_session,
    from_product_id, from_selected_bank_ids, product_id, selected_bank_ids, months, amount_cents, currency, access_until, status, purchased_at)
  values (p_user_id, p_session_id, p_payment_intent_id, substr(v_pass.source_reference, 11), p_pass_session,
    p_from_product_id, p_from_selected_bank_ids, p_product_id, p_selected_bank_ids, p_months, p_amount_cents, p_currency, p_access_until, 'paid', p_purchased_at);
  return 'applied';
end;
$$;

-- A full refund or new dispute. A pass payment ends the pass (and so every upgrade on it). An upgrade payment takes
-- the pass back to what it was before, if that upgrade is still the latest change; otherwise 'manual' (support).
create or replace function public.revoke_exam_pass(p_payment_intent_id text, p_reason text)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid;
  v_upgrade public.exam_pass_upgrades%rowtype;
  v_pass public.entitlements%rowtype;
begin
  if coalesce(auth.role(), '') <> 'service_role' then raise exception 'server-only function' using errcode = '42501'; end if;
  if nullif(btrim(p_payment_intent_id), '') is null or p_reason is null or p_reason not in ('refunded', 'disputed') then
    raise exception 'invalid exam pass revocation' using errcode = '22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('exam_pass:' || p_payment_intent_id, 1));
  insert into public.exam_pass_revoked_payments (payment_intent_id, reason) values (p_payment_intent_id, p_reason)
    on conflict (payment_intent_id) do nothing;

  select * into v_upgrade from public.exam_pass_upgrades where payment_intent_id = p_payment_intent_id;
  if found then
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_upgrade.user_id::text, 0));
    if v_upgrade.status = 'revoked' then return 'revoked'; end if;
    update public.exam_pass_upgrades set status = 'revoked', updated_at = now() where id = v_upgrade.id;
    select * into v_pass from public.entitlements
      where user_id = v_upgrade.user_id and source = 'stripe' and source_reference = 'exam_pass:' || v_upgrade.base_payment_intent_id
        and product_id = v_upgrade.product_id for update;
    -- The pass already ended (its own payment refunded): nothing left to take back.
    if found and v_pass.status = 'revoked' then return 'revoked'; end if;
    if not found or v_pass.selected_bank_ids is distinct from v_upgrade.selected_bank_ids
       or exists (select 1 from public.exam_pass_upgrades later where later.base_payment_intent_id = v_upgrade.base_payment_intent_id
         and later.status = 'paid' and later.purchased_at > v_upgrade.purchased_at) then
      return 'manual';
    end if;
    update public.entitlements set product_id = 'exam_pass_banks', selected_bank_ids = v_upgrade.from_selected_bank_ids, updated_at = now()
      where user_id = v_upgrade.user_id and product_id = v_upgrade.product_id;
    return 'revoked';
  end if;

  select user_id into v_user from public.exam_pass_purchases where payment_intent_id = p_payment_intent_id;
  if v_user is null then return 'unknown'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_user::text, 0));
  update public.exam_pass_purchases set status = 'revoked', updated_at = now()
    where payment_intent_id = p_payment_intent_id and status = 'paid';
  update public.entitlements set status = 'revoked', updated_at = now()
    where user_id = v_user and source = 'stripe' and source_reference = 'exam_pass:' || p_payment_intent_id and status <> 'revoked';
  return 'revoked';
end;
$$;

revoke all on function public.upgrade_exam_pass(uuid, text, text, text, text[], text, text[], text, integer, integer, text, timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.upgrade_exam_pass(uuid, text, text, text, text[], text, text[], text, integer, integer, text, timestamptz, timestamptz) to service_role;
revoke all on function public.revoke_exam_pass(text, text) from public, anon, authenticated;
grant execute on function public.revoke_exam_pass(text, text) to service_role;

notify pgrst, 'reload schema';
commit;
