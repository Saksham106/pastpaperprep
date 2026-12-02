-- Practice preferences: a student's own exam month and on/off switches for streaks and suggestions.
-- One row per account, written only by its owner (RLS). No usage data lives here.
begin;

create table if not exists public.practice_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  -- Month only: always the first of the month.
  exam_month date,
  -- Set once the exam question is answered or dismissed; it is never asked again.
  exam_prompt_answered_at timestamptz,
  streaks_enabled boolean not null default true,
  suggestions_enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint practice_preferences_exam_month check (
    exam_month is null
    or (extract(day from exam_month) = 1 and exam_month between date '2026-01-01' and date '2100-12-01')
  )
);

drop trigger if exists practice_preferences_set_updated_at on public.practice_preferences;
create trigger practice_preferences_set_updated_at
before update on public.practice_preferences
for each row execute function public.set_updated_at();

alter table public.practice_preferences enable row level security;

revoke all on table public.practice_preferences from public, anon, authenticated, service_role;
grant select, insert, update on table public.practice_preferences to authenticated;
-- Support can read and delete a row on request; it never writes preferences.
grant select, delete on table public.practice_preferences to service_role;

drop policy if exists "Practice preferences are readable by their owner" on public.practice_preferences;
create policy "Practice preferences are readable by their owner"
on public.practice_preferences for select
to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists "Practice preferences are created by their owner" on public.practice_preferences;
create policy "Practice preferences are created by their owner"
on public.practice_preferences for insert
to authenticated
with check ((select auth.uid()) = user_id);

drop policy if exists "Practice preferences are updated by their owner" on public.practice_preferences;
create policy "Practice preferences are updated by their owner"
on public.practice_preferences for update
to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

notify pgrst, 'reload schema';
commit;
