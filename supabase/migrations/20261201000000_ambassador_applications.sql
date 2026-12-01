-- Student ambassador applications: one per account, reviewed by hand on a rolling basis.
-- Students write only through submit_ambassador_application (the account comes from the JWT,
-- never from the form) and read only their own status. Rows go with the account.
begin;

create table if not exists public.ambassador_applications (
  user_id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null check (char_length(full_name) between 2 and 80),
  school text not null check (char_length(school) between 2 and 120),
  country text not null check (char_length(country) between 2 and 60),
  board text not null check (board in ('igcse', 'ib', 'a_level', 'cbse', 'other')),
  year_group text not null check (char_length(year_group) between 1 and 40),
  final_exams_year smallint not null check (final_exams_year between 2026 and 2034),
  cohort_size text not null check (cohort_size in ('under_25', '25_to_100', 'over_100', 'not_sure')),
  pitch text not null check (char_length(pitch) between 20 and 600),
  guardian_ok boolean not null check (guardian_ok),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);

create index if not exists ambassador_applications_pending_idx
  on public.ambassador_applications (created_at) where status = 'pending';

alter table public.ambassador_applications enable row level security;
revoke all on table public.ambassador_applications from public, anon, authenticated, service_role;
-- Review happens in the dashboard or with the service key: read everything, change only the decision.
grant select on table public.ambassador_applications to service_role;
grant update (status, reviewed_at) on table public.ambassador_applications to service_role;

-- Trims and collapses whitespace; empty becomes null so the checks below reject it.
create or replace function public.ambassador_clean_text(p_value text)
returns text
language sql
immutable
set search_path = ''
as $$
  select nullif(btrim(regexp_replace(coalesce(p_value, ''), '\s+', ' ', 'g')), '')
$$;
revoke all on function public.ambassador_clean_text(text) from public, anon, authenticated, service_role;

-- Returns 'submitted' for a new application or 'already_applied' when this account has one.
create or replace function public.submit_ambassador_application(
  p_full_name text,
  p_school text,
  p_country text,
  p_board text,
  p_year_group text,
  p_final_exams_year integer,
  p_cohort_size text,
  p_pitch text,
  p_guardian_ok boolean
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_full_name text := public.ambassador_clean_text(p_full_name);
  v_school text := public.ambassador_clean_text(p_school);
  v_country text := public.ambassador_clean_text(p_country);
  v_year_group text := public.ambassador_clean_text(p_year_group);
  -- The pitch keeps its line breaks; only the ends are trimmed.
  v_pitch text := nullif(btrim(coalesce(p_pitch, '')), '');
  v_inserted uuid;
begin
  if v_user is null then
    raise exception 'sign in to apply' using errcode = '42501';
  end if;
  -- coalesce: a NULL comparison would skip the raise.
  if coalesce(char_length(v_full_name) between 2 and 80, false) is false
    or coalesce(char_length(v_school) between 2 and 120, false) is false
    or coalesce(char_length(v_country) between 2 and 60, false) is false
    or coalesce(p_board in ('igcse', 'ib', 'a_level', 'cbse', 'other'), false) is false
    or coalesce(char_length(v_year_group) between 1 and 40, false) is false
    or coalesce(p_final_exams_year between 2026 and 2034, false) is false
    or coalesce(p_cohort_size in ('under_25', '25_to_100', 'over_100', 'not_sure'), false) is false
    or coalesce(char_length(v_pitch) between 20 and 600, false) is false
    or p_guardian_ok is distinct from true then
    raise exception 'invalid ambassador application' using errcode = '22023';
  end if;

  insert into public.ambassador_applications (user_id, full_name, school, country, board, year_group, final_exams_year, cohort_size, pitch, guardian_ok)
  values (v_user, v_full_name, v_school, v_country, p_board, v_year_group, p_final_exams_year, p_cohort_size, v_pitch, true)
  on conflict (user_id) do nothing
  returning user_id into v_inserted;

  return case when v_inserted is null then 'already_applied' else 'submitted' end;
end;
$$;
revoke all on function public.submit_ambassador_application(text, text, text, text, text, integer, text, text, boolean) from public, anon, authenticated, service_role;
grant execute on function public.submit_ambassador_application(text, text, text, text, text, integer, text, text, boolean) to authenticated;

-- The signed-in account's own application status, or null when it hasn't applied.
create or replace function public.my_ambassador_application_status()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select status from public.ambassador_applications where user_id = auth.uid()
$$;
revoke all on function public.my_ambassador_application_status() from public, anon, authenticated, service_role;
grant execute on function public.my_ambassador_application_status() to authenticated;

commit;
