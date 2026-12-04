-- Practice results: how a student did on a question, from their own pick after revealing the answer ("Did you get it
-- right?") or from Pepper's point-by-point mark. An append-only log, one row per result, so a weekly summary (and the
-- later parent email) can see last week's wrong answer and this week's retry separately.
--
-- Students read their own rows. Only the server writes them (service role, through record_practice_result), so a
-- student can't write a Pepper score themselves. "Practised" (a revealed answer) stays in public.attempts.
begin;

create table if not exists public.practice_results (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  bank_slug text not null,
  question_id text not null check (char_length(question_id) between 1 and 160),
  -- The question's main topic when it was graded (the bank page's topic list), for weekly summaries by topic.
  topic text check (topic is null or char_length(topic) between 1 and 200),
  source text not null check (source in ('self', 'pepper')),
  -- got = right, partly = partly right, missed = wrong.
  grade text not null check (grade in ('got', 'partly', 'missed')),
  -- Pepper only: marks earned out of the question's marks, and the mark points ([{"code":"M1","part":"a","earned":true}]).
  marks_earned numeric(4, 1),
  marks_available smallint,
  mark_points jsonb,
  created_at timestamptz not null default now(),
  constraint practice_results_bank check (bank_slug in (
    'igcse','igcse-additional','ib-hl','ib-sl','ib-ai-hl','ib-ai-sl','ib-chemistry-hl','ib-chemistry-sl',
    'ib-physics-hl','ib-physics-sl','ib-biology-hl','ib-biology-sl','ib-economics-hl','ib-economics-sl',
    'igcse-biology-0610','igcse-economics-0455','igcse-chemistry-0620','igcse-physics-0625','igcse-coordinated-sciences-0654','igcse-computer-science-0478','ib-computer-science-hl','ib-computer-science-sl','a-level-maths-9709','a-level-physics-9702','a-level-chemistry-9701','a-level-biology-9700','a-level-economics-9708','a-level-computer-science-9618','a-level-further-maths-9231','ib-business-management-hl','ib-business-management-sl','cbse-10-maths','cbse-10-science','cbse-12-physics','cbse-12-chemistry','cbse-12-maths','cbse-12-biology', 'cbse-12-economics', 'cbse-12-accountancy'
  )),
  constraint practice_results_marks check (
    (source = 'self' and marks_earned is null and marks_available is null and mark_points is null)
    or (source = 'pepper' and marks_available between 1 and 999 and marks_earned between 0 and marks_available
        and (mark_points is null or jsonb_typeof(mark_points) = 'array'))
  )
);

create index if not exists practice_results_user_time_idx on public.practice_results (user_id, created_at desc);
create index if not exists practice_results_user_question_idx on public.practice_results (user_id, bank_slug, question_id, created_at desc);

alter table public.practice_results enable row level security;
revoke all on table public.practice_results from public, anon, authenticated, service_role;
grant select on table public.practice_results to authenticated;
-- The server writes through record_practice_result; support can read and delete a row on request.
grant select, delete on table public.practice_results to service_role;

drop policy if exists "Practice results are readable by their owner" on public.practice_results;
create policy "Practice results are readable by their owner"
on public.practice_results for select
to authenticated
using ((select auth.uid()) = user_id);

-- Records one result. A student's own pick within 30 minutes of their previous pick for the same question replaces it
-- (a changed mind or a mis-tap is not a second result); Pepper marks are always new rows.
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
begin
  if p_source = 'self' then
    -- One writer per student and question at a time, so two quick taps can't both insert.
    perform pg_advisory_xact_lock(hashtextextended(p_user_id::text || ':' || p_bank_slug || ':' || p_question_id, 0));
    select id into v_id
    from public.practice_results
    where user_id = p_user_id and bank_slug = p_bank_slug and question_id = p_question_id
      and source = 'self' and created_at > now() - interval '30 minutes'
    order by created_at desc
    limit 1;
    if v_id is not null then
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

-- The latest result per question (the retry list and weak topics read this).
create or replace view public.practice_results_latest
with (security_invoker = true) as
select distinct on (user_id, bank_slug, question_id)
  user_id, bank_slug, question_id, topic, source, grade, marks_earned, marks_available, created_at
from public.practice_results
order by user_id, bank_slug, question_id, created_at desc, id desc;

-- One row per student, week (Monday, UTC), bank and topic, counting each question's latest result in that week.
-- Written for the weekly parent email (read with the service role); students can read their own rows.
create or replace view public.practice_results_weekly
with (security_invoker = true) as
with latest_in_week as (
  select distinct on (user_id, bank_slug, question_id, date_trunc('week', created_at at time zone 'UTC'))
    user_id, bank_slug, question_id, topic, source, grade, marks_earned, marks_available,
    (date_trunc('week', created_at at time zone 'UTC'))::date as week_start
  from public.practice_results
  order by user_id, bank_slug, question_id, date_trunc('week', created_at at time zone 'UTC'), created_at desc, id desc
)
select
  user_id,
  week_start,
  bank_slug,
  topic,
  count(*)::integer as graded,
  count(*) filter (where grade = 'got')::integer as got,
  count(*) filter (where grade = 'partly')::integer as partly,
  count(*) filter (where grade = 'missed')::integer as missed,
  coalesce(sum(marks_earned) filter (where source = 'pepper'), 0)::numeric(8, 1) as pepper_marks_earned,
  coalesce(sum(marks_available) filter (where source = 'pepper'), 0)::integer as pepper_marks_available
from latest_in_week
group by user_id, week_start, bank_slug, topic;

revoke all on public.practice_results_latest, public.practice_results_weekly from public, anon, authenticated, service_role;
grant select on public.practice_results_latest, public.practice_results_weekly to authenticated, service_role;

notify pgrst, 'reload schema';
commit;
