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
      and (e.expires_at is null or e.expires_at > now())
  )
order by u.created_at;
```

Remove anyone who unsubscribed from earlier broadcasts before importing.

## Reviewing applications (read-only)

```sql
select a.created_at, u.email, a.full_name, a.school, a.country, a.board, a.year_group,
       a.final_exams_year, a.cohort_size, a.pitch,
       (select count(*) from public.ambassador_applications s
        where s.status = 'accepted' and lower(s.school) = lower(a.school)) as accepted_at_school
from public.ambassador_applications a
join auth.users u on u.id = a.user_id
where a.status = 'pending'
order by a.created_at;
```

Prefer applicants from schools with no accepted ambassador, bigger cohorts, and a concrete plan.

## Recording a decision

Each of these is a production write and needs owner approval:

```sql
update public.ambassador_applications
set status = 'accepted', reviewed_at = now()
where user_id = '<user id>' and status = 'pending';
```

**Free All Access:** issue a complimentary `bundle_all` entitlement (`source = 'manual'`, `source_reference = 'ambassador'`, no `expires_at`). If the account already has a `bundle_all` row (unique per user and product), update that row instead of inserting a new one. To end access when someone leaves school or stops being active, set it to `revoked`.

Then send the accepted or not-selected email from the drafts, including their referral link from `/account/referrals`.
