-- Saving a selection bigger than one set as several sets, all or nothing.
-- One call creates every part (and, when splitting a set being edited, updates that set as part 1 after
-- checking its revision) in one transaction, so a failure leaves the library unchanged. Each split carries a
-- client-chosen operation id: replaying the same id returns the sets it already made instead of making more,
-- so a retry after a lost response cannot duplicate them.

alter table public.saved_worksheets
  add column if not exists split_operation_id uuid,
  add column if not exists split_part smallint check (split_part is null or split_part between 1 and 20);

create unique index if not exists saved_worksheets_split_part_idx
  on public.saved_worksheets(user_id, split_operation_id, split_part)
  where split_operation_id is not null;

create or replace function public.save_worksheet_split(
  p_operation_id uuid,
  p_bank_slug text,
  p_titles text[],
  p_parts jsonb,
  p_content_mode text,
  p_source_id uuid default null,
  p_source_revision integer default null
) returns setof public.saved_worksheets
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  uid uuid := auth.uid();
  part_count integer;
begin
  if uid is null then raise exception 'authentication required' using errcode = '28000'; end if;
  if p_operation_id is null or p_bank_slug is null or p_titles is null or p_parts is null or p_content_mode is null
    or jsonb_typeof(p_parts) is distinct from 'array' then
    raise exception 'invalid split' using errcode = '22023';
  end if;
  part_count := jsonb_array_length(p_parts);
  if part_count not between 2 and 20 or coalesce(array_length(p_titles, 1), 0) <> part_count then
    raise exception 'invalid split' using errcode = '22023';
  end if;
  if (p_source_id is null) <> (p_source_revision is null) then raise exception 'invalid split' using errcode = '22023'; end if;

  -- A replay of a split that already committed returns what it made.
  if exists (select 1 from saved_worksheets where user_id = uid and split_operation_id = p_operation_id) then
    return query select * from saved_worksheets where user_id = uid and split_operation_id = p_operation_id order by split_part;
    return;
  end if;

  begin
    if p_source_id is not null then
      update saved_worksheets
        set title = p_titles[1], question_ids = p_parts -> 0, content_mode = p_content_mode,
            revision = revision + 1, updated_at = now(), split_operation_id = p_operation_id, split_part = 1
        where id = p_source_id and user_id = uid and bank_slug = p_bank_slug and revision = p_source_revision;
      if not found then raise exception 'worksheet changed elsewhere' using errcode = '40001'; end if;
    end if;
    insert into saved_worksheets (user_id, bank_slug, title, question_ids, content_mode, split_operation_id, split_part)
      select uid, p_bank_slug, p_titles[part], p_parts -> (part - 1), p_content_mode, p_operation_id, part
      from generate_series(case when p_source_id is null then 1 else 2 end, part_count) as part;
  exception when unique_violation then
    -- A concurrent replay of the same operation won the race; return its sets.
    return query select * from saved_worksheets where user_id = uid and split_operation_id = p_operation_id order by split_part;
    return;
  end;

  return query select * from saved_worksheets where user_id = uid and split_operation_id = p_operation_id order by split_part;
end;
$$;

revoke all on function public.save_worksheet_split(uuid, text, text[], jsonb, text, uuid, integer) from public, anon;
grant execute on function public.save_worksheet_split(uuid, text, text[], jsonb, text, uuid, integer) to authenticated;
