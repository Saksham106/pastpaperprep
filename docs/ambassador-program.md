# Student ambassador programme

Students apply at `/ambassador` (signed in, noindex, not in the sitemap). We accept at most two per school, review applications on a rolling basis, and ambassadors stay on while they're at school and active. Email drafts live outside Git, in the main checkout's `.email-campaign/ambassador-2026-12/`.

## Data

`public.ambassador_applications` (migration `20261201000000_ambassador_applications.sql`): one row per account, with `status` set to `pending`, `accepted` or `declined`. Students write only through `submit_ambassador_application` (the account comes from the JWT) and read only their own status (`my_ambassador_application_status`). The service role can read every row and change only `status` and `reviewed_at`. Rows are deleted along with the account.

Behaviour tests run against the real migration: `npm run test:sql` (`supabase/tests/ambassador-applications.pglite.test.mjs`).

## Launch (owner-approved steps)

1. Apply the migration to production (needs owner approval), then read back the table's privileges and both function grants.
2. Merge and deploy. Check that `/ambassador` shows the sign-in card when signed out and the form when signed in.
3. Build the free-accounts list (below), import it into a new Resend segment, then send the invite broadcast.

## Free-accounts list (read-only)

Accounts with a confirmed email and no current paid or complimentary access:

```sql
select u.email
from auth.users u
where u.email_confirmed_at is not null
  and not exists (
    select 1 from public.entitlements e
    where e.user_id = u.id
      and e.status in ('active', 'trialing')
      and e.starts_at <= now()
      and (e.expires_at is null or e.expires_at > now())
  )
order by u.created_at;
```

Remove anyone who unsubscribed from earlier broadcasts before importing.

## Reviewing applications (read-only)

```sql
select a.created_at, u.email, a.full_name, a.school, a.country, a.board, a.year_group,
       a.final_exams_year, a.pitch,
       (select count(*) from public.ambassador_applications s
        where s.status = 'accepted' and lower(s.school) = lower(a.school)
          and lower(s.country) = lower(a.country)) as accepted_at_school
from public.ambassador_applications a
join auth.users u on u.id = a.user_id
where a.status = 'pending'
order by a.created_at;
```

Prefer applicants from schools with no accepted ambassador and a concrete plan. The two-per-school cap is a manual rule: `accepted_at_school` matches on typed school name and country, so check near-matches ("St Mary's" vs "Saint Mary's School") by eye before accepting a third.

## Recording a decision

Each of these is a production write and needs owner approval. Replace `<user id>` in the first line, then run the whole block as one statement.

**Accept.** Acceptance and access happen together. The block either records the acceptance with current All Access, or changes nothing and says why:

```sql
do $$
declare
  v_user uuid := '<user id>';
  v_ent public.entitlements%rowtype;
begin
  perform 1 from public.ambassador_applications where user_id = v_user and status = 'pending' for update;
  if not found then
    raise exception 'No pending application for this account (already decided, or wrong id).';
  end if;

  select * into v_ent from public.entitlements where user_id = v_user and product_id = 'bundle_all' for update;
  if not found then
    insert into public.entitlements (user_id, product_id, status, source, source_reference)
    values (v_user, 'bundle_all', 'active', 'manual', 'ambassador');
  elsif not (v_ent.status in ('active', 'trialing') and v_ent.starts_at <= now()
             and (v_ent.expires_at is null or v_ent.expires_at > now())) then
    raise exception 'Existing bundle_all row is not current (status %, source %). Nothing changed; sort it out by hand first.', v_ent.status, v_ent.source;
  end if;

  update public.ambassador_applications set status = 'accepted', reviewed_at = now()
  where user_id = v_user and status = 'pending';
end $$;
```

An existing **current** `bundle_all` row (a Stripe purchase or another grant) is left untouched, because they already have access. A row that has expired, been revoked or starts in the future stops the block. Never overwrite it.

**Decline:**

```sql
update public.ambassador_applications set status = 'declined', reviewed_at = now()
where user_id = '<user id>' and status = 'pending'
returning user_id;
```

**Read back before emailing.** Both columns must be true:

```sql
select a.status = 'accepted' as accepted,
       exists (select 1 from public.entitlements e
               where e.user_id = a.user_id and e.product_id = 'bundle_all'
                 and e.status in ('active', 'trialing') and e.starts_at <= now()
                 and (e.expires_at is null or e.expires_at > now())) as has_all_access
from public.ambassador_applications a where a.user_id = '<user id>';
```

**End ambassador access.** Revoke only the programme's own grant:

```sql
update public.entitlements set status = 'revoked', updated_at = now()
where user_id = '<user id>' and product_id = 'bundle_all'
  and source = 'manual' and source_reference = 'ambassador' and status = 'active';
```

If an ambassador starts paying, revoke the ambassador grant first, because a manual row stops the Stripe sync from updating that account's access.

Then send the accepted or not-selected email from the drafts, including their referral link from `/account/referrals`.
