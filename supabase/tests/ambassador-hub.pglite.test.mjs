import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';

const amb = '00000000-0000-0000-0000-00000000000a';
const pending = '00000000-0000-0000-0000-00000000000b';
const friends = Array.from({ length: 4 }, (_, i) => `00000000-0000-0000-0000-00000000010${i}`);
const AMB_CODE = 'c_' + 'a'.repeat(24);
const PENDING_CODE = 'c_' + 'b'.repeat(24);

async function setup() {
  const db = new PGlite();
  await db.exec(`
    create role service_role bypassrls; create role anon; create role authenticated;
    create schema auth;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema public to anon, authenticated, service_role;
    -- Minimal stand-ins for the tables the hub reads (columns it uses only).
    create table public.referral_partners (code text primary key, active boolean not null default true);
    create table public.customer_referral_links (user_id uuid primary key, code text not null unique);
    create table public.customer_referral_attributions (user_id uuid primary key, referrer_user_id uuid not null, source_code text);
    create table public.attempts (user_id uuid, bank_slug text, question_id text, created_at timestamptz not null default now());
    create table public.entitlements (user_id uuid, product_id text, status text, source text, starts_at timestamptz, updated_at timestamptz default now(), created_at timestamptz not null default now());
    insert into auth.users values ('${amb}'), ('${pending}') ${friends.map((id) => `, ('${id}')`).join('')};
    insert into public.referral_partners values ('tutorjo', true);
  `);
  await db.exec(await readFile(new URL('../migrations/20261201000000_ambassador_applications.sql', import.meta.url), 'utf8'));
  await db.exec(await readFile(new URL('../migrations/20261211000000_ambassador_hub.sql', import.meta.url), 'utf8'));
  await db.exec(await readFile(new URL('../migrations/20261211100000_ambassador_other_claims.sql', import.meta.url), 'utf8'));
  await db.exec(await readFile(new URL('../migrations/20261212000000_ambassador_durable_purchases.sql', import.meta.url), 'utf8'));
  await db.exec(`
    insert into public.ambassador_applications (user_id, full_name, school, country, board, year_group, final_exams_year, pitch, guardian_ok, status, reviewed_at)
    values ('${amb}', 'Maya Example', 'Example School', 'India', 'a_level', 'Y12', 2028, 'I run the maths club at my school.', true, 'accepted', now()),
           ('${pending}', 'Pat Example', 'Other School', 'India', 'ib', 'DP1', 2028, 'I run the maths club at my school.', true, 'pending', null);
    insert into public.customer_referral_links values ('${amb}', '${AMB_CODE}'), ('${pending}', '${PENDING_CODE}');
  `);
  return db;
}

const as = async (db, role, sub = '') => {
  await db.exec('reset role');
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [sub]);
  await db.exec(`set role ${role}`);
};
const one = async (db, sql, params = []) => Object.values((await db.query(sql, params)).rows[0])[0];
const hub = (db) => one(db, 'select public.my_ambassador_hub()');

test('only accepted ambassadors get a hub; it starts empty', async () => {
  const db = await setup();
  try {
    await as(db, 'authenticated', pending);
    assert.equal(await hub(db), null);
    await as(db, 'authenticated', '');
    assert.equal(await hub(db), null);
    await as(db, 'authenticated', amb);
    const h = await hub(db);
    assert.equal(h.link_code, AMB_CODE);
    assert.equal(h.board, 'a_level');
    assert.deepEqual([h.signed_up, h.practising, h.bought, h.points_total, h.points_month], [0, 0, 0, 0, 0]);
    await as(db, 'anon');
    await assert.rejects(db.query('select public.my_ambassador_hub()'), /permission denied/);
  } finally { await db.close(); }
});

test('referral points: 10 different questions = 1, a purchase kept past 14 days = 10; counts only', async () => {
  const db = await setup();
  try {
    await db.exec(`
      insert into public.customer_referral_attributions values
        ('${friends[0]}', '${amb}', '${AMB_CODE}'), ('${friends[1]}', '${amb}', '${AMB_CODE}'),
        ('${friends[2]}', '${amb}', '${AMB_CODE}'), ('${friends[3]}', '${amb}', '${AMB_CODE}');
      -- friend 0: 10 different questions (one repeated reveal doesn't count twice).
      insert into public.attempts select '${friends[0]}', 'igcse', 'q' || g, now() - interval '1 day' from generate_series(1, 10) g;
      -- friend 1: 9 different questions, one revealed twice.
      insert into public.attempts select '${friends[1]}', 'igcse', 'q' || g, now() from generate_series(1, 9) g;
      insert into public.attempts values ('${friends[1]}', 'igcse', 'q1', now());
      -- friend 2: bought 20 days ago and still active (counts); friend 3: bought 3 days ago (bought, no points yet).
      insert into public.entitlements values
        ('${friends[2]}', 'bank_igcse', 'active', 'stripe', now() - interval '20 days', now()),
        ('${friends[3]}', 'bank_igcse', 'active', 'stripe', now() - interval '3 days', now()),
        ('${friends[0]}', 'bundle_all', 'active', 'manual', now() - interval '30 days', now());
      -- The trigger records each first purchase as it happens; date them as if it had.
      update public.stripe_first_purchases set first_paid_at = now() - interval '20 days' where user_id = '${friends[2]}';
      update public.stripe_first_purchases set first_paid_at = now() - interval '3 days' where user_id = '${friends[3]}';
    `);
    await as(db, 'authenticated', amb);
    const h = await hub(db);
    assert.deepEqual([h.signed_up, h.practising, h.bought, h.points_total], [4, 1, 2, 11]);
    assert.deepEqual(h.recent.map((e) => [e.kind, e.points]).sort(), [['friend_bought', 10], ['friend_practised', 1]]);
    assert.ok(!JSON.stringify(h).includes(friends[0]), 'no friend ids in the hub');

    // A renewal rewrites starts_at; a cancellation after the refund window revokes the row. Neither takes points back.
    await db.exec('reset role');
    await db.exec(`update public.entitlements set starts_at = now(), updated_at = now() where user_id = '${friends[2]}'`);
    await db.exec(`update public.entitlements set status = 'revoked', updated_at = now() where user_id = '${friends[2]}'`);
    await as(db, 'authenticated', amb);
    assert.equal((await hub(db)).points_total, 11, 'renewal and later cancellation keep earned points');

    // A purchase refunded (revoked) inside the refund window earns nothing, even when the row is touched later.
    await db.exec('reset role');
    await db.exec(`update public.entitlements set status = 'revoked', updated_at = now() where user_id = '${friends[3]}'`);
    await db.exec(`update public.stripe_first_purchases set first_paid_at = now() - interval '30 days', lost_at = now() - interval '28 days' where user_id = '${friends[3]}'`);
    await db.exec(`update public.entitlements set status = 'revoked', updated_at = now() + interval '1 day' where user_id = '${friends[3]}'`);
    await as(db, 'authenticated', amb);
    assert.equal((await hub(db)).points_total, 11, 'a refunded purchase never turns into points');
  } finally { await db.close(); }
});

test('claims: ambassadors send and withdraw; the team approves into the ledger', async () => {
  const db = await setup();
  try {
    await db.exec(`insert into public.ambassador_hub_items (id, section, kind, title, url, board) values
      ('11111111-1111-1111-1111-111111111111', 'reddit', 'thread', 'A thread', 'https://example.com/t', 'a_level'),
      ('22222222-2222-2222-2222-222222222222', 'reddit', 'thread', 'IB only', 'https://example.com/u', 'ib'),
      ('33333333-3333-3333-3333-333333333333', 'reddit', 'thread', 'Retired', 'https://example.com/v', null)`);
    await db.exec(`update public.ambassador_hub_items set active = false where title = 'Retired'`);
    await as(db, 'authenticated', pending);
    assert.equal(await one(db, "select public.submit_ambassador_claim('reddit_reply', null, null, null)"), 'not_ambassador');

    await as(db, 'authenticated', amb);
    assert.deepEqual((await hub(db)).items.map((i) => i.title), ['A thread'], 'board-filtered, active only');
    const item = '11111111-1111-1111-1111-111111111111';
    assert.equal(await one(db, 'select public.submit_ambassador_claim($1, $2, $3, null)', ['reddit_reply', item, 'https://reddit.com/x']), 'sent');
    assert.equal(await one(db, 'select public.submit_ambassador_claim($1, $2, null, null)', ['reddit_reply', item]), 'already_sent');
    assert.equal(await one(db, "select public.submit_ambassador_claim('reddit_reply', null, 'http://insecure', null)"), 'invalid');
    assert.equal(await one(db, "select public.submit_ambassador_claim('points_please', null, null, null)"), 'invalid');
    assert.equal(await one(db, "select public.submit_ambassador_claim('subject_pick', null, null, null)"), 'invalid');
    assert.equal(await one(db, "select public.submit_ambassador_claim('reddit_reply', '33333333-3333-3333-3333-333333333333', null, null)"), 'invalid');
    const claimId = (await hub(db)).claims[0].id;
    // Ambassadors can't review or write points.
    await assert.rejects(db.query('select public.review_ambassador_claim($1, true, 50)', [claimId]), /permission denied/);
    await assert.rejects(db.query(`insert into public.ambassador_points (user_id, activity, points) values ('${amb}', 'bonus', 99)`), /permission denied/);

    // Withdraw, send again, then the team approves.
    assert.equal(await one(db, 'select public.withdraw_ambassador_claim($1)', [claimId]), true);
    assert.equal(await one(db, 'select public.submit_ambassador_claim($1, $2, null, null)', ['reddit_reply', item]), 'sent');
    const again = (await hub(db)).claims[0].id;
    await db.exec('reset role');
    await assert.rejects(db.query('select public.review_ambassador_claim($1, true, null)', [again]), /needs points/);
    assert.equal(await one(db, 'select public.review_ambassador_claim($1, true, 1)', [again]), 'approved');
    assert.equal(await one(db, 'select public.review_ambassador_claim($1, true, 1)', [again]), 'already_reviewed');
    await db.exec(`insert into public.ambassador_points (user_id, activity, points, note) values ('${amb}', 'school_partnership', 100, 'Signed')`);
    await as(db, 'authenticated', amb);
    const h = await hub(db);
    assert.equal(h.points_total, 101);
    assert.equal(h.points_month, 101);
    assert.equal(h.claims[0].status, 'approved');
    assert.equal(await one(db, 'select public.withdraw_ambassador_claim($1)', [again]), false, 'reviewed claims stay');
  } finally { await db.close(); }
});

test('own-idea claims need a description and pay out as a bonus', async () => {
  const db = await setup();
  try {
    await as(db, 'authenticated', amb);
    assert.equal(await one(db, "select public.submit_ambassador_claim('other', null, null, null)"), 'invalid');
    assert.equal(await one(db, "select public.submit_ambassador_claim('other', null, 'https://example.com/poster', 'Put up posters in the library')"), 'sent');
    assert.equal(await one(db, "select public.submit_ambassador_claim('other', null, null, 'Talked about it in assembly')"), 'sent', 'several ideas can wait at once');
    const [latest] = (await hub(db)).claims;
    assert.equal(latest.activity, 'other');
    await db.exec('reset role');
    assert.equal(await one(db, 'select public.review_ambassador_claim($1, true, 5)', [latest.id]), 'approved');
    assert.equal(await one(db, 'select activity from public.ambassador_points where claim_id = $1', [latest.id]), 'bonus');
    await as(db, 'authenticated', amb);
    assert.equal((await hub(db)).points_total, 5);
  } finally { await db.close(); }
});

test('vanity codes: one per ambassador, no clashes, resolve only while accepted', async () => {
  const db = await setup();
  try {
    await as(db, 'authenticated', pending);
    assert.equal(await one(db, "select public.claim_ambassador_code('pat')"), 'not_ambassador');
    await as(db, 'authenticated', amb);
    for (const [code, expected] of [
      ['ab', 'invalid'], ['c_' + 'a'.repeat(24), 'invalid'], ['9lives', 'invalid'], ['maya--x', 'invalid'], ['maya-', 'invalid'],
      ['x'.repeat(21), 'invalid'], ['Admin', 'reserved'], ['tutorjo', 'taken'], ['  Maya ', 'ok'], ['maya', 'ok'],
    ]) assert.equal(await one(db, 'select public.claim_ambassador_code($1)', [code]), expected, code);
    assert.equal((await hub(db)).vanity_code, 'maya');

    await db.exec('reset role');
    assert.equal(await one(db, "select public.resolve_ambassador_code('MAYA')"), AMB_CODE);
    // Another accepted ambassador can't take it; changing frees the old one.
    await db.exec(`update public.ambassador_applications set status = 'accepted' where user_id = '${pending}'`);
    await as(db, 'authenticated', pending);
    assert.equal(await one(db, "select public.claim_ambassador_code('maya')"), 'taken');
    await as(db, 'authenticated', amb);
    assert.equal(await one(db, "select public.claim_ambassador_code('maya-in')"), 'ok');
    await db.exec('reset role');
    assert.equal(await one(db, "select public.resolve_ambassador_code('maya')"), null);
    assert.equal(await one(db, "select public.resolve_ambassador_code('maya-in')"), AMB_CODE);
    // Programme ends → the code stops resolving.
    await db.exec(`update public.ambassador_applications set status = 'declined' where user_id = '${amb}'`);
    assert.equal(await one(db, "select public.resolve_ambassador_code('maya-in')"), null);
    await as(db, 'authenticated', amb);
    await assert.rejects(db.query("select public.resolve_ambassador_code('maya-in')"), /permission denied/);
  } finally { await db.close(); }
});

test('friend discount: first purchase by a friend of an accepted ambassador only', async () => {
  const db = await setup();
  try {
    await db.exec(`
      insert into public.customer_referral_attributions values ('${friends[0]}', '${amb}', '${AMB_CODE}'), ('${friends[1]}', '${pending}', '${PENDING_CODE}'), ('${friends[2]}', '${amb}', '${AMB_CODE}');
      insert into public.entitlements values ('${friends[2]}', 'bank_igcse', 'revoked', 'stripe', now() - interval '60 days', now());
    `);
    await as(db, 'service_role');
    const eligible = (id) => one(db, 'select public.ambassador_friend_discount_eligible($1)', [id]);
    assert.equal(await eligible(friends[0]), true);
    assert.equal(await eligible(friends[1]), false, 'referrer not accepted');
    assert.equal(await eligible(friends[2]), false, 'bought before');
    assert.equal(await eligible(friends[3]), false, 'not referred');
    // A past subscriber whose Stripe row was replaced by a manual grant still isn't a first-time buyer.
    await db.exec('reset role');
    await db.exec(`insert into public.customer_referral_attributions values ('${friends[3]}', '${amb}', '${AMB_CODE}')`);
    await db.exec(`insert into public.entitlements values ('${friends[3]}', 'bank_igcse', 'active', 'stripe', now() - interval '60 days', now())`);
    await db.exec(`update public.entitlements set source = 'manual' where user_id = '${friends[3]}'`);
    await as(db, 'service_role');
    assert.equal(await eligible(friends[3]), false, 'bought before, row since replaced');
    await as(db, 'authenticated', friends[0]);
    await assert.rejects(db.query('select public.ambassador_friend_discount_eligible($1)', [friends[0]]), /permission denied/);
  } finally { await db.close(); }
});
