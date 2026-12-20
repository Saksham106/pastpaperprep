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

**Accept:**

```sql
update public.ambassador_applications set status = 'accepted', reviewed_at = now()
where user_id = '<user id>' and status = 'pending'
returning user_id;
```

**Grant a subject** (the free subject on acceptance, the Bronze and Silver picks, or `bundle_all` at Gold). Set the product to the bank's `productId` from `src/lib/catalog.ts` (for example `bank_…`). The block either adds the programme's grant or changes nothing and says why:

```sql
do $$
declare
  v_user uuid := '<user id>';
  v_product text := '<product id>';
  v_ent public.entitlements%rowtype;
begin
  if not exists (select 1 from public.ambassador_applications where user_id = v_user and status = 'accepted') then
    raise exception 'Not an accepted ambassador.';
  end if;
  select * into v_ent from public.entitlements where user_id = v_user and product_id = v_product for update;
  if not found then
    insert into public.entitlements (user_id, product_id, status, source, source_reference)
    values (v_user, v_product, 'active', 'manual', 'ambassador');
  elsif not (v_ent.status in ('active', 'trialing') and v_ent.starts_at <= now()
             and (v_ent.expires_at is null or v_ent.expires_at > now())) then
    raise exception 'Existing % row is not current (status %, source %). Nothing changed; sort it out by hand first.', v_product, v_ent.status, v_ent.source;
  end if;
end $$;
```

An existing **current** row for that product (a Stripe purchase or another grant) is left untouched, because they already have access. A row that has expired, been revoked or starts in the future stops the block. Never overwrite it.

**Decline:**

```sql
update public.ambassador_applications set status = 'declined', reviewed_at = now()
where user_id = '<user id>' and status = 'pending'
returning user_id;
```

**Read back before emailing.** The status must be `accepted` and each granted product current:

```sql
select a.status, e.product_id, e.status as access, e.source_reference
from public.ambassador_applications a
left join public.entitlements e on e.user_id = a.user_id and e.source = 'manual' and e.source_reference = 'ambassador'
where a.user_id = '<user id>';
```

**End ambassador access.** Revoke only the programme's own grants:

```sql
update public.entitlements set status = 'revoked', updated_at = now()
where user_id = '<user id>'
  and source = 'manual' and source_reference = 'ambassador' and status = 'active'
returning product_id;
```

If an ambassador starts paying, revoke the ambassador grant first, because a manual row stops the Stripe sync from updating that account's access.

Then send the accepted or not-selected email from the drafts, including their referral link from `/account/referrals`.

## Ambassador hub (`/ambassador/hub`)

Accepted ambassadors see an **Ambassador** item under "Yours" in the signed-in sidebar (in the Me sheet on phones). The hub shows their level, points, missions, referral link and referral counts. Migration `20261211000000_ambassador_hub.sql`; behaviour tests: `supabase/tests/ambassador-hub.pglite.test.mjs`.

### Levels and points

Levels are cumulative: Starter (0, one free subject), Bronze (10, +1 subject), Silver (25, +1 subject and a reference letter), Gold (60, All Access and eligible for the internship programme). Keeping subjects needs 3 points a month; check in before taking anything away. The numbers live in `src/lib/ambassador-hub.ts`.

| Activity | Points | How it's counted |
|---|---|---|
| Referred friend practises 10 different questions | 1 | Automatic |
| Referred friend buys a plan and keeps it past 14 days | 10 | Automatic |
| Reddit reply | 1 (max 15 a month) | Claim, reviewed |
| Reddit, TikTok or Instagram post | 2 (Reddit: max 2 a week; TikTok/Instagram: max 4 a week) | Claim, reviewed |
| Feedback we act on / idea we ship | 2 / 5 | Claim, reviewed |
| Teacher who signs up (we give them a free account for their subjects) | 10 | Claim, reviewed |
| School partnership signed | 100 | Ledger row |
| Your own idea (anything else that spreads the word; migration `20261211100000`) | You decide; recorded as `bonus` | Claim, reviewed |
| Monthly check-in | 1 | Ledger row |

Referral counts are **counts only** (signed up, practising, bought). Nothing in the hub names a referred friend.

### Mission content

Thread links, post ideas, communities and tips are rows in `public.ambassador_hub_items` (section `friends` / `reddit` / `social` / `school` / `feedback`; kind `thread` / `post_idea` / `community` / `tip`; optional `board` to show a row to one course only). They are not in the repo because the repo is public. Keep the private source list outside Git, in the main checkout's `.email-campaign/ambassador-2026-12/`. Only accepted ambassadors can see these rows, so refreshing them needs no separate owner OK (owner, 2026-12-11). Retire a row with `active = false` rather than deleting it, so past claims keep their link.

```sql
insert into public.ambassador_hub_items (section, kind, title, body, url, board, sort)
values ('reddit', 'thread', '<thread title>', '<subreddit · age>', 'https://…', 'a_level', 1);
update public.ambassador_hub_items set active = false where section = 'reddit' and kind = 'thread' and created_at < now() - interval '7 days';
```

### Reviewing claims (weekly)

Ambassadors press **Done** on a mission, or send a link, a teacher intro or feedback. Each one becomes a pending row in `public.ambassador_claims`.

The last two columns count what's already approved for that ambassador and activity this week and this month, so the
limits (15 Reddit replies a month, 2 Reddit posts and 4 TikTok/Instagram posts a week) are easy to keep:

```sql
select c.id, a.full_name, c.activity, c.link, c.note, c.created_at,
  (select count(*) from public.ambassador_claims d where d.user_id = c.user_id and d.activity = c.activity
     and d.status = 'approved' and d.reviewed_at >= date_trunc('week', now())) as approved_this_week,
  (select count(*) from public.ambassador_claims d where d.user_id = c.user_id and d.activity = c.activity
     and d.status = 'approved' and d.reviewed_at >= date_trunc('month', now())) as approved_this_month
from public.ambassador_claims c join public.ambassador_applications a using (user_id)
where c.status = 'pending' order by c.created_at;

select public.review_ambassador_claim(<id>, true, <points>);   -- approve: writes the ledger row
select public.review_ambassador_claim(<id>, false);            -- decline
```

Check the link before approving (Reddit and TikTok/Instagram claims always have one). A `subject_pick` claim (a Bronze or Silver reward) is approved without points. Grant the subject with the guarded grant above (`source_reference = 'ambassador'`), then approve the claim.

Points with no claim (a school partnership, a check-in, a correction):

```sql
insert into public.ambassador_points (user_id, activity, points, note)
values ('<user id>', 'school_partnership', 100, '<school>');
```

### Referral codes and the friend discount

Ambassadors can pick a short code (`/invite/maya`). It resolves to their normal customer referral code, so attribution and rewards work as before. The code stops working if their application is no longer `accepted`. Codes can't clash with tutor partner codes or reserved words.

A friend referred by an accepted ambassador gets **50% off their first month** on a monthly plan, or **20% off their first year** on an annual plan. It's a percentage so a bigger plan never gets a smaller discount. It is never stacked with a sale and covers subscription checkout only (not the exam pass or parent pay). Each interval is on only when its variable is set to a live coupon with `duration=once`: `STRIPE_AMBASSADOR_FRIEND_MONTHLY_COUPON_ID` (`percent_off=50`) and `STRIPE_AMBASSADOR_FRIEND_ANNUAL_COUPON_ID` (`percent_off=20`). Creating the coupons and setting the variables need the owner's approval. If a coupon is missing or doesn't match, checkout carries on at full price with the promotion-code box. If the database or Stripe can't answer, checkout returns a retryable error instead, so an open discounted session is never swapped for a full-price one. The hub only mentions an interval's discount once its variable is set. "First purchase" and the +10 purchase points read `stripe_first_purchases` (migration `20261212000000`), written once by a trigger when a Stripe entitlement first goes live, so renewals can't reset points and a past customer never looks new.

**Where the friend lands.** An ambassador's invite link (`/invite/<code>`, short code or `c_…`) sends a signed-out visitor to `/pricing` instead of the home page. It also sets `ppp_friend_offer` (`m`, `a` or `ma`: which intervals have a coupon configured), a readable display-only cookie with no code or identity. The CDN-served pricing page reads it in the browser and shows a "Friend invite" line plus the struck price and discounted first payment on each card. Signed-in visitors ignore that cookie: `/api/pricing/account` returns `friendDiscount` only when `ambassador_friend_discount_eligible` says checkout will apply it, and it asks only when the invite cookie is present. Someone already signed in when they click gets no hint, because their account predates the invite and can't be attributed. An ordinary customer's invite still lands on the home page.
