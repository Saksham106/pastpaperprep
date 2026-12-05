-- PDF worksheet questions: a rolling 7-day allowance of 2,000 instead of 150 a day.
--
-- Students export in bursts (three or more 50-question worksheets in one sitting, then nothing
-- for days). From 2026-10-20 to 2026-12-05 the daily cap of 150 blocked 17 paying students 37
-- times, while the most anyone exported in any 7 days was 535 questions. A weekly allowance
-- fits that pattern. 2,000 is set high on purpose so nobody hits it; usage is re-checked after
-- 2-3 weeks and the number adjusted from there.
--
-- The counter stays per user and UTC day in download_usage_daily; the check now sums today with
-- the six days before it. Past days never change, so the per-user/day row lock taken by
-- ON CONFLICT is still enough to stop concurrent calls overspending. Image signing
-- (p_pdf_question_count = 0) is not affected by the PDF allowance. The 5,000 signed-asset daily
-- budget, the 50-question per-export bound, exemptions and the same-day repeat-export RPC are
-- unchanged.
begin;

alter table public.download_usage_daily
  drop constraint download_usage_daily_pdf_question_count_check,
  add constraint download_usage_daily_pdf_question_count_check check (pdf_question_count between 0 and 2000);

create or replace function public.consume_download_allowance(
  p_asset_count integer,
  p_pdf_question_count integer
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_rows integer := 0;
  v_pdf_export_increment integer := case when p_pdf_question_count > 0 then 1 else 0 end;
  v_prior_pdf_questions integer := 0;
begin
  if coalesce(auth.role(), '') <> 'authenticated' or v_user_id is null then
    return false;
  end if;

  if p_asset_count < 0 or p_asset_count > 1000
     or p_pdf_question_count < 0 or p_pdf_question_count > 50
     or (p_asset_count = 0 and p_pdf_question_count = 0) then
    return false;
  end if;

  if exists (
    select 1
    from public.download_allowance_exemptions
    where user_id = v_user_id
      and unlimited_downloads
      and (expires_at is null or expires_at > now())
  ) then
    return true;
  end if;

  -- The six days before today: closed days, so this sum can't change under us.
  if p_pdf_question_count > 0 then
    select coalesce(sum(pdf_question_count), 0)::integer into v_prior_pdf_questions
    from public.download_usage_daily
    where user_id = v_user_id
      and usage_date between current_date - 6 and current_date - 1;

    if v_prior_pdf_questions + p_pdf_question_count > 2000 then
      return false;
    end if;
  end if;

  insert into public.download_usage_daily (
    user_id,
    usage_date,
    signed_asset_count,
    pdf_export_count,
    pdf_question_count,
    updated_at
  ) values (
    v_user_id,
    current_date,
    p_asset_count,
    v_pdf_export_increment,
    p_pdf_question_count,
    now()
  )
  on conflict (user_id, usage_date) do update
  set signed_asset_count = download_usage_daily.signed_asset_count + excluded.signed_asset_count,
      pdf_export_count = download_usage_daily.pdf_export_count + excluded.pdf_export_count,
      pdf_question_count = download_usage_daily.pdf_question_count + excluded.pdf_question_count,
      updated_at = now()
  where download_usage_daily.signed_asset_count + excluded.signed_asset_count <= 5000
    and (
      excluded.pdf_question_count = 0
      or v_prior_pdf_questions + download_usage_daily.pdf_question_count + excluded.pdf_question_count <= 2000
    );

  get diagnostics v_rows = row_count;
  return v_rows = 1;
end;
$$;

alter function public.consume_download_allowance(integer, integer) owner to postgres;
revoke all on function public.consume_download_allowance(integer, integer) from public, anon, service_role;
grant execute on function public.consume_download_allowance(integer, integer) to authenticated;

-- Read-only: questions used in the rolling 7 days and the first UTC day an export of p_needed
-- questions fits again (null when it fits now). Called only after a denied export, for the message.
create or replace function public.pdf_weekly_allowance(p_needed integer)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_used integer := 0;
  v_day date;
begin
  if coalesce(auth.role(), '') <> 'authenticated' or v_user_id is null
     or p_needed is null or p_needed < 1 or p_needed > 50 then
    return null;
  end if;

  select coalesce(sum(pdf_question_count), 0)::integer into v_used
  from public.download_usage_daily
  where user_id = v_user_id
    and usage_date between current_date - 6 and current_date;

  if v_used + p_needed <= 2000 then
    return jsonb_build_object('used', v_used, 'limit', 2000, 'available_on', null);
  end if;

  -- On day D the window is D-6..D; nothing is recorded after today, so only days from D-6 count.
  for v_day in select generate_series(current_date + 1, current_date + 7, interval '1 day')::date loop
    if (
      select coalesce(sum(pdf_question_count), 0)
      from public.download_usage_daily
      where user_id = v_user_id
        and usage_date between v_day - 6 and current_date
    ) + p_needed <= 2000 then
      return jsonb_build_object('used', v_used, 'limit', 2000, 'available_on', v_day);
    end if;
  end loop;

  return jsonb_build_object('used', v_used, 'limit', 2000, 'available_on', current_date + 7);
end;
$$;

alter function public.pdf_weekly_allowance(integer) owner to postgres;
revoke all on function public.pdf_weekly_allowance(integer) from public, anon, service_role;
grant execute on function public.pdf_weekly_allowance(integer) to authenticated;

notify pgrst, 'reload schema';
commit;
