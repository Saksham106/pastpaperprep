# Practice progress (streaks, continue, /progress)

Plain rules over data we already store. No AI calls and no Pepper credits: Pepper's face and name only present a line.

## Data

- **Practised** = a row in `public.attempts` (written when a signed-in student reveals an answer, timed at the first reveal). It never means "correct". The unused `correct` / `confidence` columns stay unused.
- **Preferences** = `public.practice_preferences` (migration `20261201010000_practice_preferences.sql`): exam month (month only), whether the exam question was answered or dismissed, and the streak and suggestion switches. Owner-only RLS; `service_role` can read and delete (support requests), never write.
- **Paper self-marks** stay in the browser (`pastpaperprep:marks:*`), so "First full paper marked" is per device.
- `account_activity_daily` is **not** used: it's aggregate-only (see `docs/account-activity.md`). Widening its use needs a /privacy change first.
- Time zone: the browser sets a `ppp-tz` cookie; days and Monday–Sunday weeks follow it (UTC until it's set).

If the preferences can't be read, nothing is asked and streaks and tips stay hidden (Continue still shows); /progress shows no switches.

## Rules (`src/lib/practice-progress.ts`)

- A week counts at **5 questions** (`WEEK_TARGET`). Streak = counted weeks in a row ending last week, plus this week once it counts. No freeze.
- Dashboard: the "For you" strip opens on a pinned **Continue** slide (never dismissible): the bank of the last reveal (by exact time) and its main topic, "N of M practised" with a bar, counted over what the student can open there (free questions when the bank isn't in their plan, with `free=1` on the link) and on the last question's route (Core/Extended, A Level paper, CBSE tab, carried as `route=`). When that topic has nothing unseen left it moves to the next topic that does; when nothing is left it offers **Review**. **Next question** → `/banks/<bank>?topic=<topic>&unseen=1` (the explorer's "Not practised yet" filter, fixed at page open so cards don't vanish on reveal) and a streak link to /progress. Then at most one Pepper tip slide, then the usual update cards: three dismissible slides at most. The strip goes round once and rests on Continue.
- One tip per visit, the first that applies and isn't snoozed: streak at risk (Fri–Sun, streak ≥ 2) → exam question (practice looks like revision, never asked before) → coverage gap → fresh milestone (≤ 14 days) → exam countdown (≤ 16 weeks) → "hasn't seen you" (≥ 4 days) → fresh start after a broken streak. Dismissing snoozes that kind for 7 days (milestones for good). "Not now" on the exam question is stored and never asked again.
- On the bank page, counts and "Not practised yet" wait for a successful practised-list and index read (Retry on failure), and a reveal saved before a slow read is kept.
- Topic counts use the explorer's main-topic rule (`isMainTopic`), so "12/120" matches the default topic filter.
- Never: mastery, grades, "weak", leaderboards, modals, email or push.

## Where it shows

- `/dashboard`: the pinned Continue slide and one tip in the existing "For you" strip (streamed; a placeholder holds the strip's space; students who haven't practised see the strip as before).
- `/progress`: stats, a year heat map, per-bank topic bars (four most recent banks), milestones, exam month, switches. Linked from the account sidebar, the dashboard settings menu and the row's streak link.
- Bank page: practised / total beside each topic (signed in, once practised) and the "Not practised yet" study filter.

Analytics: `practice_*` and `progress_page_*` in `docs/analytics-events.md`.
