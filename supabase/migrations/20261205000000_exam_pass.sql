begin;

-- Exam pass: a one-time purchase that opens 1-5 chosen banks (exam_pass_banks + selected_bank_ids) or every bank
-- (exam_pass_all) until the end date of the exam session the student picked. It replaces Lifetime for new sales;
-- lifetime_all_access stays recognised everywhere it was.
--
-- Carried forward from their LATEST definitions in 20261129000000_cbse_commerce_banks.sql (no later migration
-- redefines them): products_known_id, confirm_addon_billing_checkout and confirm_billing_checkout, each with the two
-- pass products added (a current pass blocks a new subscription checkout, and a pass covering a bank blocks an add-on
-- for it). entitlements_custom_bank_shape comes from 20260915090000_igcse_coordinated_sciences_0654_release.sql.
--
-- A pass costs the annual plan's monthly rate for its banks times the whole months left until the session ends, paid
-- once. Monthly rates (USD cents), repeated from src/lib/exam-pass.ts as a second check:
--   1 bank 400, 2 -> 700, 3 -> 1000, 4 -> 1300, 5 -> 1600 (+300 a bank), All Access 1800. Months: 1-36.
--
-- NOT APPLIED. Applying this to the production project needs fresh owner approval. Later bank-release migrations
-- that redefine products_known_id, confirm_billing_checkout or confirm_addon_billing_checkout must carry
-- 'exam_pass_banks' and 'exam_pass_all' forward.

alter table public.products drop constraint if exists products_known_id;
alter table public.products add constraint products_known_id check (id in (
  'bank_igcse', 'bank_igcse_additional', 'bank_ib_hl', 'bank_ib_sl', 'bank_ib_ai_hl', 'bank_ib_ai_sl',
  'bank_ib_chemistry_hl', 'bank_ib_chemistry_sl', 'bank_ib_physics_hl', 'bank_ib_physics_sl',
  'bank_ib_biology_hl', 'bank_ib_biology_sl', 'bank_ib_economics_hl', 'bank_ib_economics_sl',
  'bank_igcse_biology_0610', 'bank_igcse_economics_0455', 'bank_igcse_chemistry_0620',
  'bank_igcse_physics_0625', 'bank_igcse_coordinated_sciences_0654', 'bank_igcse_computer_science_0478', 'bank_ib_computer_science_hl', 'bank_ib_computer_science_sl', 'bank_a_level_maths_9709', 'bank_a_level_physics_9702','bank_a_level_chemistry_9701','bank_a_level_biology_9700','bank_a_level_economics_9708','bank_a_level_computer_science_9618','bank_a_level_further_maths_9231','bank_ib_business_management_hl','bank_ib_business_management_sl','bank_cbse_10_maths','bank_cbse_10_science','bank_cbse_12_physics','bank_cbse_12_chemistry','bank_cbse_12_maths','bank_cbse_12_biology', 'bank_cbse_12_economics', 'bank_cbse_12_accountancy',
  'bundle_igcse', 'bundle_ib_aa', 'bundle_ib_ai', 'bundle_ib_chemistry', 'bundle_ib_physics',
  'bundle_ib_biology', 'bundle_ib_economics', 'bundle_all', 'bundle_custom', 'lifetime_all_access',
  'exam_pass_banks', 'exam_pass_all'
));

insert into public.products (id, name, active) values
  ('exam_pass_banks', 'Exam pass', true),
  ('exam_pass_all', 'Exam pass: All Access', true)
on conflict (id) do update set name = excluded.name, active = excluded.active;

create or replace function public.confirm_addon_billing_checkout(
  p_user_id uuid, p_intent_id uuid, p_product_id text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_bank_slug text;
  v_bundle_product text;
  v_affected integer;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'server-only function' using errcode = '42501';
  end if;
  if p_user_id is null or p_intent_id is null or p_product_id is null or p_product_id not in (
    'bank_igcse', 'bank_igcse_additional', 'bank_igcse_biology_0610',
    'bank_igcse_economics_0455', 'bank_igcse_chemistry_0620',
    'bank_igcse_physics_0625', 'bank_igcse_coordinated_sciences_0654', 'bank_igcse_computer_science_0478', 'bank_ib_computer_science_hl', 'bank_ib_computer_science_sl', 'bank_a_level_maths_9709', 'bank_a_level_physics_9702','bank_a_level_chemistry_9701','bank_a_level_biology_9700','bank_a_level_economics_9708','bank_a_level_computer_science_9618','bank_a_level_further_maths_9231','bank_ib_business_management_hl','bank_ib_business_management_sl','bank_cbse_10_maths','bank_cbse_10_science','bank_cbse_12_physics','bank_cbse_12_chemistry','bank_cbse_12_maths','bank_cbse_12_biology', 'bank_cbse_12_economics', 'bank_cbse_12_accountancy',
    'bank_ib_hl', 'bank_ib_sl', 'bank_ib_ai_hl', 'bank_ib_ai_sl',
    'bank_ib_chemistry_hl', 'bank_ib_chemistry_sl',
    'bank_ib_physics_hl', 'bank_ib_physics_sl',
    'bank_ib_biology_hl', 'bank_ib_biology_sl',
    'bank_ib_economics_hl', 'bank_ib_economics_sl'
  ) then
    raise exception 'invalid add-on checkout request';
  end if;
  v_bank_slug := replace(substr(p_product_id, 6), '_', '-');
  -- IB Computer Science, IB Business Management, the A Level and the CBSE banks have no pair bundle product, so v_bundle_product stays null for them.
  v_bundle_product := case
    when v_bank_slug like 'igcse%' then 'bundle_igcse'
    when v_bank_slug in ('ib-hl', 'ib-sl') then 'bundle_ib_aa'
    when v_bank_slug in ('ib-ai-hl', 'ib-ai-sl') then 'bundle_ib_ai'
    when v_bank_slug in ('ib-chemistry-hl', 'ib-chemistry-sl') then 'bundle_ib_chemistry'
    when v_bank_slug in ('ib-physics-hl', 'ib-physics-sl') then 'bundle_ib_physics'
    when v_bank_slug in ('ib-biology-hl', 'ib-biology-sl') then 'bundle_ib_biology'
    when v_bank_slug in ('ib-economics-hl', 'ib-economics-sl') then 'bundle_ib_economics'
  end;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user_id::text, 0));
  if exists (
    select 1 from public.entitlements e
    where e.user_id = p_user_id
      and e.status in ('active', 'trialing') and e.starts_at <= now()
      and (e.expires_at is null or e.expires_at > now())
      and (e.product_id in (p_product_id, v_bundle_product, 'bundle_all')
        or e.product_id = 'exam_pass_all'
        or (e.product_id in ('bundle_custom', 'exam_pass_banks') and v_bank_slug = any(e.selected_bank_ids)))
  ) or exists (
    select 1 from public.stripe_subscriptions s
    where s.user_id = p_user_id
      and s.status in ('active', 'trialing') and s.starts_at <= now()
      and s.expires_at > now()
      and (s.product_id in (p_product_id, v_bundle_product, 'bundle_all')
        or (s.product_id = 'bundle_custom' and v_bank_slug = any(s.selected_bank_ids)))
  ) then return false; end if;

  update public.billing_checkout_reservations
  set expires_at = now() + interval '10 minutes', updated_at = now()
  where user_id = p_user_id and intent_id = p_intent_id and expires_at > now();
  get diagnostics v_affected = row_count;
  return v_affected = 1;
end;
$$;
create or replace function public.confirm_billing_checkout(p_user_id uuid, p_intent_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare affected_rows integer; has_current_access boolean;
begin
  if coalesce(auth.role(), '') <> 'service_role' then raise exception 'server-only function' using errcode = '42501'; end if;
  if p_user_id is null or p_intent_id is null then raise exception 'invalid checkout reservation'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user_id::text, 0));
  select exists(select 1 from public.entitlements e where e.user_id = p_user_id
    and e.product_id in ('bank_igcse', 'bank_igcse_additional', 'bank_ib_hl', 'bank_ib_sl', 'bank_ib_ai_hl', 'bank_ib_ai_sl',
      'bank_ib_chemistry_hl', 'bank_ib_chemistry_sl', 'bank_ib_physics_hl', 'bank_ib_physics_sl', 'bank_ib_biology_hl', 'bank_ib_biology_sl',
      'bank_ib_economics_hl', 'bank_ib_economics_sl', 'bank_igcse_biology_0610', 'bank_igcse_economics_0455', 'bank_igcse_chemistry_0620',
      'bank_igcse_physics_0625', 'bank_igcse_coordinated_sciences_0654', 'bank_igcse_computer_science_0478', 'bank_ib_computer_science_hl', 'bank_ib_computer_science_sl', 'bank_a_level_maths_9709', 'bank_a_level_physics_9702','bank_a_level_chemistry_9701','bank_a_level_biology_9700','bank_a_level_economics_9708','bank_a_level_computer_science_9618','bank_a_level_further_maths_9231','bank_ib_business_management_hl','bank_ib_business_management_sl','bank_cbse_10_maths','bank_cbse_10_science','bank_cbse_12_physics','bank_cbse_12_chemistry','bank_cbse_12_maths','bank_cbse_12_biology', 'bank_cbse_12_economics', 'bank_cbse_12_accountancy', 'bundle_igcse', 'bundle_ib_aa', 'bundle_ib_ai',
      'bundle_ib_chemistry', 'bundle_ib_physics', 'bundle_ib_biology', 'bundle_ib_economics', 'bundle_all', 'bundle_custom', 'lifetime_all_access',
      'exam_pass_banks', 'exam_pass_all')
    and e.status in ('active', 'trialing') and e.starts_at <= now() and (e.expires_at is null or e.expires_at > now())) into has_current_access;
  if has_current_access then return false; end if;
  update public.billing_checkout_reservations set expires_at = now() + interval '10 minutes', updated_at = now()
    where user_id = p_user_id and intent_id = p_intent_id and expires_at > now();
  get diagnostics affected_rows = row_count;
  return affected_rows = 1;
end;
$$;

alter table public.entitlements drop constraint if exists entitlements_custom_bank_shape;
alter table public.entitlements add constraint entitlements_custom_bank_shape check (
  (product_id in ('bundle_custom', 'exam_pass_banks') and public.is_valid_custom_bank_ids(selected_bank_ids))
  or (product_id not in ('bundle_custom', 'exam_pass_banks') and selected_bank_ids is null)
);

create table if not exists public.exam_pass_purchases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  checkout_session_id text not null unique,
  payment_intent_id text not null unique,
  product_id text not null check (product_id in ('exam_pass_banks', 'exam_pass_all')),
  selected_bank_ids text[],
  pass_session text not null check (pass_session ~ '^[a-z]{3}-[a-z]{3}-20[0-9]{2}$'),
  months integer not null check (months between 1 and 36),
  amount_cents integer not null check (amount_cents > 0),
  currency text not null check (currency = 'usd'),
  access_until timestamptz not null,
  status text not null check (status in ('paid', 'revoked')),
  purchased_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((product_id = 'exam_pass_banks') = (selected_bank_ids is not null)),
  check (access_until > purchased_at)
);
create index if not exists exam_pass_purchases_user_idx on public.exam_pass_purchases (user_id, status);

-- A refund or dispute can arrive before fulfilment: that payment can then never grant a pass.
create table if not exists public.exam_pass_revoked_payments (
  payment_intent_id text primary key,
  reason text not null check (reason in ('refunded', 'disputed')),
  created_at timestamptz not null default now()
);

alter table public.exam_pass_purchases enable row level security;
alter table public.exam_pass_revoked_payments enable row level security;
revoke all on table public.exam_pass_purchases, public.exam_pass_revoked_payments from public, anon, authenticated, service_role;
grant select on table public.exam_pass_purchases, public.exam_pass_revoked_payments to service_role;

create or replace function public.exam_pass_monthly_cents(p_product_id text, p_selected_bank_ids text[])
returns integer language sql immutable set search_path = '' as $$
  select case
    when p_product_id = 'exam_pass_all' and p_selected_bank_ids is null then 1800
    when p_product_id = 'exam_pass_banks' and public.is_valid_custom_bank_ids(p_selected_bank_ids)
      then 400 + (cardinality(p_selected_bank_ids) - 1) * 300
  end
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
     or p_amount_cents is distinct from public.exam_pass_monthly_cents(p_product_id, p_selected_bank_ids) * p_months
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

-- A fully refunded or disputed pass payment (the webhook decides; partial refunds never reach this): the pass ends
-- now, and the payment can never grant one later.
create or replace function public.revoke_exam_pass(p_payment_intent_id text, p_reason text)
returns text
language plpgsql security definer set search_path = '' as $$
declare v_user uuid;
begin
  if coalesce(auth.role(), '') <> 'service_role' then raise exception 'server-only function' using errcode = '42501'; end if;
  if nullif(btrim(p_payment_intent_id), '') is null or p_reason is null or p_reason not in ('refunded', 'disputed') then
    raise exception 'invalid exam pass revocation' using errcode = '22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('exam_pass:' || p_payment_intent_id, 1));
  insert into public.exam_pass_revoked_payments (payment_intent_id, reason) values (p_payment_intent_id, p_reason)
    on conflict (payment_intent_id) do nothing;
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

revoke all on function public.exam_pass_monthly_cents(text, text[]) from public, anon, authenticated;
grant execute on function public.exam_pass_monthly_cents(text, text[]) to service_role;
revoke all on function public.fulfill_exam_pass(uuid, text, text, text, text[], text, integer, integer, text, timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.fulfill_exam_pass(uuid, text, text, text, text[], text, integer, integer, text, timestamptz, timestamptz) to service_role;
revoke all on function public.revoke_exam_pass(text, text) from public, anon, authenticated;
grant execute on function public.revoke_exam_pass(text, text) to service_role;

notify pgrst, 'reload schema';
commit;
