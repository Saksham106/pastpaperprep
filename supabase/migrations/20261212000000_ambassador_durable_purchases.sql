-- Ambassador hub: referral purchase points and the friend discount now read a durable first-purchase record.
-- Entitlement rows are rewritten on every renewal (starts_at) and touched later (updated_at), and a Stripe row can be
-- replaced by a preserved manual grant, so reading them live let a renewal erase earned points, a later update grant
-- them, and a past customer look like a first-time buyer.

create table public.stripe_first_purchases (
  user_id uuid primary key references auth.users(id) on delete cascade,
  first_paid_at timestamptz not null,
  -- Set when every Stripe entitlement ended inside the 14-day refund window; cleared if they buy again inside it.
  lost_at timestamptz check (lost_at is null or lost_at >= first_paid_at)
);
alter table public.stripe_first_purchases enable row level security;
revoke all on table public.stripe_first_purchases from public, anon, authenticated, service_role;

-- Backfill from current rows (created_at is never rewritten by renewals).
insert into public.stripe_first_purchases (user_id, first_paid_at, lost_at)
select e.user_id, min(e.created_at),
  case when bool_or(e.status in ('active', 'trialing')) then null
       when max(e.updated_at) < min(e.created_at) + interval '14 days' then greatest(max(e.updated_at), min(e.created_at)) end
from public.entitlements e
where e.source = 'stripe'
group by e.user_id
on conflict (user_id) do nothing;

create or replace function public.record_stripe_first_purchase()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.source is distinct from 'stripe' then return null; end if;
  if new.status in ('active', 'trialing') then
    insert into public.stripe_first_purchases as f (user_id, first_paid_at) values (new.user_id, now())
    on conflict (user_id) do update set lost_at = null
      where f.lost_at is not null and now() < f.first_paid_at + interval '14 days';
  elsif not exists (
    select 1 from public.entitlements e where e.user_id = new.user_id and e.source = 'stripe' and e.status in ('active', 'trialing')
  ) then
    update public.stripe_first_purchases f set lost_at = now()
    where f.user_id = new.user_id and f.lost_at is null and now() < f.first_paid_at + interval '14 days';
  end if;
  return null;
exception when others then
  -- Never block an entitlement write over a referral record.
  raise warning 'record_stripe_first_purchase skipped: %', sqlerrm;
  return null;
end;
$$;
revoke all on function public.record_stripe_first_purchase() from public, anon, authenticated, service_role;

create trigger entitlements_record_first_purchase
  after insert or update of status, source on public.entitlements
  for each row execute function public.record_stripe_first_purchase();

create or replace function public.ambassador_point_events(p_user_id uuid)
returns table (kind text, points integer, happened_at timestamptz)
language sql stable security definer set search_path = '' as $$
  with refs as (
    select a.user_id from public.customer_referral_attributions a where a.referrer_user_id = p_user_id
  ),
  practised as (
    -- When a friend revealed their 10th different question.
    select r.user_id, (
      select q.first_at from (
        select min(t.created_at) as first_at from public.attempts t where t.user_id = r.user_id
        group by t.bank_slug, t.question_id
      ) q order by q.first_at offset 9 limit 1
    ) as at
    from refs r
  ),
  bought as (
    -- A friend's first Stripe purchase, recorded once when it happened; it counts unless it ended inside the
    -- 14-day refund window. Renewals and later entitlement updates can't move or erase it.
    select f.user_id, f.first_paid_at
    from refs r join public.stripe_first_purchases f on f.user_id = r.user_id
    where f.lost_at is null
  )
  select * from (
    select 'friend_practised'::text, 1, p.at from practised p where p.at is not null
    union all
    select 'friend_bought', 10, b.first_paid_at + interval '14 days' from bought b
      where b.first_paid_at <= now() - interval '14 days'
    union all
    select l.activity, l.points, l.awarded_at from public.ambassador_points l where l.user_id = p_user_id
  ) events (kind, points, happened_at)
  order by happened_at desc
$$;

create or replace function public.ambassador_friend_discount_eligible(p_user_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.customer_referral_attributions a
    where a.user_id = p_user_id and public.is_accepted_ambassador(a.referrer_user_id)
  ) and not exists (select 1 from public.entitlements e where e.user_id = p_user_id and e.source = 'stripe')
    and not exists (select 1 from public.stripe_first_purchases f where f.user_id = p_user_id)
$$;
