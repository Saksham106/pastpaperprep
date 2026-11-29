-- "Your access ends soon" reminders: one row per (subscription, scheduled end), so each paid
-- period gets at most one email however often the daily job runs or retries.
--
-- A claim is taken before sending and stores the exact provider payload. A send whose outcome
-- is unknown (timeout, 409, 429, 5xx) keeps its claim and may be retried once, with that same
-- frozen payload and idempotency key, only while Resend still deduplicates (24 h): retries stop
-- 20 h after the first claim. Older ambiguous claims stay 'claimed' for manual reconciliation.
-- Service role only. Rows go with the account (on delete cascade).
begin;

create table if not exists public.subscription_end_reminders (
  subscription_id text not null check (subscription_id ~ '^sub_[A-Za-z0-9]{8,64}$'),
  ends_at timestamptz not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  status text not null default 'claimed' check (status in ('claimed', 'sent', 'failed')),
  attempts smallint not null default 1 check (attempts between 1 and 2),
  first_claimed_at timestamptz not null default now(),
  claimed_at timestamptz not null default now(),
  finished_at timestamptz,
  -- {to, subject, text, html}: what was handed to the provider, resent byte-for-byte on retry.
  payload jsonb not null check (
    -- coalesce: a missing key gives NULL, and a NULL check would pass.
    coalesce(jsonb_typeof(payload), '') = 'object'
    and coalesce(jsonb_typeof(payload -> 'to'), '') = 'string'
    and coalesce(jsonb_typeof(payload -> 'subject'), '') = 'string'
    and coalesce(jsonb_typeof(payload -> 'text'), '') = 'string'
    and coalesce(jsonb_typeof(payload -> 'html'), '') = 'string'
    and octet_length(payload::text) <= 65536
  ),
  primary key (subscription_id, ends_at)
);

create index if not exists subscription_end_reminders_user_idx on public.subscription_end_reminders (user_id);

alter table public.subscription_end_reminders enable row level security;
revoke all on table public.subscription_end_reminders from public, anon, authenticated, service_role;
-- The dry run reports who was already reminded; every write goes through the functions below.
grant select on table public.subscription_end_reminders to service_role;

-- Returns the payload this caller must send now: the new one for a fresh claim, or the frozen
-- original for a retry of an unknown outcome (once, 30 min to 20 h after the first claim).
-- Returns null when already sent, failed, freshly claimed by another run, or too old to retry.
create or replace function public.claim_subscription_end_reminder(p_subscription_id text, p_ends_at timestamptz, p_user_id uuid, p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payload jsonb;
begin
  if p_subscription_id is null or p_subscription_id !~ '^sub_[A-Za-z0-9]{8,64}$' or p_ends_at is null or p_user_id is null or p_payload is null then
    raise exception 'invalid reminder claim' using errcode = '22023';
  end if;

  insert into public.subscription_end_reminders (subscription_id, ends_at, user_id, payload)
  values (p_subscription_id, p_ends_at, p_user_id, p_payload)
  on conflict (subscription_id, ends_at) do nothing
  returning payload into v_payload;
  if v_payload is not null then
    return v_payload;
  end if;

  update public.subscription_end_reminders
  set attempts = attempts + 1, claimed_at = now()
  where subscription_id = p_subscription_id
    and ends_at = p_ends_at
    and user_id = p_user_id
    and status = 'claimed'
    and attempts < 2
    and claimed_at < now() - interval '30 minutes'
    and first_claimed_at > now() - interval '20 hours'
  returning payload into v_payload;
  return v_payload;
end;
$$;

-- Records a definite outcome of a claimed send. Only a row still 'claimed' changes.
create or replace function public.finish_subscription_end_reminder(p_subscription_id text, p_ends_at timestamptz, p_status text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_updated integer;
begin
  if p_status is null or p_status not in ('sent', 'failed') then
    raise exception 'invalid reminder status' using errcode = '22023';
  end if;
  update public.subscription_end_reminders
  set status = p_status, finished_at = now()
  where subscription_id = p_subscription_id and ends_at = p_ends_at and status = 'claimed';
  get diagnostics v_updated = row_count;
  return v_updated = 1;
end;
$$;

alter function public.claim_subscription_end_reminder(text, timestamptz, uuid, jsonb) owner to postgres;
alter function public.finish_subscription_end_reminder(text, timestamptz, text) owner to postgres;
revoke all on function public.claim_subscription_end_reminder(text, timestamptz, uuid, jsonb) from public, anon, authenticated;
revoke all on function public.finish_subscription_end_reminder(text, timestamptz, text) from public, anon, authenticated;
grant execute on function public.claim_subscription_end_reminder(text, timestamptz, uuid, jsonb) to service_role;
grant execute on function public.finish_subscription_end_reminder(text, timestamptz, text) to service_role;

notify pgrst, 'reload schema';
commit;
