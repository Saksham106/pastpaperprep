begin;
-- Fixes to 20261208000000_exam_pass_upgrades.sql from the PR #636 review (2026-12-08). That migration is already
-- applied to production; nothing has called upgrade_exam_pass yet (the app code is unmerged), so its signature changes.
--
-- 1. Every upgrade is bound to the pass payment it was priced against (p_base_payment_intent_id). A delayed upgrade
--    payment never attaches to a replacement pass bought later with the same session and banks.
-- 2. A paid upgrade that can't be applied ('stale') is recorded as status 'refund_needed' with its payment and the
--    pass payment, before the webhook acknowledges it. A repeat of the same payment reuses that row ('duplicate').
-- 3. Refunding an upgrade after its pass has ended changes nothing (the access is over, and a newer pass may already
--    hold the product key); it is only recorded. Refunding a 'refund_needed' upgrade is only recorded too.
-- 4. current_exam_pass_payment(user): the payment behind the account's current bank-by-bank pass, for the checkout
--    route to bind its quote to (service_role can't read entitlements.source_reference directly).
--
-- revoke_exam_pass is carried forward from 20261208000000 with these changes. Applying this to production needs
-- owner approval.

alter table public.exam_pass_upgrades drop constraint if exists exam_pass_upgrades_status_check;
alter table public.exam_pass_upgrades add constraint exam_pass_upgrades_status_check check (status in ('paid', 'revoked', 'refund_needed'));

create or replace function public.current_exam_pass_payment(p_user_id uuid)
returns text
language plpgsql stable security definer set search_path = '' as $$
declare
  v_reference text;
begin
  if coalesce(auth.role(), '') <> 'service_role' then raise exception 'server-only function' using errcode = '42501'; end if;
  select source_reference into v_reference from public.entitlements
    where user_id = p_user_id and product_id = 'exam_pass_banks' and source = 'stripe' and source_reference like 'exam_pass:%'
      and status in ('active', 'trialing') and starts_at <= now() and expires_at > now();
  return case when v_reference is null then null else substr(v_reference, 11) end;
end;
$$;

drop function if exists public.upgrade_exam_pass(uuid, text, text, text, text[], text, text[], text, integer, integer, text, timestamptz, timestamptz);

-- Webhook fulfilment of a verified, paid upgrade Checkout. Returns 'applied', 'duplicate' (the same payment again),
-- 'revoked' (refunded or disputed first) or 'stale' (the pass is no longer the one priced: ended, revoked, replaced or
-- changed since; recorded as 'refund_needed' and reported so support can refund).
create function public.upgrade_exam_pass(
  p_user_id uuid, p_session_id text, p_payment_intent_id text, p_base_payment_intent_id text,
  p_from_product_id text, p_from_selected_bank_ids text[], p_product_id text, p_selected_bank_ids text[],
  p_pass_session text, p_months integer, p_amount_cents integer, p_currency text, p_access_until timestamptz, p_purchased_at timestamptz
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_existing public.exam_pass_upgrades%rowtype;
  v_pass public.entitlements%rowtype;
  v_stale boolean := false;
  v_rows integer;
begin
  if coalesce(auth.role(), '') <> 'service_role' then raise exception 'server-only function' using errcode = '42501'; end if;
  if p_user_id is null or nullif(btrim(p_session_id), '') is null or nullif(btrim(p_payment_intent_id), '') is null
     or p_base_payment_intent_id is null or p_base_payment_intent_id !~ '^pi_[A-Za-z0-9_]+$' or p_base_payment_intent_id = p_payment_intent_id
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
       and v_existing.base_payment_intent_id = p_base_payment_intent_id
       and v_existing.product_id = p_product_id and v_existing.selected_bank_ids is not distinct from p_selected_bank_ids then
      return 'duplicate';
    end if;
    raise exception 'exam pass upgrade payment identity conflict' using errcode = '23505';
  end if;

  -- The pass that was priced: this pass payment, current, same end date, exactly these banks.
  select * into v_pass from public.entitlements
    where user_id = p_user_id and product_id = 'exam_pass_banks' for update;
  if not found or v_pass.status not in ('active', 'trialing') or v_pass.starts_at > now()
     or v_pass.expires_at is distinct from p_access_until or v_pass.expires_at <= now()
     or v_pass.source is distinct from 'stripe' or v_pass.source_reference is distinct from 'exam_pass:' || p_base_payment_intent_id
     or not (v_pass.selected_bank_ids @> p_from_selected_bank_ids and v_pass.selected_bank_ids <@ p_from_selected_bank_ids) then
    v_stale := true;
  elsif p_product_id = 'exam_pass_all' and exists (select 1 from public.entitlements where user_id = p_user_id and product_id = 'exam_pass_all'
      and status in ('active', 'trialing') and (expires_at is null or expires_at > now())) then
    v_stale := true;
  end if;

  if not v_stale then
    if p_product_id = 'exam_pass_banks' then
      update public.entitlements set selected_bank_ids = p_selected_bank_ids, updated_at = now()
        where user_id = p_user_id and product_id = 'exam_pass_banks';
    else
      -- An ended All Access pass row from an earlier session would block the move; its purchase stays on record.
      delete from public.entitlements where user_id = p_user_id and product_id = 'exam_pass_all';
      update public.entitlements set product_id = 'exam_pass_all', selected_bank_ids = null, updated_at = now()
        where user_id = p_user_id and product_id = 'exam_pass_banks';
    end if;
    get diagnostics v_rows = row_count;
    if v_rows <> 1 then raise exception 'exam pass upgrade was not written'; end if;
  end if;

  insert into public.exam_pass_upgrades (user_id, checkout_session_id, payment_intent_id, base_payment_intent_id, pass_session,
    from_product_id, from_selected_bank_ids, product_id, selected_bank_ids, months, amount_cents, currency, access_until, status, purchased_at)
  values (p_user_id, p_session_id, p_payment_intent_id, p_base_payment_intent_id, p_pass_session,
    p_from_product_id, p_from_selected_bank_ids, p_product_id, p_selected_bank_ids, p_months, p_amount_cents, p_currency, p_access_until,
    case when v_stale then 'refund_needed' else 'paid' end, p_purchased_at);
  return case when v_stale then 'stale' else 'applied' end;
end;
$$;

-- A full refund or new dispute. A pass payment ends the pass (and so every upgrade on it). An upgrade payment takes
-- the pass back to what it was before, if that upgrade is still the latest change and the pass is still running;
-- otherwise it is only recorded ('revoked'), or left for support ('manual') when the current pass can't be put back.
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
    -- Never applied (the support refund for a stale upgrade), or its pass has ended: nothing to take back.
    if v_upgrade.status = 'refund_needed' or v_upgrade.access_until <= now() then return 'revoked'; end if;
    select * into v_pass from public.entitlements
      where user_id = v_upgrade.user_id and source = 'stripe' and source_reference = 'exam_pass:' || v_upgrade.base_payment_intent_id
        and product_id = v_upgrade.product_id for update;
    -- The pass already ended (its own payment refunded): nothing left to take back.
    if found and (v_pass.status = 'revoked' or v_pass.expires_at <= now()) then return 'revoked'; end if;
    if not found or v_pass.selected_bank_ids is distinct from v_upgrade.selected_bank_ids
       or exists (select 1 from public.exam_pass_upgrades later where later.base_payment_intent_id = v_upgrade.base_payment_intent_id
         and later.status = 'paid' and later.purchased_at > v_upgrade.purchased_at)
       -- Back to a bank pass only while no other bank pass holds that product key.
       or (v_upgrade.product_id = 'exam_pass_all' and exists (select 1 from public.entitlements
         where user_id = v_upgrade.user_id and product_id = 'exam_pass_banks')) then
      return 'manual';
    end if;
    update public.entitlements set product_id = 'exam_pass_banks', selected_bank_ids = v_upgrade.from_selected_bank_ids, updated_at = now()
      where id = v_pass.id;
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

revoke all on function public.current_exam_pass_payment(uuid) from public, anon, authenticated;
grant execute on function public.current_exam_pass_payment(uuid) to service_role;
revoke all on function public.upgrade_exam_pass(uuid, text, text, text, text, text[], text, text[], text, integer, integer, text, timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.upgrade_exam_pass(uuid, text, text, text, text, text[], text, text[], text, integer, integer, text, timestamptz, timestamptz) to service_role;
revoke all on function public.revoke_exam_pass(text, text) from public, anon, authenticated;
grant execute on function public.revoke_exam_pass(text, text) to service_role;

notify pgrst, 'reload schema';
commit;
