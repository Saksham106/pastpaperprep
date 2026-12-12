-- Ambassador hub (/ambassador/hub): points, levels, missions and referral results for accepted ambassadors.
--
-- * Mission content (thread links, post ideas, tips) lives in public.ambassador_hub_items, not in the repo, which is
--   public. The team edits it in SQL (docs/ambassador-program.md).
-- * Points come from two places: referral events computed live from real data (a referred friend practised 10
--   questions = 1, bought a plan and kept it past the 14-day refund window = 10) and a reviewed ledger for everything
--   else. Ambassadors never write points: they send claims ("I did this"), which the team approves into the ledger.
-- * Ambassadors can claim a short vanity referral code ("maya") that /invite/<code> resolves to their existing
--   customer referral link, so attribution, rewards and checkout keep using the canonical c_… code.
-- * Referral results are counts only. Nothing here returns a referred friend's identity.
--
-- Every student-facing function derives the account from the JWT (auth.uid()) and requires an accepted application.
begin;

-- ---------- mission content (team-edited) ----------
create table public.ambassador_hub_items (
  id uuid primary key default gen_random_uuid(),
  section text not null check (section in ('friends', 'reddit', 'social', 'school', 'feedback')),
  kind text not null check (kind in ('thread', 'post_idea', 'tip', 'community')),
  title text not null check (char_length(title) between 1 and 200),
  body text check (body is null or char_length(body) <= 2000),
  url text check (url is null or (char_length(url) <= 500 and url ~ '^https://')),
  -- Only shown to ambassadors on this course (the application's board); null = everyone.
  board text check (board is null or board in ('igcse', 'ib', 'a_level', 'cbse', 'other')),
  sort smallint not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- ---------- "I did this" claims (ambassador-written, team-reviewed) ----------
create table public.ambassador_claims (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  activity text not null check (activity in (
    'reddit_reply', 'reddit_post', 'social_post', 'feedback', 'teacher_intro', 'school_partnership', 'subject_pick'
  )),
  item_id uuid references public.ambassador_hub_items(id) on delete set null,
  link text check (link is null or (char_length(link) <= 500 and link ~ '^https://')),
  note text check (note is null or char_length(note) <= 500),
  status text not null default 'pending' check (status in ('pending', 'approved', 'declined')),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);
create index ambassador_claims_user_idx on public.ambassador_claims (user_id, created_at desc);
-- One live claim per mission item (a declined one can be sent again).
create unique index ambassador_claims_item_once on public.ambassador_claims (user_id, item_id)
  where item_id is not null and status <> 'declined';

-- ---------- points ledger (team-written) ----------
-- Referral points are not stored here: they are computed from attributions, attempts and entitlements.
create table public.ambassador_points (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  activity text not null check (activity in (
    'reddit_reply', 'reddit_post', 'social_post', 'feedback', 'idea_shipped', 'teacher_call',
    'school_partnership', 'check_in', 'bonus', 'correction'
  )),
  points integer not null check (points <> 0 and points between -500 and 500),
  note text check (note is null or char_length(note) <= 300),
  claim_id bigint unique references public.ambassador_claims(id) on delete set null,
  awarded_at timestamptz not null default now()
);
create index ambassador_points_user_idx on public.ambassador_points (user_id, awarded_at desc);

-- ---------- vanity referral codes ----------
create table public.ambassador_referral_codes (
  -- Lowercase, starts with a letter, 3–20 characters, single hyphens inside. Can never look like a c_… customer code.
  code text primary key check (code ~ '^[a-z][a-z0-9]*(-[a-z0-9]+)*$' and char_length(code) between 3 and 20),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.ambassador_hub_items enable row level security;
alter table public.ambassador_claims enable row level security;
alter table public.ambassador_points enable row level security;
alter table public.ambassador_referral_codes enable row level security;
revoke all on public.ambassador_hub_items, public.ambassador_claims, public.ambassador_points, public.ambassador_referral_codes
  from public, anon, authenticated, service_role;
-- No client policies: students go through the functions below; the team works in the SQL editor.

-- ---------- helpers ----------
create or replace function public.is_accepted_ambassador(p_user_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.ambassador_applications where user_id = p_user_id and status = 'accepted')
$$;

-- Every point event for one ambassador, newest first: live referral events plus the reviewed ledger.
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
    -- A Stripe purchase that was still live 14 days after it started (past the refund window).
    select r.user_id, min(e.starts_at) as first_paid_at,
      bool_or(e.status in ('active', 'trialing') or e.updated_at >= e.starts_at + interval '14 days') as kept
    from refs r join public.entitlements e on e.user_id = r.user_id and e.source = 'stripe'
    group by r.user_id
  )
  select * from (
    select 'friend_practised'::text, 1, p.at from practised p where p.at is not null
    union all
    select 'friend_bought', 10, b.first_paid_at + interval '14 days' from bought b
      where b.kept and b.first_paid_at <= now() - interval '14 days'
    union all
    select l.activity, l.points, l.awarded_at from public.ambassador_points l where l.user_id = p_user_id
  ) events (kind, points, happened_at)
  order by happened_at desc
$$;

-- ---------- the hub (one call per page load) ----------
create or replace function public.my_ambassador_hub()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_app public.ambassador_applications%rowtype;
  v_month timestamptz := date_trunc('month', now() at time zone 'utc') at time zone 'utc';
begin
  if v_user is null then return null; end if;
  select * into v_app from public.ambassador_applications where user_id = v_user and status = 'accepted';
  if not found then return null; end if;
  return jsonb_build_object(
    'name', v_app.full_name,
    'country', v_app.country,
    'board', v_app.board,
    'accepted_at', v_app.reviewed_at,
    'link_code', (select code from public.customer_referral_links where user_id = v_user),
    'vanity_code', (select code from public.ambassador_referral_codes where user_id = v_user),
    'signed_up', (select count(*) from public.customer_referral_attributions where referrer_user_id = v_user),
    'practising', (select count(*) from public.ambassador_point_events(v_user) e where e.kind = 'friend_practised'),
    'bought', (
      select count(distinct a.user_id) from public.customer_referral_attributions a
      join public.entitlements e on e.user_id = a.user_id and e.source = 'stripe'
      where a.referrer_user_id = v_user
    ),
    'points_total', (select coalesce(sum(e.points), 0) from public.ambassador_point_events(v_user) e),
    'points_month', (select coalesce(sum(e.points), 0) from public.ambassador_point_events(v_user) e where e.happened_at >= v_month),
    'recent', coalesce((
      select jsonb_agg(jsonb_build_object('kind', e.kind, 'points', e.points, 'at', e.happened_at))
      from (select * from public.ambassador_point_events(v_user) limit 6) e
    ), '[]'::jsonb),
    'items', coalesce((
      select jsonb_agg(jsonb_build_object('id', i.id, 'section', i.section, 'kind', i.kind, 'title', i.title, 'body', i.body, 'url', i.url)
        order by i.section, i.sort, i.created_at)
      from public.ambassador_hub_items i
      where i.active and (i.board is null or i.board = v_app.board)
    ), '[]'::jsonb),
    'claims', coalesce((
      select jsonb_agg(jsonb_build_object('id', c.id, 'activity', c.activity, 'item_id', c.item_id, 'note', c.note, 'status', c.status, 'created_at', c.created_at)
        order by c.created_at desc)
      from (select * from public.ambassador_claims where user_id = v_user order by created_at desc limit 60) c
    ), '[]'::jsonb)
  );
end;
$$;

-- ---------- claims ----------
create or replace function public.submit_ambassador_claim(p_activity text, p_item_id uuid, p_link text, p_note text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_link text := nullif(btrim(coalesce(p_link, '')), '');
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if v_user is null or not public.is_accepted_ambassador(v_user) then return 'not_ambassador'; end if;
  if p_activity is null or p_activity not in ('reddit_reply', 'reddit_post', 'social_post', 'feedback', 'teacher_intro', 'school_partnership', 'subject_pick')
    or (v_link is not null and (char_length(v_link) > 500 or v_link !~ '^https://'))
    or (v_note is not null and char_length(v_note) > 500)
    or (p_activity = 'subject_pick' and v_note is null) then
    return 'invalid';
  end if;
  if p_item_id is not null and not exists (select 1 from public.ambassador_hub_items where id = p_item_id and active) then
    return 'invalid';
  end if;
  -- Serialise one ambassador's claims so the pending cap can't be raced.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('ambassador_claims:' || v_user::text, 0));
  if (select count(*) from public.ambassador_claims where user_id = v_user and status = 'pending') >= 30 then
    return 'too_many';
  end if;
  insert into public.ambassador_claims (user_id, activity, item_id, link, note)
  values (v_user, p_activity, p_item_id, v_link, v_note)
  on conflict do nothing;
  return case when found then 'sent' else 'already_sent' end;
end;
$$;

-- Undo a claim the team hasn't reviewed yet.
create or replace function public.withdraw_ambassador_claim(p_claim_id bigint)
returns boolean language sql security definer set search_path = '' as $$
  with gone as (
    delete from public.ambassador_claims where id = p_claim_id and user_id = auth.uid() and status = 'pending' returning 1
  ) select exists (select 1 from gone)
$$;

-- Team: approve or decline a pending claim. Approving a points claim needs points (> 0) and writes the ledger row in
-- the same statement; a subject pick is approved without points (grant the subject with the runbook's guarded grant).
create or replace function public.review_ambassador_claim(p_claim_id bigint, p_approve boolean, p_points integer default null, p_note text default null)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_claim public.ambassador_claims%rowtype;
begin
  select * into v_claim from public.ambassador_claims where id = p_claim_id for update;
  if not found then return 'missing'; end if;
  if v_claim.status <> 'pending' then return 'already_reviewed'; end if;
  if p_approve is not true then
    update public.ambassador_claims set status = 'declined', reviewed_at = now() where id = p_claim_id;
    return 'declined';
  end if;
  if v_claim.activity <> 'subject_pick' then
    if p_points is null or p_points <= 0 then raise exception 'approving a points claim needs points > 0'; end if;
    insert into public.ambassador_points (user_id, activity, points, note, claim_id)
    values (v_claim.user_id, case v_claim.activity when 'teacher_intro' then 'teacher_call' else v_claim.activity end, p_points, p_note, v_claim.id);
  end if;
  update public.ambassador_claims set status = 'approved', reviewed_at = now() where id = p_claim_id;
  return 'approved';
end;
$$;

-- ---------- vanity codes ----------
create or replace function public.claim_ambassador_code(p_code text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_code text := lower(btrim(coalesce(p_code, '')));
  v_owner uuid;
begin
  if v_user is null or not public.is_accepted_ambassador(v_user) then return 'not_ambassador'; end if;
  if v_code !~ '^[a-z][a-z0-9]*(-[a-z0-9]+)*$' or char_length(v_code) not between 3 and 20 then return 'invalid'; end if;
  if v_code = any (array[
    'admin', 'api', 'app', 'ambassador', 'ambassadors', 'account', 'billing', 'checkout', 'dashboard', 'free', 'help',
    'hello', 'invite', 'login', 'official', 'pastpaperprep', 'ppp', 'pricing', 'promo', 'referral', 'sale', 'signup',
    'staff', 'support', 'team', 'test', 'discount', 'coupon', 'cambridge', 'ib', 'igcse', 'cbse', 'caie', 'ibo'
  ]) then return 'reserved'; end if;
  if exists (select 1 from public.referral_partners where lower(code) = v_code) then return 'taken'; end if;
  if not exists (select 1 from public.customer_referral_links where user_id = v_user) then return 'no_link'; end if;
  select user_id into v_owner from public.ambassador_referral_codes where code = v_code;
  if v_owner = v_user then return 'ok'; end if;
  if v_owner is not null then return 'taken'; end if;
  begin
    insert into public.ambassador_referral_codes (code, user_id) values (v_code, v_user)
    on conflict (user_id) do update set code = excluded.code, created_at = now();
  exception when unique_violation then
    return 'taken';
  end;
  return 'ok';
end;
$$;

-- /invite/<code>: a vanity code → the owner's canonical customer code, while they are still an accepted ambassador.
create or replace function public.resolve_ambassador_code(p_code text)
returns text language sql stable security definer set search_path = '' as $$
  select l.code from public.ambassador_referral_codes v
  join public.customer_referral_links l on l.user_id = v.user_id
  where v.code = lower(btrim(p_code)) and public.is_accepted_ambassador(v.user_id)
$$;

-- Checkout: a first purchase by a friend an accepted ambassador referred (their friend discount).
create or replace function public.ambassador_friend_discount_eligible(p_user_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.customer_referral_attributions a
    where a.user_id = p_user_id and public.is_accepted_ambassador(a.referrer_user_id)
  ) and not exists (select 1 from public.entitlements e where e.user_id = p_user_id and e.source = 'stripe')
$$;

revoke all on function public.is_accepted_ambassador(uuid) from public, anon, authenticated, service_role;
revoke all on function public.ambassador_point_events(uuid) from public, anon, authenticated, service_role;
revoke all on function public.my_ambassador_hub() from public, anon, authenticated, service_role;
revoke all on function public.submit_ambassador_claim(text, uuid, text, text) from public, anon, authenticated, service_role;
revoke all on function public.withdraw_ambassador_claim(bigint) from public, anon, authenticated, service_role;
revoke all on function public.review_ambassador_claim(bigint, boolean, integer, text) from public, anon, authenticated, service_role;
revoke all on function public.claim_ambassador_code(text) from public, anon, authenticated, service_role;
revoke all on function public.resolve_ambassador_code(text) from public, anon, authenticated, service_role;
revoke all on function public.ambassador_friend_discount_eligible(uuid) from public, anon, authenticated, service_role;

grant execute on function public.my_ambassador_hub() to authenticated;
grant execute on function public.submit_ambassador_claim(text, uuid, text, text) to authenticated;
grant execute on function public.withdraw_ambassador_claim(bigint) to authenticated;
grant execute on function public.claim_ambassador_code(text) to authenticated;
grant execute on function public.resolve_ambassador_code(text) to service_role;
grant execute on function public.ambassador_friend_discount_eligible(uuid) to service_role;
-- review_ambassador_claim: SQL editor only (postgres).

commit;
