import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';

const student = '00000000-0000-0000-0000-000000000001';
const other = '00000000-0000-0000-0000-000000000002';
const unconfirmed = '00000000-0000-0000-0000-000000000003';
const paid = '00000000-0000-0000-0000-000000000004';
const hash = (n) => n.toString(16).padStart(64, '0');

async function setup() {
  const db = new PGlite();
  await db.exec(`
    create role service_role bypassrls; create role anon; create role authenticated;
    create schema auth;
    create table auth.users(id uuid primary key, email_confirmed_at timestamptz);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    create function auth.role() returns text language sql stable as $$ select nullif(current_setting('request.jwt.claim.role', true), '') $$;
    insert into auth.users values ('${student}', now()), ('${other}', now()), ('${unconfirmed}', null), ('${paid}', now());
    create table public.entitlements(user_id uuid, product_id text);
    create table public.stripe_subscriptions(user_id uuid);
    insert into public.entitlements values ('${paid}', 'bank_ib_hl');
    grant usage on schema public to anon, authenticated, service_role;
  `);
  await db.exec(await readFile(new URL('../migrations/20261206000000_parent_pay_links_and_updates.sql', import.meta.url), 'utf8'));
  return db;
}

const as = async (db, role, sub = '') => {
  await db.exec('reset role');
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [sub]);
  await db.query("select set_config('request.jwt.claim.role', $1, false)", [role]);
  await db.exec(`set role ${role}`);
};

const createLink = (db, user, n, cap = 40) => db.query(
  "select * from public.create_parent_pay_link($1, $2, 'bundle_all', 'monthly', '{}', 'Alex', 'pa•••@gmail.com', $3)",
  [user, hash(n), cap],
).then((result) => result.rows[0]);

test('a link starts one 3-day pass, once per account; a new link cancels the old one', async () => {
  const db = await setup();
  try {
    await as(db, 'service_role');
    const first = await createLink(db, student, 1);
    assert.ok(first.pass_expires_at, 'first link starts a pass');
    const hours = (new Date(first.pass_expires_at) - Date.now()) / 3_600_000;
    assert.ok(hours > 71.9 && hours <= 72);
    const second = await createLink(db, student, 2);
    assert.equal(second.pass_expires_at, null, 'no second pass');
    const links = (await db.query('select status from public.parent_pay_links where user_id = $1 order by created_at, status', [student])).rows.map((row) => row.status).sort();
    assert.deepEqual(links, ['cancelled', 'open']);
  } finally { await db.close(); }
});

test('no pass for unconfirmed email, past paid access, or over the daily cap', async () => {
  const db = await setup();
  try {
    await as(db, 'service_role');
    assert.equal((await createLink(db, unconfirmed, 1)).pass_expires_at, null);
    assert.equal((await createLink(db, paid, 2)).pass_expires_at, null);
    assert.equal((await createLink(db, student, 3, 0)).pass_expires_at, null, 'cap 0 gives no pass');
    assert.ok((await createLink(db, other, 4, 1)).pass_expires_at, 'link still works under the cap');
  } finally { await db.close(); }
});

test('link emails are capped at 3 per student per 7 days, only on open links', async () => {
  const db = await setup();
  try {
    await as(db, 'service_role');
    const link = await createLink(db, student, 1);
    const claim = async (id) => (await db.query('select public.claim_parent_pay_email($1, $2) as ok', [student, id])).rows[0].ok;
    assert.equal(await claim(link.link_id), true);
    assert.equal(await claim(link.link_id), true);
    const next = await createLink(db, student, 2);
    assert.equal(await claim(link.link_id), false, 'cancelled link');
    assert.equal(await claim(next.link_id), true);
    assert.equal(await claim(next.link_id), false, 'weekly cap across links');
    assert.equal((await db.query('select public.claim_parent_pay_email($1, $2) as ok', [other, next.link_id])).rows[0].ok, false, 'someone else\'s link');
  } finally { await db.close(); }
});

test('cancelling ends the pass the link started', async () => {
  const db = await setup();
  try {
    await as(db, 'service_role');
    await createLink(db, student, 1);
    assert.equal((await db.query('select public.cancel_parent_pay_link($1) as ok', [student])).rows[0].ok, true);
    assert.equal((await db.query('select public.cancel_parent_pay_link($1) as ok', [student])).rows[0].ok, false);
    const pass = (await db.query('select revoked_at from public.parent_access_passes where user_id = $1', [student])).rows[0];
    assert.ok(pass.revoked_at);
  } finally { await db.close(); }
});

test('students read only their own pass; anon and students cannot call the functions or touch links', async () => {
  const db = await setup();
  try {
    await as(db, 'service_role');
    await createLink(db, student, 1);
    await createLink(db, other, 2);
    await as(db, 'authenticated', student);
    assert.equal((await db.query('select * from public.parent_access_passes')).rows.length, 1);
    await assert.rejects(db.query('select * from public.parent_pay_links'), /permission denied/);
    await assert.rejects(db.query('select * from public.parent_updates'), /permission denied/);
    await assert.rejects(createLink(db, student, 3), /permission denied/);
    await as(db, 'anon');
    await assert.rejects(db.query('select * from public.parent_access_passes'), /permission denied/);
    await db.exec('reset role');
    const privileges = (await db.query(`select
      has_table_privilege('service_role', 'public.parent_access_passes', 'insert') as pass_insert,
      has_table_privilege('service_role', 'public.parent_pay_links', 'insert') as link_insert,
      has_table_privilege('authenticated', 'public.parent_access_passes', 'update') as student_update`)).rows[0];
    assert.deepEqual(privileges, { pass_insert: false, link_insert: false, student_update: false });
  } finally { await db.close(); }
});

test('parent updates: request, limit, confirm once, expired requests confirm nothing', async () => {
  const db = await setup();
  try {
    await as(db, 'service_role');
    const request = async (n, email = 'parent@example.com') => (await db.query(
      "select public.request_parent_updates($1, $2, 'Alex', 'Asia/Kolkata', $3, $4) as outcome",
      [student, email, hash(n), `unsubscribe-token-${String(n).padStart(20, '0')}`],
    )).rows[0].outcome;
    assert.equal(await request(1), 'ok');
    assert.equal(await request(2), 'ok');
    assert.equal(await request(3), 'ok');
    assert.equal(await request(4), 'limit');
    const confirm = async (n) => (await db.query('select public.confirm_parent_updates($1) as ok', [hash(n)])).rows[0].ok;
    assert.equal(await confirm(1), false, 'an earlier token is replaced');
    assert.equal(await confirm(3), true);
    assert.equal(await confirm(3), false, 'used once');
    assert.equal((await db.query('select status from public.parent_updates')).rows[0].status, 'active');

    await db.query("update public.parent_updates set confirm_window_start = now() - interval '8 days'");
    assert.equal(await request(5), 'already_active', 'same address, already on');
    assert.equal(await request(6, 'other@example.com'), 'ok');
    await db.query("update public.parent_updates set requested_at = now() - interval '8 days'");
    assert.equal(await confirm(6), false, 'expired request');
  } finally { await db.close(); }
});
