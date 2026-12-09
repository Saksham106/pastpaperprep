-- Parent pay links can carry an exam pass (one payment until an exam session), not only a subscription.
-- A pass link stores the tier (exam_pass_all / exam_pass_banks), billing_interval 'one_time' and the exam session;
-- the price is worked out again when the parent pays (src/lib/exam-pass.ts), and the webhook grants it as any pass.
-- The 3-day practice pass a pass link starts opens the same banks (All Access or the chosen banks).

alter table public.parent_pay_links add column if not exists pass_session text;

alter table public.parent_pay_links drop constraint if exists parent_pay_links_product_id_check;
alter table public.parent_pay_links add constraint parent_pay_links_product_id_check
  check (product_id ~ '^(bank_[a-z0-9_]{1,60}|bundle_custom|bundle_all|exam_pass_banks|exam_pass_all)$');

alter table public.parent_pay_links drop constraint if exists parent_pay_links_billing_interval_check;
alter table public.parent_pay_links add constraint parent_pay_links_billing_interval_check
  check (billing_interval in ('monthly', 'annual', 'one_time'));

alter table public.parent_pay_links drop constraint if exists parent_pay_links_pass_session_check;
alter table public.parent_pay_links add constraint parent_pay_links_pass_session_check
  check (pass_session is null or pass_session ~ '^(may-jun|oct-nov)-20[0-9]{2}$');

-- A pass product, 'one_time' and a session always come together; subscriptions have none of them.
alter table public.parent_pay_links drop constraint if exists parent_pay_links_pass_shape;
alter table public.parent_pay_links add constraint parent_pay_links_pass_shape check (
  (product_id in ('exam_pass_banks', 'exam_pass_all')) = (billing_interval = 'one_time')
  and (billing_interval = 'one_time') = (pass_session is not null)
  and (product_id <> 'exam_pass_banks' or cardinality(selected_bank_ids) between 1 and 5)
  and (product_id <> 'exam_pass_all' or cardinality(selected_bank_ids) = 0)
);

-- The old 8-argument version is replaced by one with an optional exam session, so callers that send no session
-- (every subscription link) keep working.
drop function if exists public.create_parent_pay_link(uuid, text, text, text, text[], text, text, integer);

create or replace function public.create_parent_pay_link(
  p_user_id uuid,
  p_token_hash text,
  p_product_id text,
  p_interval text,
  p_bank_ids text[],
  p_display_name text,
  p_parent_email_masked text,
  p_daily_pass_cap integer,
  p_pass_session text default null
)
returns table (link_id uuid, link_expires_at timestamptz, pass_expires_at timestamptz, replaced_session_id text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_link public.parent_pay_links;
  v_pass_expires timestamptz;
  v_replaced_session text;
begin
  if coalesce(auth.role(), '') <> 'service_role' then raise exception 'server-only function' using errcode = '42501'; end if;
  if p_user_id is null or p_daily_pass_cap is null or p_daily_pass_cap < 0 or p_daily_pass_cap > 500 then
    raise exception 'invalid parent pay link' using errcode = '22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user_id::text, 0));

  -- The replaced link's Checkout Session is returned so the caller can expire it in Stripe.
  update public.parent_pay_links set status = 'cancelled', closed_at = now()
    where user_id = p_user_id and status = 'open'
    returning checkout_session_id into v_replaced_session;

  insert into public.parent_pay_links (user_id, token_hash, product_id, billing_interval, selected_bank_ids, pass_session, display_name, parent_email_masked, expires_at)
    values (p_user_id, p_token_hash, p_product_id, p_interval, coalesce(p_bank_ids, '{}'), p_pass_session, nullif(btrim(p_display_name), ''), p_parent_email_masked, now() + interval '7 days')
    returning * into v_link;

  if exists (select 1 from auth.users u where u.id = p_user_id and u.email_confirmed_at is not null)
    and not exists (select 1 from public.parent_access_passes p where p.user_id = p_user_id)
    and not exists (select 1 from public.entitlements e where e.user_id = p_user_id)
    and not exists (select 1 from public.stripe_subscriptions s where s.user_id = p_user_id)
  then
    -- One site-wide lock so the daily cap can't be overrun by parallel requests.
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('parent_access_passes:daily', 0));
    if (select count(*) from public.parent_access_passes p where p.starts_at > now() - interval '24 hours') < p_daily_pass_cap then
      -- An exam pass link opens the same banks as the subscription it resembles.
      insert into public.parent_access_passes (user_id, link_id, product_id, selected_bank_ids, expires_at)
        values (
          p_user_id, v_link.id,
          case v_link.product_id when 'exam_pass_all' then 'bundle_all' when 'exam_pass_banks' then 'bundle_custom' else v_link.product_id end,
          v_link.selected_bank_ids, now() + interval '72 hours'
        )
        returning expires_at into v_pass_expires;
    end if;
  end if;

  -- A running pass follows the newest link, so cancelling that link still ends it.
  update public.parent_access_passes set link_id = v_link.id where user_id = p_user_id and revoked_at is null;

  return query select v_link.id, v_link.expires_at, v_pass_expires, v_replaced_session;
end;
$$;

revoke all on function public.create_parent_pay_link(uuid, text, text, text, text[], text, text, integer, text) from public, anon, authenticated;
grant execute on function public.create_parent_pay_link(uuid, text, text, text, text[], text, text, integer, text) to service_role;
