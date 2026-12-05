# Practice results: design (2026-12-04, approved)

Owner change on approval: plainer labels. The control asks **"Did you get it right?" Yes · Partly · No**; card badges read **Right · Partly right · Wrong**. (A percentage slider was considered and dropped: slow on phones and less honest than Pepper's real marks.) The mockups still show the older "Got it / Partly / Missed" text.

Mockups: `1-reveal-grade.html`, `2-bank-retry.html`, `3-progress.html` (same folder).

## 1. Self-grade after reveal
- After **Show answer** (or Explanation), the answer panel ends with: *Did you get it right?* **Yes · Partly · No** (three small pills), at the foot of the panel under the mark scheme (option A).
- Optional. Tap again to change. A change within 30 minutes replaces the earlier pick (a mis-tap isn't a second result).
- The card's "Practised" badge becomes the result: green Right, amber Partly right, rose Wrong.
- MCQ: same control (we don't know what they picked).

## 2. Pepper marks become a score
- No new button and no prompt change. Mark mode already starts with `Mark: X / Y`, then one `✓/✗ <code> (<part>) reason` line per mark point.
- The server reads that reply after the stream ends (rules, no extra model call) and saves it only when: signed in, mark mode, the full mark scheme was sent (`canScore`), `Y` matches the question's marks, and `X ≤ Y`. Otherwise nothing is saved.
- Grade from marks: full = Right, 0 = Wrong, else Partly right. Stored with marks earned/available and the point list (`[{code:"M1", part:"a", earned:true}]`).
- The question's badge shows `4 / 5 · Pepper`, and the pills pre-select the matching grade. The reply gets one quiet line: "Saved to your progress".

## 3. Retry what I got wrong
- A third box in the bank's Study filters: **To retry (n)** = questions whose latest result (self or Pepper, newest wins) is Partly or Missed. Signed-in only.
- The list is fixed when the filter turns on, so a regraded card doesn't vanish mid-session.
- URL `?retry=1`; /progress links to `/banks/<bank>?retry=1&topic=<topic>`.

## 4. Streak freeze
- Every 4 counted weeks in a row earns a freeze; hold up to 2. A missed week (under 5 questions) uses one automatically and the streak carries on (the frozen week doesn't add a week).
- Worked out from `attempts` by rules: nothing new to store, nothing to buy.
- Streak tile shows `❄ 1 freeze` or "Freeze used last week". The Friday reminder says a freeze will cover the week when one is held.

## 5. /progress
- New tile: **Right this week** (% over graded questions; Partly = ½, Pepper = marks ÷ total).
- **Topics to work on**: weakest first, by latest result per question; topics with 3+ graded and under 70%; max 5 rows; each with **Retry n**. Hidden until something is graded.
- **Recent practice**: last 8 reveals with their result badge; each opens the question.
- Existing heat map, banks and milestones stay.

## 6. Guests vs signed in
- Guests see the same pills on free questions. A tap opens the existing sign-in prompt (like Save); after sign-in the pick is recorded. Nothing is kept on the device.
- Pepper marking already needs an account. Retry filter and /progress are signed-in only.

## 7. Data model (one migration, written, not applied)
`public.practice_results`: an append-only log, one row per result.

| column | |
|---|---|
| `id` bigint identity | |
| `user_id` uuid → auth.users, cascade | |
| `bank_slug` text (same bank check as `attempts`) | |
| `question_id` text | |
| `topic` text | main topic when graded (server-derived from the bank index) |
| `source` `self` \| `pepper` | |
| `grade` `got` \| `partly` \| `missed` | |
| `marks_earned` numeric(4,1), `marks_available` smallint | Pepper only |
| `mark_points` jsonb | Pepper only |
| `created_at` timestamptz | |

- RLS: students can **read** their own rows; there's no insert/update grant for them. Writes go through our routes with the service role, so a student can't fake Pepper scores (that matters once parents get an email).
- A view `practice_results_latest` (security invoker) gives the latest result per question, for the retry filter and weak topics.
- A view `practice_results_weekly` (security invoker), one row per student × week (Monday, UTC) × bank × topic: questions graded, got, partly, missed, Pepper marks earned/available. The parent email reads this directly.
- `attempts` is unchanged (first reveal = practised). Its unused `correct`/`confidence` columns stay unused.

## Out of scope
A new photo button; parent email itself (project 6); dashboard changes; importing guest picks.
