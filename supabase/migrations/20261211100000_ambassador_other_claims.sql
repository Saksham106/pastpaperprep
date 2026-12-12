-- Ambassador hub: "your own idea" claims. The missions are examples; an ambassador can do anything else that spreads
-- the word, describe it (note required, link optional), and the team rewards it as a bonus.
alter table public.ambassador_claims drop constraint ambassador_claims_activity_check;
alter table public.ambassador_claims add constraint ambassador_claims_activity_check check (activity in (
  'reddit_reply', 'reddit_post', 'social_post', 'feedback', 'teacher_intro', 'school_partnership', 'subject_pick', 'other'
));

create or replace function public.submit_ambassador_claim(p_activity text, p_item_id uuid, p_link text, p_note text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_link text := nullif(btrim(coalesce(p_link, '')), '');
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if v_user is null or not public.is_accepted_ambassador(v_user) then return 'not_ambassador'; end if;
  if p_activity is null or p_activity not in ('reddit_reply', 'reddit_post', 'social_post', 'feedback', 'teacher_intro', 'school_partnership', 'subject_pick', 'other')
    or (v_link is not null and (char_length(v_link) > 500 or v_link !~ '^https://'))
    or (v_note is not null and char_length(v_note) > 500)
    or (p_activity in ('subject_pick', 'other') and v_note is null) then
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
    values (v_claim.user_id, case v_claim.activity when 'teacher_intro' then 'teacher_call' when 'other' then 'bonus' else v_claim.activity end, p_points, p_note, v_claim.id);
  end if;
  update public.ambassador_claims set status = 'approved', reviewed_at = now() where id = p_claim_id;
  return 'approved';
end;
$$;
