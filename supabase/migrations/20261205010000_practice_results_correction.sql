-- 1. A Yes / Partly / No change replaces the earlier pick only while that pick is still the question's newest result.
--    Before: No, then a Pepper 0/5, then Yes edited the old No row, so Pepper's Wrong stayed newest and the Yes
--    reverted after reload. Now the Yes is saved as a new, newest result in that case.
-- 2. Every result also counts the question as practised (an `attempts` row, first time only), in the same
--    transaction. A question marked by Pepper before any reveal used to be missing from /progress and the streak.
create or replace function public.record_practice_result(
  p_user_id uuid,
  p_bank_slug text,
  p_question_id text,
  p_topic text,
  p_source text,
  p_grade text,
  p_marks_earned numeric default null,
  p_marks_available smallint default null,
  p_mark_points jsonb default null
)
returns bigint
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_id bigint;
  v_source text;
  v_created_at timestamptz;
begin
  -- One writer per student and question at a time (self and Pepper), so quick taps and a Pepper save can't interleave.
  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text || ':' || p_bank_slug || ':' || p_question_id, 0));
  insert into public.attempts (user_id, bank_slug, question_id)
  values (p_user_id, p_bank_slug, p_question_id)
  on conflict (user_id, bank_slug, question_id) do nothing;
  if p_source = 'self' then
    select id, source, created_at into v_id, v_source, v_created_at
    from public.practice_results
    where user_id = p_user_id and bank_slug = p_bank_slug and question_id = p_question_id
    order by created_at desc, id desc
    limit 1;
    if v_id is not null and v_source = 'self' and v_created_at > now() - interval '30 minutes' then
      update public.practice_results set grade = p_grade, topic = coalesce(p_topic, topic) where id = v_id;
      return v_id;
    end if;
  end if;
  insert into public.practice_results (user_id, bank_slug, question_id, topic, source, grade, marks_earned, marks_available, mark_points)
  values (p_user_id, p_bank_slug, p_question_id, p_topic, p_source, p_grade, p_marks_earned, p_marks_available, p_mark_points)
  returning id into v_id;
  return v_id;
end;
$$;

revoke all on function public.record_practice_result(uuid, text, text, text, text, text, numeric, smallint, jsonb) from public, anon, authenticated;
grant execute on function public.record_practice_result(uuid, text, text, text, text, text, numeric, smallint, jsonb) to service_role;
