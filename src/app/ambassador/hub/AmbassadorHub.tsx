"use client";

import { useState, useTransition, type CSSProperties, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowCounterClockwise, ArrowSquareOut, CaretDown, ChatCircleDots, Check, Copy, CrownSimple, Gift, GraduationCap,
  Lightbulb, Medal, PencilSimple, RedditLogo, TiktokLogo, UsersThree,
} from "@phosphor-icons/react/dist/ssr";
import {
  AMBASSADOR_FRIEND_DISCOUNT, AMBASSADOR_LEVELS, AMBASSADOR_LIMITS, AMBASSADOR_MONTHLY_MINIMUM, AMBASSADOR_POINTS, EVENT_LABELS,
  ambassadorProgress, inviteUrl, subjectPicksEarned,
  type AmbassadorActivity, type AmbassadorHub as Hub, type AmbassadorLevelId, type HubClaim, type HubItem,
} from "@/lib/ambassador-hub";
import { HelperFace } from "@/components/helper/HelperFace";
import { PEPPER_OPEN_EVENT, type PepperOpenDetail } from "@/lib/helper/site-config";
import { saveAmbassadorCode, sendAmbassadorClaim, withdrawAmbassadorClaim, type HubActionResult } from "./actions";
import s from "./hub.module.css";

const SITE = "https://pastpaperprep.com";
const P = AMBASSADOR_POINTS;

function useCopy() {
  const [copied, setCopied] = useState<string | null>(null);
  const copy = async (key: string, text: string) => {
    try { await navigator.clipboard.writeText(text); setCopied(key); setTimeout(() => setCopied((value) => (value === key ? null : value)), 1800); }
    catch { setCopied(null); }
  };
  return { copied, copy };
}

/** Which friend discounts checkout can actually give (a coupon is configured for that interval). */
export type FriendDiscount = { monthly: boolean; annual: boolean };

/**
 * A ready-made message: the pen turns it into a text box so they can make it their own, then copy. When the text it
 * was made from changes (a new short code), an untouched message follows it and an edited one gets the new link.
 */
function EditableCopy({ id, initial, link, copyLabel, pre, disabled }: { id: string; initial: string; link?: string | null; copyLabel: string; pre?: boolean; disabled?: boolean }) {
  const [text, setText] = useState(initial);
  const [editing, setEditing] = useState(false);
  const [source, setSource] = useState({ initial, link });
  if (source.initial !== initial || source.link !== link) {
    setSource({ initial, link });
    setText((current) => (current === source.initial ? initial : source.link && link ? current.split(source.link).join(link) : current));
  }
  const { copied, copy } = useCopy();
  return (
    <div className={s.quote}>
      {editing ? (
        <>
          <label className={s.srOnly} htmlFor={`edit-${id}`}>Edit before copying</label>
          <textarea id={`edit-${id}`} className={s.quoteEdit} rows={pre ? 10 : 4} value={text} onChange={(event) => setText(event.target.value)} autoFocus />
        </>
      ) : <p className={pre ? s.pre : undefined}>{text}</p>}
      <div className={s.quoteActions}>
        <button type="button" className="button secondary" onClick={() => copy(id, text)} disabled={disabled || !text.trim()}>
          {copied === id ? <Check weight="bold" /> : <Copy weight="bold" />}{copied === id ? "Copied" : copyLabel}
        </button>
        <button type="button" className={s.ghost} aria-pressed={editing} onClick={() => setEditing((value) => !value)}>
          {editing ? <Check weight="bold" aria-hidden="true" /> : <PencilSimple weight="bold" aria-hidden="true" />}{editing ? "Done" : "Edit"}
        </button>
      </div>
    </div>
  );
}

/** Opens Pepper and sends it a drafting request (it knows the hub's rules for ambassador posts). */
function askPepper(ask: string, opener: HTMLElement) {
  window.dispatchEvent(new CustomEvent<PepperOpenDetail>(PEPPER_OPEN_EVENT, { detail: { question: null, opener, ask } }));
}

function PepperButton({ ask, label = "Draft" }: { ask: string; label?: string }) {
  return (
    <button type="button" className={s.pepper} onClick={(event) => askPepper(ask, event.currentTarget)} title="Draft with Pepper">
      <HelperFace size={18} />{label}
    </button>
  );
}

function pepperAsk(item: HubItem): string | null {
  if (item.kind === "thread") return `Draft a short Reddit reply to this thread${item.body ? ` in ${item.body}` : ""}: “${item.title}”`;
  if (item.kind !== "post_idea") return null;
  return item.section === "social"
    ? `Write a TikTok or Instagram slideshow (slides and caption) for: “${item.title}”${item.body ? `. Outline: ${item.body}` : ""}`
    : `Draft a Reddit post from this idea: “${item.title}”${item.body ? `. Starting point: ${item.body}` : ""}`;
}

/** Runs a server action, then refreshes the page's data. */
function useHubAction() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [result, setResult] = useState<HubActionResult | null>(null);
  const run = (action: () => Promise<HubActionResult>, after?: (result: HubActionResult) => void) => start(async () => {
    const next = await action();
    setResult(next);
    after?.(next);
    if (next.ok) router.refresh();
  });
  return { pending, result, run };
}

export function AmbassadorHub({ hub, subjects, discount }: { hub: Hub; subjects: string[]; discount: FriendDiscount }) {
  const progress = ambassadorProgress(hub.pointsTotal);
  const firstName = hub.name.trim().split(/\s+/)[0] || "Ambassador";
  const live = new Map(hub.claims.filter((claim) => claim.itemId && claim.status !== "declined").map((claim) => [claim.itemId as string, claim]));
  const items = (section: HubItem["section"], kind?: HubItem["kind"]) => hub.items.filter((item) => item.section === section && (!kind || item.kind === kind));

  return (
    <section className={s.page}>
      <header className={s.head}>
        <p className={s.eyebrow}>Ambassador{hub.country ? ` · ${hub.country}` : ""}</p>
        <h1 className={s.title}>{firstName}, you’re {progress.level.id === "starter" ? "a " : ""}<span className={s.levelName} data-level={progress.level.id}>{progress.level.name}</span></h1>
      </header>

      <Ladder points={hub.pointsTotal} month={hub.pointsMonth} />
      <SubjectPick level={progress.level.id} claims={hub.claims} subjects={subjects} />

      <div className={s.grid}>
        <div className={s.missions}>
          <div className={s.missionsHead}>
            <h2 className={s.subhead}>Ways to earn</h2>
            <p>Just ideas. Anything that spreads the word counts.</p>
          </div>
          <Mission id="friends" icon={<UsersThree weight="bold" />} tone="friends" title="Bring friends"
            hint="Share your link with classmates" points={`Up to +${P.friendBought}`}>
            <FriendsMission hub={hub} tips={items("friends")} discount={discount} />
          </Mission>
          <Mission id="social" icon={<RedditLogo weight="bold" />} tone="social" title="Social media"
            hint="Reddit, TikTok and Instagram" points={`Up to +${P.socialPost}`}>
            <SocialMission items={items} live={live} />
          </Mission>
          <Mission id="school" icon={<GraduationCap weight="bold" />} tone="school" title="Partner with your school"
            hint="An account for every student" points={`+${P.schoolPartnership}`}>
            <SchoolMission tips={items("school")} claims={hub.claims} />
          </Mission>
          <Mission id="feedback" icon={<ChatCircleDots weight="bold" />} tone="feedback" title="Feedback"
            hint="Tell us what to fix or build" points={`Up to +${P.ideaShipped}`}>
            <FeedbackMission tips={items("feedback")} />
          </Mission>
          <Mission id="own" icon={<Lightbulb weight="bold" />} tone="own" title="Your own idea"
            hint="Anything else that gets the word out" points="Bonus">
            <OwnIdeaMission />
          </Mission>
        </div>

        <aside className={s.side}>
          <LinkCard hub={hub} discount={discount} />
          <RecentPoints hub={hub} />
          <PointsTable />
        </aside>
      </div>
    </section>
  );
}

/* ---------------- level ladder ---------------- */

function Ladder({ points, month }: { points: number; month: number }) {
  const progress = ambassadorProgress(points);
  const reachedIndex = AMBASSADOR_LEVELS.findIndex((level) => level.id === progress.level.id);
  const short = month < AMBASSADOR_MONTHLY_MINIMUM;
  return (
    <section className={s.ladder} aria-labelledby="hub-points">
      <div className={s.score}>
        <p id="hub-points" className={s.points}><strong>{points}</strong> {points === 1 ? "point" : "points"}</p>
        <p className={s.toNext}>
          {progress.next ? <><b>{progress.toNext}</b> to {progress.next.name}</> : <b>Gold reached</b>}
        </p>
        <p className={`${s.month} ${s.hasTip}`} data-short={short ? "" : undefined} tabIndex={0} aria-describedby="hub-month-tip">
          {short ? <><b>{month}</b> of {AMBASSADOR_MONTHLY_MINIMUM} this month</> : <><b>{month}</b> this month</>}
          <span id="hub-month-tip" role="tooltip" className={s.tip} data-side="below">{AMBASSADOR_MONTHLY_MINIMUM} points a month keep your subjects</span>
        </p>
      </div>

      <ol className={s.steps} style={{ "--along": progress.alongLadder } as CSSProperties}>
        <li className={s.track} aria-hidden="true">
          <span className={s.fill} />
          {/* Between levels only: on a level, its dot already says "You’re here". */}
          {progress.next && progress.withinLevel > 0 ? <span className={s.you}>{points}</span> : null}
        </li>
        {AMBASSADOR_LEVELS.map((level, index) => {
          const state = index < reachedIndex ? "done" : index === reachedIndex ? "now" : "ahead";
          return (
            <li key={level.id} className={`${s.step} ${s.hasTip}`} data-state={state} data-level={level.id} tabIndex={0}
              aria-describedby={`hub-level-${level.id}`} aria-current={state === "now" ? "step" : undefined}>
              <span id={`hub-level-${level.id}`} role="tooltip" className={s.tip}>{level.detail}</span>
              <span className={s.dot} aria-hidden="true">
                {state === "done" ? <Check weight="bold" /> : level.id === "gold" ? <CrownSimple weight="fill" /> : <Medal weight="fill" />}
              </span>
              <span className={s.stepText}>
                <b>{level.name}</b>
                <small>{level.reward}</small>
                <span className={s.stepAt}>
                  {state === "now" ? "You’re here" : state === "done" ? "Reached" : `${level.at - points} to go`}
                </span>
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** A level that comes with a subject: ask which one (a claim the team grants by hand). */
function SubjectPick({ level, claims, subjects }: { level: AmbassadorLevelId; claims: HubClaim[]; subjects: string[] }) {
  const picks = claims.filter((claim) => claim.activity === "subject_pick" && claim.status !== "declined");
  const due = subjectPicksEarned(level) - picks.length;
  const waiting = picks.find((claim) => claim.status === "pending");
  const [choice, setChoice] = useState("");
  const { pending, result, run } = useHubAction();
  if (due <= 0 && !waiting) return null;
  return (
    <div className={s.reward} role="status">
      <Gift weight="duotone" aria-hidden="true" />
      {due > 0 ? (
        <form className={s.rewardForm} onSubmit={(event) => { event.preventDefault(); if (choice) run(() => sendAmbassadorClaim({ activity: "subject_pick", note: choice })); }}>
          <label htmlFor="hub-subject"><b>New subject unlocked.</b> Pick one:</label>
          <span className={s.select}>
            <select id="hub-subject" value={choice} onChange={(event) => setChoice(event.target.value)} required>
              <option value="">Choose a subject</option>
              {subjects.map((subject) => <option key={subject} value={subject}>{subject}</option>)}
            </select>
            <CaretDown weight="bold" aria-hidden="true" />
          </span>
          <button className="button primary" type="submit" disabled={pending || !choice}>Send</button>
          {result && !result.ok ? <span className={s.error}>{result.message}</span> : null}
        </form>
      ) : (
        <p><b>Adding {waiting?.note}.</b> It shows in your subjects within a day.</p>
      )}
    </div>
  );
}

/* ---------------- missions (accordion rows) ---------------- */

function Mission({ id, icon, tone, title, hint, points, children }: { id: string; icon: ReactNode; tone: string; title: string; hint: string; points: string; children: ReactNode }) {
  return (
    <details className={s.mission} name="ambassador-missions" data-tone={tone} id={`mission-${id}`}>
      <summary className={s.missionRow}>
        <span className={s.missionIcon} aria-hidden="true">{icon}</span>
        <span className={s.missionText}><b>{title}</b><small>{hint}</small></span>
        <span className={s.pts}>{points}</span>
        <CaretDown className={s.caret} weight="bold" aria-hidden="true" />
      </summary>
      <div className={s.missionBody}>{children}</div>
    </details>
  );
}

function Tips({ tips }: { tips: HubItem[] }) {
  if (!tips.length) return null;
  return (
    <ul className={s.tips}>
      {tips.map((tip) => (
        <li key={tip.id}>
          <b>{tip.url ? <a className="text-link" href={tip.url} target="_blank" rel="noopener noreferrer">{tip.title}</a> : tip.title}</b>
          {tip.body ? <span>{tip.body}</span> : null}
        </li>
      ))}
    </ul>
  );
}

/** Points (or a perk) on the left, what earns them on the right: one row each. */
function Rewards({ rows }: { rows: { points: ReactNode; label: string; note?: string }[] }) {
  return (
    <ul className={s.rewards}>
      {rows.map((row) => (
        <li key={row.label}>
          <span className={s.rewardPts}>{row.points}</span>
          <span className={s.rewardLabel}>{row.label}{row.note ? <small>{row.note}</small> : null}</span>
        </li>
      ))}
    </ul>
  );
}

/** The friend perk in words, only for the intervals checkout can discount. */
function perkText(discount: FriendDiscount): { lead: string; also?: string } | null {
  const month = `${AMBASSADOR_FRIEND_DISCOUNT.monthly}% off a first month`;
  const year = `${AMBASSADOR_FRIEND_DISCOUNT.annual}% off a first year`;
  if (discount.monthly && discount.annual) return { lead: month, also: year };
  if (discount.monthly) return { lead: month };
  if (discount.annual) return { lead: year };
  return null;
}

function FriendsMission({ hub, tips, discount }: { hub: Hub; tips: HubItem[]; discount: FriendDiscount }) {
  const code = hub.vanityCode ?? hub.linkCode;
  const url = code ? inviteUrl(SITE, code) : null;
  const perk = perkText(discount);
  const offer = perk ? ` Use my link for ${perk.lead}${perk.also ? ` (or ${perk.also})` : ""}:` : " Here’s my link:";
  const message = `I use PastPaperPrep for past-paper practice by topic, with answers for every question.${offer} ${url ?? SITE}`;
  return (
    <>
      <Rewards rows={[
        { points: `+${P.friendPractised}`, label: "A friend practises 10 questions" },
        { points: `+${P.friendBought}`, label: "A friend buys a plan" },
        ...(perk ? [{ points: <Gift weight="bold" aria-label="Their perk" />, label: `They get ${perk.lead}`, note: perk.also ? `or ${perk.also}` : undefined }] : []),
      ]} />
      <h3 className={s.subhead}>Message to send</h3>
      <EditableCopy id="message" initial={message} link={url} copyLabel="Copy message" disabled={!url} />
      <Tips tips={tips} />
    </>
  );
}

const SOCIAL_TABS = [
  { id: "reddit", label: "Reddit", icon: <RedditLogo weight="bold" /> },
  { id: "short", label: "TikTok & Instagram", icon: <TiktokLogo weight="bold" /> },
] as const;

function SocialMission({ items, live }: { items: (section: HubItem["section"], kind?: HubItem["kind"]) => HubItem[]; live: Map<string, HubClaim> }) {
  const [tab, setTab] = useState<(typeof SOCIAL_TABS)[number]["id"]>("reddit");
  const threads = items("reddit", "thread");
  const redditIdeas = items("reddit", "post_idea");
  const communities = items("reddit", "community");
  const redditTips = items("reddit", "tip");
  const socialIdeas = items("social", "post_idea");
  const socialTips = items("social").filter((item) => item.kind !== "post_idea");
  return (
    <>
      <p className={s.goal}>We want more students to know about PastPaperPrep and how much it helps. Spread the word and we’ll reward you.</p>
      <div className={s.tabs} role="tablist" aria-label="Social media">
        {SOCIAL_TABS.map((option) => (
          <button key={option.id} type="button" role="tab" id={`social-tab-${option.id}`} aria-controls={`social-panel-${option.id}`}
            aria-selected={tab === option.id} className={s.tab} onClick={() => setTab(option.id)}>
            {option.icon}{option.label}
          </button>
        ))}
      </div>

      {tab === "reddit" ? (
        <div role="tabpanel" id="social-panel-reddit" aria-labelledby="social-tab-reddit" className={s.panel}>
          <p className={s.lead}>Post in study subreddits or reply to students asking for help, and talk about PastPaperPrep.</p>
          <Rewards rows={[
            { points: `+${P.redditReply}`, label: "Each reply", note: `up to ${AMBASSADOR_LIMITS.redditRepliesPerMonth} a month` },
            { points: `+${P.redditPost}`, label: "Each post", note: `up to ${AMBASSADOR_LIMITS.redditPostsPerWeek} a week` },
          ]} />
          {communities.length ? (
            <>
              <h3 className={s.subhead}>Subreddits</h3>
              <ul className={s.subs}>
                {communities.map((item) => (
                  <li key={item.id}>
                    {item.url ? <a className={s.chip} href={item.url} target="_blank" rel="noopener noreferrer">{item.title}<ArrowSquareOut weight="bold" aria-hidden="true" /></a> : <span className={s.chip}>{item.title}</span>}
                  </li>
                ))}
              </ul>
            </>
          ) : null}
          <div className={s.sectionHead}>
            <h3 className={s.subhead}>Threads to reply to</h3>
            <PepperButton label="Write anything with Pepper" ask="Help me write a Reddit post or reply about PastPaperPrep." />
          </div>
          <p className={s.hintLine}>We keep these fresh. Tap Draft and Pepper writes a first reply for you to edit.</p>
          {threads.length ? <Threads threads={threads} communities={communities} live={live} /> : <p className={s.empty}>New threads every week. Check back soon.</p>}
          {redditIdeas.length ? (
            <>
              <h3 className={s.subhead}>Post ideas</h3>
              <ul className={s.items}>{redditIdeas.map((item) => <ItemRow key={item.id} item={item} claim={live.get(item.id)} activity="reddit_post" askLink />)}</ul>
            </>
          ) : null}
          <Tips tips={redditTips} />
          <LogOther activity="reddit_post" label="Posted somewhere else on Reddit?" />
        </div>
      ) : (
        <div role="tabpanel" id="social-panel-short" aria-labelledby="social-tab-short" className={s.panel}>
          <p className={s.lead}>Start a new account or use your own. Any way you can think of to get the word out works.</p>
          <p className={s.hintLine}>Seen working: study-tip accounts, day-in-the-life posts, random accounts. Slideshows, photos, videos, or your own ideas.</p>
          <Rewards rows={[{ points: `+${P.socialPost}`, label: "Each post", note: `up to ${AMBASSADOR_LIMITS.socialPostsPerWeek} a week` }]} />
          <div className={s.sectionHead}>
            <h3 className={s.subhead}>Ideas</h3>
            <PepperButton label="Plan a post with Pepper" ask="Help me plan a TikTok or Instagram slideshow that gives students real value and mentions PastPaperPrep." />
          </div>
          {socialIdeas.length ? (
            <ul className={s.items}>{socialIdeas.map((item) => <ItemRow key={item.id} item={item} claim={live.get(item.id)} activity="social_post" askLink />)}</ul>
          ) : <p className={s.empty}>Ideas coming soon. Pepper can plan one now.</p>}
          <Tips tips={socialTips} />
          <LogOther activity="social_post" label="Posted on TikTok or Instagram?" />
        </div>
      )}
    </>
  );
}

const THREADS_PAGE = 6;

/** Threads by community: a chip row filters them, a few at a time, with the community's link and posting note. */
function Threads({ threads, communities, live }: { threads: HubItem[]; communities: HubItem[]; live: Map<string, HubClaim> }) {
  const [community, setCommunity] = useState<string | null>(null);
  const [shown, setShown] = useState(THREADS_PAGE);
  const withThreads = communities.filter((item) => threads.some((thread) => thread.body === item.title));
  const picked = withThreads.find((item) => item.title === community) ?? null;
  const list = picked ? threads.filter((thread) => thread.body === picked.title) : threads;
  const pick = (title: string | null) => { setCommunity(title); setShown(THREADS_PAGE); };
  return (
    <>
      {withThreads.length > 1 ? (
        <span className={s.select}>
          <label className={s.srOnly} htmlFor="hub-thread-filter">Subreddit</label>
          <select id="hub-thread-filter" value={picked?.title ?? ""} onChange={(event) => pick(event.target.value || null)}>
            <option value="">All subreddits ({threads.length})</option>
            {withThreads.map((item) => <option key={item.id} value={item.title}>{item.title} ({threads.filter((thread) => thread.body === item.title).length})</option>)}
          </select>
          <CaretDown weight="bold" aria-hidden="true" />
        </span>
      ) : null}
      {picked ? (
        <p className={s.communityNote}>
          {picked.url ? <a className="text-link" href={picked.url} target="_blank" rel="noopener noreferrer">Open {picked.title}<ArrowSquareOut weight="bold" aria-hidden="true" /></a> : null}
          {picked.body ? <span>{picked.body}</span> : null}
        </p>
      ) : null}
      <ul className={s.items}>{list.slice(0, shown).map((item) => <ItemRow key={item.id} item={item} claim={live.get(item.id)} activity="reddit_reply" askLink />)}</ul>
      {list.length > shown ? (
        <button type="button" className={s.more} onClick={() => setShown((count) => count + THREADS_PAGE * 2)}>Show more ({list.length - shown})</button>
      ) : null}
    </>
  );
}

/** One mission item: the thread or idea, and a quiet "Done" that sends it for points. */
function ItemRow({ item, claim, activity, askLink }: { item: HubItem; claim?: HubClaim; activity: AmbassadorActivity; askLink?: boolean }) {
  const [asking, setAsking] = useState(false);
  const [link, setLink] = useState("");
  const { pending, result, run } = useHubAction();
  const { copied, copy } = useCopy();
  const send = () => run(() => sendAmbassadorClaim({ activity, itemId: item.id, link }), (next) => { if (next.ok) setAsking(false); });
  return (
    <li className={s.item} data-claim={claim?.status}>
      <div className={s.itemText}>
        <b>{item.title}</b>
        {item.body ? <span>{item.body}</span> : null}
      </div>
      <div className={s.itemActions}>
        {item.url ? <a className={s.ghost} href={item.url} target="_blank" rel="noopener noreferrer">Open<ArrowSquareOut weight="bold" aria-hidden="true" /></a> : null}
        {item.kind === "post_idea" && item.body ? (
          <button type="button" className={s.ghost} onClick={() => copy(item.id, item.body ?? "")}>{copied === item.id ? "Copied" : "Copy"}</button>
        ) : null}
        {pepperAsk(item) ? <PepperButton ask={pepperAsk(item) as string} /> : null}
        <ClaimToggle claim={claim} pending={pending} onDone={() => (askLink ? setAsking(true) : send())} />
      </div>
      {asking && !claim ? (
        <form className={s.inline} onSubmit={(event) => { event.preventDefault(); send(); }}>
          <label className={s.srOnly} htmlFor={`link-${item.id}`}>Link to your post</label>
          <input id={`link-${item.id}`} type="url" inputMode="url" required autoFocus placeholder="Link to your post" value={link} onChange={(event) => setLink(event.target.value)} />
          <button type="submit" className="button primary" disabled={pending || !link.trim()}>Send</button>
          <button type="button" className={s.ghost} onClick={() => setAsking(false)}>Cancel</button>
        </form>
      ) : null}
      {result && !result.ok ? <p className={s.error} role="alert">{result.message}</p> : null}
    </li>
  );
}

/** Not a checkbox list: a small "Done" that becomes "Sent · Undo", then "Counted". */
function ClaimToggle({ claim, pending, onDone }: { claim?: HubClaim; pending: boolean; onDone: () => void }) {
  const undo = useHubAction();
  if (claim?.status === "approved") return <span className={s.counted}><Check weight="bold" aria-hidden="true" />Counted</span>;
  if (claim?.status === "pending") {
    return (
      <span className={s.sent}>
        Sent
        <button type="button" className={s.undo} disabled={undo.pending} onClick={() => undo.run(() => withdrawAmbassadorClaim(claim.id))} aria-label="Undo: take this back">
          <ArrowCounterClockwise weight="bold" aria-hidden="true" />Undo
        </button>
      </span>
    );
  }
  return (
    <button type="button" className={s.done} disabled={pending} onClick={onDone}>
      <span className={s.doneRing} aria-hidden="true" />Done
    </button>
  );
}

/** "Posted something we didn't list?": a link sent for review. */
function LogOther({ activity, label }: { activity: AmbassadorActivity; label: string }) {
  const [link, setLink] = useState("");
  const { pending, result, run } = useHubAction();
  const id = `log-${activity}`;
  return (
    <form className={s.logOther} onSubmit={(event) => { event.preventDefault(); run(() => sendAmbassadorClaim({ activity, link }), (next) => { if (next.ok) setLink(""); }); }}>
      <label htmlFor={id}>{label}</label>
      <div className={s.inline}>
        <input id={id} type="url" inputMode="url" required placeholder="Paste the link" value={link} onChange={(event) => setLink(event.target.value)} />
        <button type="submit" className="button secondary" disabled={pending || !link.trim()}>Send</button>
      </div>
      {result ? <p className={result.ok ? s.okText : s.error} role="status">{result.message}</p> : null}
    </form>
  );
}

const INTRO_EMAIL = `Hi [teacher's name],

I've been revising with PastPaperPrep: real past-paper questions sorted by topic, with mark schemes and worked answers. They give teachers a free account for the subjects they teach, and I think it would really help our class.

Would you like to try it? Just tell me which subjects you teach and I'll get your account set up.

Thanks,
[your name]`;

function SchoolMission({ tips, claims }: { tips: HubItem[]; claims: HubClaim[] }) {
  const [note, setNote] = useState("");
  const { pending, result, run } = useHubAction();
  const intro = claims.find((claim) => claim.activity === "teacher_intro" && claim.status !== "declined");
  return (
    <>
      <p className={s.goal}>Get every student at your school on PastPaperPrep. You introduce us, we do the rest.</p>
      <Rewards rows={[
        { points: `+${P.teacherCall}`, label: "A teacher signs up", note: "they get a free account for their subjects" },
        { points: `+${P.schoolPartnership}`, label: "Your school signs up", note: "Gold on its own" },
      ]} />
      <ol className={s.howTo}>
        <li><b>Find a teacher</b> who teaches one of your subjects.</li>
        <li><b>Send them the email below.</b> Edit it as you like.</li>
        <li><b>Send us their email or the subjects they teach</b> (several is fine). We set up their free account.</li>
      </ol>
      <h3 className={s.subhead}>Email to send</h3>
      <EditableCopy id="intro" initial={INTRO_EMAIL} copyLabel="Copy email" pre />
      <Tips tips={tips} />
      {intro ? (
        <p className={s.okText}>{intro.status === "approved" ? "Your teacher is set up and counted. Thank you!" : "Sent. We’ll set up their free account."}</p>
      ) : (
        <form className={s.logOther} onSubmit={(event) => { event.preventDefault(); run(() => sendAmbassadorClaim({ activity: "teacher_intro", note })); }}>
          <label htmlFor="hub-teacher">Teacher’s email or the subjects they teach</label>
          <div className={s.inline}>
            <input id="hub-teacher" type="text" maxLength={300} required placeholder="e.g. teacher@school.org, IB Chemistry HL" value={note} onChange={(event) => setNote(event.target.value)} />
            <button type="submit" className="button secondary" disabled={pending || !note.trim()}>Send</button>
          </div>
          {result && !result.ok ? <p className={s.error} role="alert">{result.message}</p> : null}
        </form>
      )}
    </>
  );
}

function FeedbackMission({ tips }: { tips: HubItem[] }) {
  const [note, setNote] = useState("");
  const { pending, result, run } = useHubAction();
  return (
    <>
      <p className={s.lead}><b>+{P.feedback}</b> when we act on it. <b>+{P.ideaShipped}</b> when we ship your idea.</p>
      <Tips tips={tips} />
      <form className={s.feedback} onSubmit={(event) => { event.preventDefault(); run(() => sendAmbassadorClaim({ activity: "feedback", note }), (next) => { if (next.ok) setNote(""); }); }}>
        <label className={s.srOnly} htmlFor="hub-feedback">Your feedback</label>
        <textarea id="hub-feedback" rows={3} maxLength={500} required placeholder="What should we fix or build?" value={note} onChange={(event) => setNote(event.target.value)} />
        <div className={s.feedbackFoot}>
          {result ? <span className={result.ok ? s.okText : s.error} role="status">{result.message}</span> : <span className={s.muted}>Or email hello@pastpaperprep.com</span>}
          <button type="submit" className="button primary" disabled={pending || !note.trim()}>Send</button>
        </div>
      </form>
    </>
  );
}

/** The missions are examples: anything else that spreads the word, described in a line, earns a bonus. */
function OwnIdeaMission() {
  const [note, setNote] = useState("");
  const [link, setLink] = useState("");
  const { pending, result, run } = useHubAction();
  return (
    <>
      <p className={s.goal}>The missions above are just examples. Got another idea? Go for it, then tell us what you did and we’ll reward it.</p>
      <form className={s.feedback} onSubmit={(event) => { event.preventDefault(); run(() => sendAmbassadorClaim({ activity: "other", note, link }), (next) => { if (next.ok) { setNote(""); setLink(""); } }); }}>
        <label className={s.srOnly} htmlFor="hub-own">What you did</label>
        <textarea id="hub-own" rows={3} maxLength={500} required placeholder="What did you do? e.g. put up posters in the library" value={note} onChange={(event) => setNote(event.target.value)} />
        <div className={s.inline}>
          <label className={s.srOnly} htmlFor="hub-own-link">Link (optional)</label>
          <input id="hub-own-link" type="url" inputMode="url" placeholder="Link or photo (optional)" value={link} onChange={(event) => setLink(event.target.value)} />
          <button type="submit" className="button primary" disabled={pending || !note.trim()}>Send</button>
        </div>
        {result ? <p className={result.ok ? s.okText : s.error} role="status">{result.message}</p> : null}
      </form>
    </>
  );
}

/* ---------------- side column ---------------- */

function LinkCard({ hub, discount }: { hub: Hub; discount: FriendDiscount }) {
  const code = hub.vanityCode ?? hub.linkCode;
  const url = code ? inviteUrl(SITE, code) : null;
  const { copied, copy } = useCopy();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(hub.vanityCode ?? "");
  const { pending, result, run } = useHubAction();
  return (
    <section className={s.card} aria-labelledby="hub-link">
      <h2 id="hub-link" className={s.cardTitle}>Your link</h2>
      {editing ? (
        <form className={s.codeForm} onSubmit={(event) => { event.preventDefault(); run(() => saveAmbassadorCode(draft), (next) => { if (next.ok) setEditing(false); }); }}>
          <label className={s.srOnly} htmlFor="hub-code">Your code</label>
          <span className={s.codeField}>
            <span className={s.linkBase} aria-hidden="true">pastpaperprep.com/invite/</span>
            <input id="hub-code" value={draft} onChange={(event) => setDraft(event.target.value)} maxLength={20} autoComplete="off" spellCheck={false} placeholder="yourname" autoFocus />
          </span>
          <span className={s.codeActions}>
            <button type="submit" className="button primary" disabled={pending || !draft.trim()}>Save</button>
            <button type="button" className={s.ghost} onClick={() => { setEditing(false); setDraft(hub.vanityCode ?? ""); }}>Cancel</button>
          </span>
          {hub.vanityCode ? <small className={s.muted}>Your old link stops working.</small> : null}
          {result && !result.ok ? <p className={s.error} role="alert">{result.message}</p> : null}
        </form>
      ) : url ? (
        <>
          <div className={s.link}>
            <span className={s.linkText} title={url}>
              <span className={s.linkBase}>pastpaperprep.com/invite/</span>
              <span className={s.linkCode}>{code}</span>
            </span>
            <button type="button" className="button primary" onClick={() => copy("link", url)}>
              {copied === "link" ? <Check weight="bold" /> : <Copy weight="bold" />}{copied === "link" ? "Copied" : "Copy"}
            </button>
          </div>
          <button type="button" className={s.textButton} onClick={() => setEditing(true)}>
            <PencilSimple weight="bold" aria-hidden="true" />{hub.vanityCode ? "Change code" : "Pick a short code"}
          </button>
        </>
      ) : <p className={s.muted}>Your link isn’t ready yet. Refresh in a moment.</p>}
      <dl className={s.counts}>
        <div><dt>Signed up</dt><dd>{hub.signedUp}</dd></div>
        <div><dt>Practising</dt><dd>{hub.practising}</dd></div>
        <div><dt>Bought</dt><dd>{hub.bought}</dd></div>
      </dl>
      {discount.monthly || discount.annual ? (
        <div className={s.gift}>
          <Gift weight="bold" aria-hidden="true" />
          <p>
            <b>Your friends save</b>
            {discount.monthly ? <span><b>{AMBASSADOR_FRIEND_DISCOUNT.monthly}%</b> off a first month</span> : null}
            {discount.annual ? <span><b>{AMBASSADOR_FRIEND_DISCOUNT.annual}%</b> off a first year</span> : null}
            <small>Automatic with your link</small>
          </p>
        </div>
      ) : null}
    </section>
  );
}

function RecentPoints({ hub }: { hub: Hub }) {
  if (!hub.recent.length) return null;
  return (
    <section className={s.card} aria-labelledby="hub-recent">
      <h2 id="hub-recent" className={s.cardTitle}>Recent points</h2>
      <ul className={s.ledger}>
        {hub.recent.map((event, index) => (
          <li key={`${event.kind}-${event.at}-${index}`}><span>{EVENT_LABELS[event.kind] ?? "Points"}</span><b data-negative={event.points < 0 ? "" : undefined}>{event.points > 0 ? `+${event.points}` : event.points}</b></li>
        ))}
      </ul>
    </section>
  );
}

const POINT_ROWS: [string, number | string][] = [
  ["Friend practises 10 questions", P.friendPractised],
  ["Friend buys a plan", P.friendBought],
  [`Reddit reply (${AMBASSADOR_LIMITS.redditRepliesPerMonth} a month)`, P.redditReply],
  [`Reddit post (${AMBASSADOR_LIMITS.redditPostsPerWeek} a week)`, P.redditPost],
  [`TikTok or Instagram post (${AMBASSADOR_LIMITS.socialPostsPerWeek} a week)`, P.socialPost],
  ["Feedback we act on", P.feedback],
  ["Idea we ship", P.ideaShipped],
  ["Teacher signs up", P.teacherCall],
  ["School partnership", P.schoolPartnership],
  ["Your own idea", "Bonus"],
];

function PointsTable() {
  return (
    <details className={s.card} name="ambassador-points">
      <summary className={s.cardSummary}>How points work<CaretDown weight="bold" aria-hidden="true" /></summary>
      <table className={s.table}>
        <tbody>{POINT_ROWS.map(([label, points]) => <tr key={label}><td>{label}</td><td>{points}</td></tr>)}</tbody>
      </table>
      <p className={s.muted}>{AMBASSADOR_MONTHLY_MINIMUM} points a month keep your subjects. We check claims within a few days; a friend’s purchase counts after 14 days.</p>
    </details>
  );
}
