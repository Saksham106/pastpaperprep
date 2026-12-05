-- Parents: a pay link a student sends to a parent, a one-off 3-day practice pass while they wait,
-- and an opt-in weekly progress email the parent confirms. Server-only tables (service role through
-- API routes); a student can read only their own pass, so the access layer can merge it.
begin;

-- 1. Pay links. The raw token is only ever in the URL; we keep its SHA-256.
create table if not exists public.parent_pay_links (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  product_id text not null check (product_id ~ '^(bank_[a-z0-9_]{1,60}|bundle_custom|bundle_all)$'),
  billing_interval text not null check (billing_interval in ('monthly', 'annual')),
  selected_bank_ids text[] not null default '{}' check (cardinality(selected_bank_ids) <= 5),
  -- What the parent sees ("Alex"); never the student's email.
  display_name text check (display_name is null or char_length(display_name) between 1 and 40),
  -- Shown back to the student ("pa•••@gmail.com"). The full parent address is never stored.
  parent_email_masked text check (parent_email_masked is null or char_length(parent_email_masked) <= 80),
  emails_sent smallint not null default 0 check (emails_sent between 0 and 3),
  status text not null default 'open' check (status in ('open', 'paid', 'cancelled', 'expired')),
  checkout_session_id text check (checkout_session_id is null or checkout_session_id ~ '^cs_(test|live)_[A-Za-z0-9]{1,200}$'),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  closed_at timestamptz,
  -- Set once Stripe confirms the link's Checkout Session can no longer be paid (expired or complete).
  -- A closed link with a session and no timestamp is retried until Stripe confirms.
  checkout_closed_at timestamptz,
  constraint parent_pay_links_expiry check (expires_at > created_at and expires_at <= created_at + interval '8 days')
);
create unique index if not exists parent_pay_links_one_open on public.parent_pay_links (user_id) where status = 'open';
create index if not exists parent_pay_links_user_created on public.parent_pay_links (user_id, created_at desc);

-- 2. The 3-day practice pass: one row per account, ever (the primary key is the rule).
create table if not exists public.parent_access_passes (
  user_id uuid primary key references auth.users (id) on delete cascade,
  link_id uuid references public.parent_pay_links (id) on delete set null,
  product_id text not null check (product_id ~ '^(bank_[a-z0-9_]{1,60}|bundle_custom|bundle_all)$'),
  selected_bank_ids text[] not null default '{}' check (cardinality(selected_bank_ids) <= 5),
  starts_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  constraint parent_access_passes_length check (expires_at > starts_at and expires_at <= starts_at + interval '72 hours')
);
create index if not exists parent_access_passes_starts on public.parent_access_passes (starts_at);

-- 3. Weekly parent updates: one parent address per student.
create table if not exists public.parent_updates (
  user_id uuid primary key references auth.users (id) on delete cascade,
  parent_email text not null check (char_length(parent_email) between 3 and 254 and parent_email ~ '^[^\s@]+@[^\s@]+\.[^\s@]+$'),
  display_name text not null check (char_length(display_name) between 1 and 40),
  time_zone text not null default 'UTC' check (char_length(time_zone) between 1 and 64),
  status text not null check (status in ('pending', 'active', 'paused', 'stopped')),
  -- Hash of the one-time confirm token; cleared once confirmed.
  confirm_token_hash text unique check (confirm_token_hash is null or confirm_token_hash ~ '^[0-9a-f]{64}$'),
  -- Kept in the clear: it goes in every weekly email's unsubscribe link and can only stop the email.
  unsubscribe_token text not null unique check (unsubscribe_token ~ '^[A-Za-z0-9_-]{32,64}$'),
  confirm_sends smallint not null default 0 check (confirm_sends between 0 and 3),
  confirm_window_start timestamptz,
  requested_at timestamptz not null default now(),
  confirmed_at timestamptz,
  stopped_at timestamptz,
  stopped_by text check (stopped_by is null or stopped_by in ('student', 'parent', 'system')),
  empty_weeks smallint not null default 0 check (empty_weeks between 0 and 52),
  -- The week empty_weeks last counted, so the two Monday runs never count one quiet week twice.
  quiet_week date,
  updated_at timestamptz not null default now()
);
create index if not exists parent_updates_active on public.parent_updates (status) where status = 'active';

-- One claim per student and week, so overlapping runs or retries never send twice.
create table if not exists public.parent_update_sends (
  user_id uuid not null references public.parent_updates (user_id) on delete cascade,
  week_start date not null,
  -- The exact email first claimed; a retry resends it unchanged under the same idempotency key.
  payload jsonb not null,
  status text not null default 'sending' check (status in ('sending', 'sent', 'failed')),
  claimed_at timestamptz not null default now(),
  finished_at timestamptz,
  primary key (user_id, week_start)
);

-- Parents who unsubscribed, by SHA-256 of the lower-cased address (the address itself isn't kept here).
-- Separate from parent_updates, so a student changing or stopping the address can't erase it, and global,
-- so no account can ask that address again.
create table if not exists public.parent_update_optouts (
  email_hash text primary key check (email_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now()
);

-- Every unsubscribe token ever issued, with its address hash, so a link in an older email still works
-- after the student switches to another address.
create table if not exists public.parent_update_unsubscribe_tokens (
  token text primary key check (token ~ '^[A-Za-z0-9_-]{32,64}$'),
  email_hash text not null check (email_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now()
);

create or replace function public.parent_email_hash(p_email text)
returns text
language sql
immutable
set search_path = ''
as $$ select pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(pg_catalog.lower(pg_catalog.btrim(p_email)), 'UTF8')), 'hex') $$;

alter table public.parent_update_optouts enable row level security;
alter table public.parent_update_unsubscribe_tokens enable row level security;
revoke all on table public.parent_update_optouts, public.parent_update_unsubscribe_tokens from public, anon, authenticated, service_role;

alter table public.parent_pay_links enable row level security;
alter table public.parent_access_passes enable row level security;
alter table public.parent_updates enable row level security;
alter table public.parent_update_sends enable row level security;

revoke all on table public.parent_pay_links, public.parent_access_passes, public.parent_updates, public.parent_update_sends
  from public, anon, authenticated, service_role;
grant select, update on table public.parent_pay_links to service_role;
grant select on table public.parent_access_passes to service_role, authenticated;
grant select, update, delete on table public.parent_updates to service_role;
grant select, insert, update on table public.parent_update_sends to service_role;

drop policy if exists "Parent passes are readable by their owner" on public.parent_access_passes;
create policy "Parent passes are readable by their owner"
on public.parent_access_passes for select
to authenticated
using ((select auth.uid()) = user_id);

-- Creates a link (closing any open one) and, when the account qualifies, the one-off pass.
-- Pass rules: confirmed email, no entitlement row or Stripe subscription ever, no earlier pass,
-- and at most p_daily_pass_cap passes started across the site in the last 24 hours.
create or replace function public.create_parent_pay_link(
  p_user_id uuid,
  p_token_hash text,
  p_product_id text,
  p_interval text,
  p_bank_ids text[],
  p_display_name text,
  p_parent_email_masked text,
  p_daily_pass_cap integer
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

  insert into public.parent_pay_links (user_id, token_hash, product_id, billing_interval, selected_bank_ids, display_name, parent_email_masked, expires_at)
    values (p_user_id, p_token_hash, p_product_id, p_interval, coalesce(p_bank_ids, '{}'), nullif(btrim(p_display_name), ''), p_parent_email_masked, now() + interval '7 days')
    returning * into v_link;

  if exists (select 1 from auth.users u where u.id = p_user_id and u.email_confirmed_at is not null)
    and not exists (select 1 from public.parent_access_passes p where p.user_id = p_user_id)
    and not exists (select 1 from public.entitlements e where e.user_id = p_user_id)
    and not exists (select 1 from public.stripe_subscriptions s where s.user_id = p_user_id)
  then
    -- One site-wide lock so the daily cap can't be overrun by parallel requests.
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('parent_access_passes:daily', 0));
    if (select count(*) from public.parent_access_passes p where p.starts_at > now() - interval '24 hours') < p_daily_pass_cap then
      insert into public.parent_access_passes (user_id, link_id, product_id, selected_bank_ids, expires_at)
        values (p_user_id, v_link.id, v_link.product_id, v_link.selected_bank_ids, now() + interval '72 hours')
        returning expires_at into v_pass_expires;
    end if;
  end if;

  -- A running pass follows the newest link, so cancelling that link still ends it.
  update public.parent_access_passes set link_id = v_link.id where user_id = p_user_id and revoked_at is null;

  return query select v_link.id, v_link.expires_at, v_pass_expires, v_replaced_session;
end;
$$;

-- Counts one link email against the student's 3-per-7-days allowance. False: over the limit or the link isn't open.
create or replace function public.claim_parent_pay_email(p_user_id uuid, p_link_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_rows integer;
begin
  if coalesce(auth.role(), '') <> 'service_role' then raise exception 'server-only function' using errcode = '42501'; end if;
  if p_user_id is null or p_link_id is null then raise exception 'invalid parent pay email' using errcode = '22023'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user_id::text, 0));
  if (select coalesce(sum(l.emails_sent), 0) from public.parent_pay_links l
      where l.user_id = p_user_id and l.created_at > now() - interval '7 days') >= 3 then
    return false;
  end if;
  update public.parent_pay_links set emails_sent = emails_sent + 1
    where id = p_link_id and user_id = p_user_id and status = 'open' and expires_at > now() and emails_sent < 3;
  get diagnostics v_rows = row_count;
  return v_rows = 1;
end;
$$;

-- The student cancels their open link; their pass ends with it. Returns the link's Checkout Session
-- (if any) so the caller can expire it in Stripe.
create or replace function public.cancel_parent_pay_link(p_user_id uuid)
returns table (cancelled boolean, checkout_session_id text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_link_id uuid;
  v_session text;
begin
  if coalesce(auth.role(), '') <> 'service_role' then raise exception 'server-only function' using errcode = '42501'; end if;
  if p_user_id is null then raise exception 'invalid parent pay link' using errcode = '22023'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user_id::text, 0));
  update public.parent_pay_links set status = 'cancelled', closed_at = now()
    where user_id = p_user_id and status = 'open'
    returning id, parent_pay_links.checkout_session_id into v_link_id, v_session;
  if v_link_id is null then return query select false, null::text; return; end if;
  update public.parent_access_passes set revoked_at = now()
    where user_id = p_user_id and revoked_at is null;
  return query select true, v_session;
end;
$$;

-- Starts (or restarts, for a new address) a pending request and counts one confirmation email.
-- Returns 'ok', 'limit' (3 confirmation emails in 7 days), 'already_active' (same address, already on)
-- or 'parent_stopped' (that parent unsubscribed; only a different address can be asked).
create or replace function public.request_parent_updates(
  p_user_id uuid,
  p_parent_email text,
  p_display_name text,
  p_time_zone text,
  p_confirm_token_hash text,
  p_unsubscribe_token text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.parent_updates;
  v_sends smallint := 0;
  v_window timestamptz := now();
begin
  if coalesce(auth.role(), '') <> 'service_role' then raise exception 'server-only function' using errcode = '42501'; end if;
  if p_user_id is null or p_parent_email is null or p_confirm_token_hash is null or p_unsubscribe_token is null then
    raise exception 'invalid parent update request' using errcode = '22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user_id::text, 0));
  if exists (select 1 from public.parent_update_optouts o where o.email_hash = public.parent_email_hash(p_parent_email)) then
    return 'parent_stopped';
  end if;
  select * into v_row from public.parent_updates where user_id = p_user_id for update;
  if found then
    if v_row.status = 'active' and lower(v_row.parent_email) = lower(p_parent_email) then return 'already_active'; end if;
    if v_row.confirm_window_start is not null and v_row.confirm_window_start > now() - interval '7 days' then
      v_sends := v_row.confirm_sends;
      v_window := v_row.confirm_window_start;
    end if;
    if v_sends >= 3 then return 'limit'; end if;
    update public.parent_updates set
      parent_email = p_parent_email, display_name = p_display_name, time_zone = p_time_zone,
      status = 'pending', confirm_token_hash = p_confirm_token_hash, unsubscribe_token = p_unsubscribe_token,
      confirm_sends = v_sends + 1, confirm_window_start = v_window, requested_at = now(),
      confirmed_at = null, stopped_at = null, stopped_by = null, empty_weeks = 0, updated_at = now()
    where user_id = p_user_id;
  else
    insert into public.parent_updates (user_id, parent_email, display_name, time_zone, status, confirm_token_hash, unsubscribe_token, confirm_sends, confirm_window_start)
      values (p_user_id, p_parent_email, p_display_name, p_time_zone, 'pending', p_confirm_token_hash, p_unsubscribe_token, 1, now());
  end if;
  insert into public.parent_update_unsubscribe_tokens (token, email_hash) values (p_unsubscribe_token, public.parent_email_hash(p_parent_email));
  return 'ok';
end;
$$;

-- The parent's confirm button. A request older than 7 days, or already used, confirms nothing.
create or replace function public.confirm_parent_updates(p_confirm_token_hash text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_rows integer;
begin
  if coalesce(auth.role(), '') <> 'service_role' then raise exception 'server-only function' using errcode = '42501'; end if;
  if p_confirm_token_hash is null then return false; end if;
  update public.parent_updates set status = 'active', confirmed_at = now(), confirm_token_hash = null, updated_at = now()
    where confirm_token_hash = p_confirm_token_hash and status = 'pending' and requested_at > now() - interval '7 days'
      and not exists (select 1 from public.parent_update_optouts o where o.email_hash = public.parent_email_hash(parent_email));
  get diagnostics v_rows = row_count;
  return v_rows = 1;
end;
$$;

-- The parent's unsubscribe (footer link or one-click). Records the opt-out for that address and stops every
-- row that sends to it. True when the token is known; callers answer the same way either way.
create or replace function public.stop_parent_updates_by_parent(p_unsubscribe_token text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hash text;
begin
  if coalesce(auth.role(), '') <> 'service_role' then raise exception 'server-only function' using errcode = '42501'; end if;
  select t.email_hash into v_hash from public.parent_update_unsubscribe_tokens t where t.token = p_unsubscribe_token;
  if v_hash is null then return false; end if;
  insert into public.parent_update_optouts (email_hash) values (v_hash) on conflict (email_hash) do nothing;
  update public.parent_updates set status = 'stopped', stopped_by = 'parent', stopped_at = now(), confirm_token_hash = null, updated_at = now()
    where public.parent_email_hash(parent_email) = v_hash and status <> 'stopped';
  return true;
end;
$$;

-- Checked right before each weekly send: still on, still this address, and the parent hasn't opted out.
create or replace function public.parent_update_still_wanted(p_user_id uuid, p_parent_email text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if coalesce(auth.role(), '') <> 'service_role' then raise exception 'server-only function' using errcode = '42501'; end if;
  return exists (
    select 1 from public.parent_updates u
    where u.user_id = p_user_id and u.status = 'active' and pg_catalog.lower(u.parent_email) = pg_catalog.lower(p_parent_email)
  ) and not exists (
    select 1 from public.parent_update_optouts o where o.email_hash = public.parent_email_hash(p_parent_email)
  );
end;
$$;

-- The confirmation email definitely failed: end the request and give the student their attempt back.
create or replace function public.fail_parent_update_confirm(p_user_id uuid, p_confirm_token_hash text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_rows integer;
begin
  if coalesce(auth.role(), '') <> 'service_role' then raise exception 'server-only function' using errcode = '42501'; end if;
  if p_user_id is null or p_confirm_token_hash is null then return false; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user_id::text, 0));
  update public.parent_updates set status = 'stopped', stopped_by = 'system', stopped_at = now(), confirm_token_hash = null,
      confirm_sends = greatest(confirm_sends - 1, 0), updated_at = now()
    where user_id = p_user_id and confirm_token_hash = p_confirm_token_hash and status = 'pending';
  get diagnostics v_rows = row_count;
  return v_rows = 1;
end;
$$;

revoke all on function public.create_parent_pay_link(uuid, text, text, text, text[], text, text, integer) from public, anon, authenticated;
revoke all on function public.claim_parent_pay_email(uuid, uuid) from public, anon, authenticated;
revoke all on function public.cancel_parent_pay_link(uuid) from public, anon, authenticated;
revoke all on function public.request_parent_updates(uuid, text, text, text, text, text) from public, anon, authenticated;
revoke all on function public.confirm_parent_updates(text) from public, anon, authenticated;
grant execute on function public.create_parent_pay_link(uuid, text, text, text, text[], text, text, integer) to service_role;
grant execute on function public.claim_parent_pay_email(uuid, uuid) to service_role;
grant execute on function public.cancel_parent_pay_link(uuid) to service_role;
grant execute on function public.request_parent_updates(uuid, text, text, text, text, text) to service_role;
grant execute on function public.confirm_parent_updates(text) to service_role;
revoke all on function public.parent_email_hash(text) from public, anon, authenticated;
revoke all on function public.stop_parent_updates_by_parent(text) from public, anon, authenticated;
revoke all on function public.parent_update_still_wanted(uuid, text) from public, anon, authenticated;
revoke all on function public.fail_parent_update_confirm(uuid, text) from public, anon, authenticated;
grant execute on function public.parent_email_hash(text) to service_role;
grant execute on function public.stop_parent_updates_by_parent(text) to service_role;
grant execute on function public.parent_update_still_wanted(uuid, text) to service_role;
grant execute on function public.fail_parent_update_confirm(uuid, text) to service_role;

commit;
