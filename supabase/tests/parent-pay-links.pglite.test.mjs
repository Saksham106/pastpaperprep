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
  await db.exec(await readFile(new URL('../migrations/20261207000000_parent_pay_exam_pass.sql', import.meta.url), 'utf8'));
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

test('cancelling ends the pass, even after a replacement link, and returns sessions to expire', async () => {
  const db = await setup();
  try {
    await as(db, 'service_role');
    const first = await createLink(db, student, 1);
    await db.query("update public.parent_pay_links set checkout_session_id = 'cs_test_first' where id = $1", [first.link_id]);
    const second = await createLink(db, student, 2);
    assert.equal(second.replaced_session_id, 'cs_test_first', 'the replaced link hands back its session');
    assert.equal((await db.query('select link_id from public.parent_access_passes where user_id = $1', [student])).rows[0].link_id, second.link_id, 'the pass follows the newest link');
    await db.query("update public.parent_pay_links set checkout_session_id = 'cs_test_second' where id = $1", [second.link_id]);
    const cancel = async () => (await db.query('select * from public.cancel_parent_pay_link($1)', [student])).rows[0];
    assert.deepEqual(await cancel(), { cancelled: true, checkout_session_id: 'cs_test_second' });
    assert.deepEqual(await cancel(), { cancelled: false, checkout_session_id: null });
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

test('a parent opt-out survives address changes and the student stopping, and old emails still unsubscribe', async () => {
  const db = await setup();
  try {
    await as(db, 'service_role');
    const token = (n) => `unsubscribe-token-${String(n).padStart(20, '0')}`;
    const request = async (n, email, user = student) => (await db.query(
      "select public.request_parent_updates($1, $2, 'Alex', 'UTC', $3, $4) as outcome", [user, email, hash(n), token(n)],
    )).rows[0].outcome;
    const stop = async (n) => (await db.query('select public.stop_parent_updates_by_parent($1) as ok', [token(n)])).rows[0].ok;
    const wanted = async (email, user = student) => (await db.query('select public.parent_update_still_wanted($1, $2) as ok', [user, email])).rows[0].ok;

    assert.equal(await request(1, 'mum@example.com'), 'ok');
    assert.equal((await db.query('select public.confirm_parent_updates($1) as ok', [hash(1)])).rows[0].ok, true);
    assert.equal(await wanted('MUM@example.com'), true);
    assert.equal(await request(2, 'dad@example.com'), 'ok', 'the student switches to another address');
    assert.equal(await wanted('mum@example.com'), false, 'the old address is no longer wanted');
    assert.equal(await stop(1), true, "mum's old email still unsubscribes her");
    assert.equal(await stop(99), false, 'unknown tokens do nothing');
    await db.query("update public.parent_updates set status = 'stopped', stopped_by = 'student', confirm_window_start = now() - interval '8 days'");
    assert.equal(await request(3, ' Mum@Example.com '), 'parent_stopped', 'neither switching nor the student stopping erases it');
    assert.equal(await request(4, 'mum@example.com', other), 'parent_stopped', 'no other account can ask her either');
    await db.exec('reset role');
    assert.equal((await db.query('select count(*)::int as n from public.parent_update_optouts')).rows[0].n, 1);
    assert.equal((await db.query("select count(*)::int as n from public.parent_update_optouts where email_hash like '%mum%'")).rows[0].n, 0, 'only a hash is kept');

    await as(db, 'service_role');
    assert.equal(await request(5, 'dad@example.com'), 'ok');
    assert.equal((await db.query('select public.confirm_parent_updates($1) as ok', [hash(5)])).rows[0].ok, true);
    assert.equal(await stop(5), true);
    assert.equal(await wanted('dad@example.com'), false, 'stopped right before a send goes out');
    assert.equal((await db.query('select status, stopped_by from public.parent_updates where user_id = $1', [student])).rows[0].stopped_by, 'parent');
  } finally { await db.close(); }
});

test('a definitely failed confirmation email ends the request and gives the attempt back', async () => {
  const db = await setup();
  try {
    await as(db, 'service_role');
    await db.query("select public.request_parent_updates($1, 'mum@example.com', 'Alex', 'UTC', $2, $3)", [student, hash(1), 'unsubscribe-token-00000000000000000001']);
    const fail = async (n) => (await db.query('select public.fail_parent_update_confirm($1, $2) as ok', [student, hash(n)])).rows[0].ok;
    assert.equal(await fail(2), false, 'only the request that was just made');
    assert.equal(await fail(1), true);
    assert.equal(await fail(1), false, 'once');
    const row = (await db.query('select status, confirm_sends, confirm_token_hash from public.parent_updates where user_id = $1', [student])).rows[0];
    assert.deepEqual(row, { status: 'stopped', confirm_sends: 0, confirm_token_hash: null });
    assert.equal((await db.query('select public.confirm_parent_updates($1) as ok', [hash(1)])).rows[0].ok, false);
  } finally { await db.close(); }
});

test('new consent tables and functions are server-only', async () => {
  const db = await setup();
  try {
    await as(db, 'authenticated', student);
    await assert.rejects(db.query('select * from public.parent_update_optouts'), /permission denied/);
    await assert.rejects(db.query('select * from public.parent_update_unsubscribe_tokens'), /permission denied/);
    await assert.rejects(db.query("select public.stop_parent_updates_by_parent('unsubscribe-token-00000000000000000001')"), /permission denied/);
    await assert.rejects(db.query("select public.parent_update_still_wanted($1, 'a@b.co')", [student]), /permission denied/);
    await as(db, 'anon');
    await assert.rejects(db.query("select public.fail_parent_update_confirm($1, $2)", [student, hash(1)]), /permission denied/);
    await db.exec('reset role');
    const privileges = (await db.query(`select
      has_table_privilege('service_role', 'public.parent_update_optouts', 'delete') as optout_delete,
      has_table_privilege('service_role', 'public.parent_update_unsubscribe_tokens', 'select') as token_select`)).rows[0];
    assert.deepEqual(privileges, { optout_delete: false, token_select: false });
  } finally { await db.close(); }
});

test('an exam pass link stores its session, and its 3-day pass opens the same banks', async () => {
  const db = await setup();
  try {
    await as(db, 'service_role');
    const banks = (await db.query(
      "select * from public.create_parent_pay_link($1, $2, 'exam_pass_banks', 'one_time', '{ib-hl,ib-physics-hl}', 'Alex', null, 40, 'may-jun-2027')",
      [student, hash(1)],
    )).rows[0];
    assert.ok(banks.pass_expires_at, 'the first link still starts a pass');
    const link = (await db.query('select product_id, billing_interval, pass_session, selected_bank_ids from public.parent_pay_links where id = $1', [banks.link_id])).rows[0];
    assert.deepEqual(link, { product_id: 'exam_pass_banks', billing_interval: 'one_time', pass_session: 'may-jun-2027', selected_bank_ids: ['ib-hl', 'ib-physics-hl'] });
    const pass = (await db.query('select product_id, selected_bank_ids from public.parent_access_passes where user_id = $1', [student])).rows[0];
    assert.deepEqual(pass, { product_id: 'bundle_custom', selected_bank_ids: ['ib-hl', 'ib-physics-hl'] });

    await db.query("select * from public.create_parent_pay_link($1, $2, 'exam_pass_all', 'one_time', '{}', null, null, 40, 'oct-nov-2027')", [other, hash(2)]);
    assert.equal((await db.query('select product_id from public.parent_access_passes where user_id = $1', [other])).rows[0].product_id, 'bundle_all');

    // Subscription links still work without a session.
    const subscription = await createLink(db, student, 3);
    assert.ok(subscription.link_id);
  } finally { await db.close(); }
});

test('pass links must be whole: product, one_time and a session together', async () => {
  const db = await setup();
  try {
    await as(db, 'service_role');
    const bad = [
      ["exam_pass_all", "one_time", "{}", null],
      ["exam_pass_all", "monthly", "{}", "may-jun-2027"],
      ["bundle_all", "one_time", "{}", "may-jun-2027"],
      ["bundle_all", "monthly", "{}", "may-jun-2027"],
      ["exam_pass_banks", "one_time", "{}", "may-jun-2027"],
      ["exam_pass_all", "one_time", "{ib-hl}", "may-jun-2027"],
      ["exam_pass_all", "one_time", "{}", "june-2027"],
    ];
    let n = 10;
    for (const [product, interval, bankIds, session] of bad) {
      await assert.rejects(
        db.query('select * from public.create_parent_pay_link($1, $2, $3, $4, $5, null, null, 40, $6)', [student, hash(n++), product, interval, bankIds, session]),
        /check constraint/, `${product} ${interval} ${bankIds} ${session}`,
      );
    }
  } finally { await db.close(); }
});

test('the new link function is server-only', async () => {
  const db = await setup();
  try {
    const rows = (await db.query(`select
      has_function_privilege('anon', 'public.create_parent_pay_link(uuid, text, text, text, text[], text, text, integer, text)', 'execute') as anon,
      has_function_privilege('authenticated', 'public.create_parent_pay_link(uuid, text, text, text, text[], text, text, integer, text)', 'execute') as authed,
      has_function_privilege('service_role', 'public.create_parent_pay_link(uuid, text, text, text, text[], text, text, integer, text)', 'execute') as service,
      (select count(*)::int from pg_proc where proname = 'create_parent_pay_link') as versions`)).rows[0];
    assert.deepEqual(rows, { anon: false, authed: false, service: true, versions: 1 });
  } finally { await db.close(); }
});
