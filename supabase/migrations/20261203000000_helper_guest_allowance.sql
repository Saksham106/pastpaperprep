-- Pepper for signed-out visitors. Each guest gets a few messages a week, counted per browser (a random cookie id) and,
-- so clearing cookies doesn't reset it, per network. Both are stored only as HMAC hashes computed by the server, never
-- as the cookie or the IP address. A site-wide daily cap bounds what guests can cost in total.

create table if not exists public.helper_guest_usage (
  key_hash text not null check (key_hash ~ '^[0-9a-f]{64}$'),
  week_start date not null,
  messages integer not null default 0 check (messages >= 0),
  updated_at timestamptz not null default now(),
  primary key (key_hash, week_start)
);

create table if not exists public.helper_guest_daily (
  usage_date date primary key,
  message_count integer not null default 0 check (message_count >= 0),
  updated_at timestamptz not null default now()
);

-- 0 turns guest messages off without a deploy.
alter table public.helper_settings add column if not exists guest_daily_limit integer not null default 500 check (guest_daily_limit >= 0);

alter table public.helper_guest_usage enable row level security;
alter table public.helper_guest_daily enable row level security;
revoke all on table public.helper_guest_usage, public.helper_guest_daily from public, anon, authenticated, service_role;

-- {"status": "ok", "left", "week_start", "usage_date"} | {"status": "limit", "reason": "guest" | "network"}
-- | {"status": "busy"} | {"status": "disabled"}. Nothing is counted unless the status is "ok".
create or replace function public.consume_helper_guest(p_guest_key text, p_network_key text, p_guest_limit integer, p_network_limit integer)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_now timestamptz := now();
  v_day date := (v_now at time zone 'utc')::date;
  v_week date := date_trunc('week', v_now at time zone 'utc')::date;
  v_enabled boolean;
  v_global_limit integer;
  v_guest integer;
  v_network integer;
  v_global integer;
begin
  if p_guest_key is null or p_network_key is null or p_guest_key !~ '^[0-9a-f]{64}$' or p_network_key !~ '^[0-9a-f]{64}$'
     or p_guest_key = p_network_key or p_guest_limit is null or p_network_limit is null
     or p_guest_limit < 1 or p_guest_limit > 1000 or p_network_limit < 1 or p_network_limit > 10000 then
    raise exception 'invalid helper guest charge' using errcode = '22023';
  end if;

  select enabled, guest_daily_limit into v_enabled, v_global_limit from public.helper_settings where id;
  if not coalesce(v_enabled, false) or coalesce(v_global_limit, 0) < 1 then
    return jsonb_build_object('status', 'disabled');
  end if;

  -- Same lock order in consume and release (guest, then network), so two writers never deadlock.
  perform pg_advisory_xact_lock(hashtextextended('helper_guest:' || p_guest_key, 0));
  perform pg_advisory_xact_lock(hashtextextended('helper_guest:' || p_network_key, 0));

  select coalesce((select messages from public.helper_guest_usage where key_hash = p_guest_key and week_start = v_week), 0) into v_guest;
  if v_guest >= p_guest_limit then
    return jsonb_build_object('status', 'limit', 'reason', 'guest');
  end if;
  select coalesce((select messages from public.helper_guest_usage where key_hash = p_network_key and week_start = v_week), 0) into v_network;
  if v_network >= p_network_limit then
    return jsonb_build_object('status', 'limit', 'reason', 'network');
  end if;

  insert into public.helper_guest_daily (usage_date, message_count, updated_at)
  values (v_day, 1, v_now)
  on conflict (usage_date) do update
  set message_count = helper_guest_daily.message_count + 1, updated_at = v_now
  where helper_guest_daily.message_count + 1 <= v_global_limit
  returning message_count into v_global;
  if v_global is null then
    return jsonb_build_object('status', 'busy');
  end if;

  insert into public.helper_guest_usage (key_hash, week_start, messages, updated_at)
  values (p_guest_key, v_week, 1, v_now), (p_network_key, v_week, 1, v_now)
  on conflict (key_hash, week_start) do update
  set messages = helper_guest_usage.messages + 1, updated_at = v_now;

  return jsonb_build_object('status', 'ok', 'left', p_guest_limit - v_guest - 1, 'week_start', v_week, 'usage_date', v_day);
end;
$$;

-- Gives back a message whose reply never reached the guest: to the week and day it was taken from, never below zero.
create or replace function public.release_helper_guest(p_guest_key text, p_network_key text, p_week_start date, p_usage_date date)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if p_guest_key is null or p_network_key is null or p_guest_key !~ '^[0-9a-f]{64}$' or p_network_key !~ '^[0-9a-f]{64}$'
     or p_week_start is null or p_usage_date is null then
    raise exception 'invalid helper guest release' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('helper_guest:' || p_guest_key, 0));
  perform pg_advisory_xact_lock(hashtextextended('helper_guest:' || p_network_key, 0));
  update public.helper_guest_usage set messages = greatest(messages - 1, 0), updated_at = now()
    where key_hash in (p_guest_key, p_network_key) and week_start = p_week_start;
  update public.helper_guest_daily set message_count = greatest(message_count - 1, 0), updated_at = now()
    where usage_date = p_usage_date;
end;
$$;

revoke all on function public.consume_helper_guest(text, text, integer, integer) from public, anon, authenticated;
revoke all on function public.release_helper_guest(text, text, date, date) from public, anon, authenticated;
grant execute on function public.consume_helper_guest(text, text, integer, integer) to service_role;
grant execute on function public.release_helper_guest(text, text, date, date) to service_role;
