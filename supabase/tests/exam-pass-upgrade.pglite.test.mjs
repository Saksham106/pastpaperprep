import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';

const USER = '00000000-0000-0000-0000-000000000001';
const OTHER = '00000000-0000-0000-0000-000000000002';

async function setup() {
  const db = new PGlite();
  await db.exec(`create role service_role; create role anon; create role authenticated; create schema auth;
    create function auth.role() returns text language sql stable as $$ select current_setting('request.jwt.claim.role',true) $$;
    create table auth.users(id uuid primary key);
    create table public.products(id text primary key, name text not null, active boolean not null default true);
    create function public.is_valid_custom_bank_ids(p text[]) returns boolean language sql immutable as $$
      select p is not null and cardinality(p) between 1 and 5
        and cardinality(p) = cardinality(array(select distinct x from unnest(p) x))
        and not exists (select 1 from unnest(p) x where x is null or x not in ('igcse','ib-hl','ib-sl','ib-ai-hl','ib-ai-sl','igcse-additional')) $$;
    create table public.entitlements(id uuid primary key default gen_random_uuid(), user_id uuid not null, product_id text not null references public.products(id),
      selected_bank_ids text[], status text not null, starts_at timestamptz not null, expires_at timestamptz, source text not null, source_reference text,
      created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique(user_id,product_id));
    create table public.stripe_subscriptions(user_id uuid, product_id text, selected_bank_ids text[], status text, starts_at timestamptz, expires_at timestamptz);
    create table public.billing_checkout_reservations(user_id uuid, intent_id uuid, expires_at timestamptz, updated_at timestamptz);
    insert into auth.users values ('${USER}'), ('${OTHER}');
    insert into public.products(id,name) values ('bundle_all','All'),('bundle_custom','Custom'),('bank_igcse','IGCSE'),('lifetime_all_access','Lifetime');
    set request.jwt.claim.role='service_role';`);
  for (const file of ['20261205000000_exam_pass.sql', '20261205020000_exam_pass_pricing.sql', '20261208000000_exam_pass_upgrades.sql', '20261208010000_exam_pass_upgrade_fixes.sql']) {
    const migration = (await readFile(new URL(`../migrations/${file}`, import.meta.url), 'utf8')).replace(/notify pgrst, 'reload schema';\s*/g, '');
    await db.exec(migration);
  }
  return db;
}

// A two-bank pass for 7 months ($63), ending in 200 days. Seven months: 1 bank $35, 2 $63, 3 $84, All Access $154.
async function withPass(db) {
  await db.query("select public.fulfill_exam_pass($1,'cs_pass','pi_pass','exam_pass_banks',array['ib-hl','igcse'],'may-jun-2027',7,6300,'usd',now() + interval '200 days',now())", [USER]);
  return (await db.query("select expires_at from public.entitlements where user_id=$1", [USER])).rows[0].expires_at;
}

const upgrade = (db, until, { user = USER, session = 'cs_u1', pi = 'pi_u1', base = 'pi_pass', from = ['ib-hl', 'igcse'], product = 'exam_pass_banks', banks = ['ib-hl', 'ib-sl', 'igcse'], months = 7, amount = 2100 } = {}) =>
  db.query("select public.upgrade_exam_pass($1,$2,$3,$4,'exam_pass_banks',$5,$6,$7,'may-jun-2027',$8,$9,'usd',$10,now()) as result", [user, session, pi, base, from, product, banks, months, amount, until]);
const ledger = async (db, pi) => (await db.query("select status, base_payment_intent_id from public.exam_pass_upgrades where payment_intent_id=$1", [pi])).rows;

const pass = async (db) => (await db.query("select product_id, selected_bank_ids, status, source_reference from public.entitlements where user_id=$1", [USER])).rows;

test('an upgrade adds banks for the difference, once, keeping the pass and its end date', async () => {
  const db = await setup();
  try {
    const until = await withPass(db);
    assert.equal((await upgrade(db, until)).rows[0].result, 'applied');
    assert.equal((await upgrade(db, until)).rows[0].result, 'duplicate');
    assert.deepEqual(await pass(db), [{ product_id: 'exam_pass_banks', selected_bank_ids: ['ib-hl', 'ib-sl', 'igcse'], status: 'active', source_reference: 'exam_pass:pi_pass' }]);
    const row = (await db.query("select base_payment_intent_id, from_selected_bank_ids, amount_cents, status from public.exam_pass_upgrades")).rows[0];
    assert.deepEqual(row, { base_payment_intent_id: 'pi_pass', from_selected_bank_ids: ['ib-hl', 'igcse'], amount_cents: 2100, status: 'paid' });
    // The same payment for another session or account is a conflict, never a second change.
    await assert.rejects(upgrade(db, until, { session: 'cs_other' }), /identity conflict/);
    // Priced against banks the pass no longer has: stale (support refunds), nothing changes.
    assert.equal((await upgrade(db, until, { session: 'cs_u2', pi: 'pi_u2', banks: ['ib-ai-hl', 'ib-hl', 'igcse'] })).rows[0].result, 'stale');
    // Then All Access: $154 - $84 = $70. The row becomes exam_pass_all and still points at the pass payment.
    assert.equal((await upgrade(db, until, { session: 'cs_u3', pi: 'pi_u3', from: ['ib-hl', 'ib-sl', 'igcse'], product: 'exam_pass_all', banks: null, amount: 7000 })).rows[0].result, 'applied');
    assert.deepEqual(await pass(db), [{ product_id: 'exam_pass_all', selected_bank_ids: null, status: 'active', source_reference: 'exam_pass:pi_pass' }]);
    assert.equal((await db.query("select expires_at = $1 as same from public.entitlements where user_id=$2", [until, USER])).rows[0].same, true);
  } finally { await db.close(); }
});

test('upgrade prices and shapes are checked again in SQL', async () => {
  const db = await setup();
  try {
    const until = await withPass(db);
    await assert.rejects(upgrade(db, until, { amount: 2000 }), /invalid exam pass upgrade/);
    // The full price of the bigger pass is not the difference.
    await assert.rejects(upgrade(db, until, { amount: 8400 }), /invalid exam pass upgrade/);
    // Must keep every current bank and add one; All Access takes no banks.
    await assert.rejects(upgrade(db, until, { banks: ['ib-sl', 'igcse'], amount: 0 }), /invalid exam pass upgrade/);
    await assert.rejects(upgrade(db, until, { banks: ['ib-hl', 'igcse'], amount: 0 }), /invalid exam pass upgrade/);
    await assert.rejects(upgrade(db, until, { product: 'exam_pass_all', banks: ['igcse'], amount: 9100 }), /invalid exam pass upgrade/);
    await assert.rejects(upgrade(db, until, { months: 6, amount: 1800 }), /invalid exam pass upgrade/);
    // Another account has no pass to upgrade.
    assert.equal((await upgrade(db, until, { user: OTHER, session: 'cs_o', pi: 'pi_o' })).rows[0].result, 'stale');
    // A different end date is a different pass.
    assert.equal((await db.query("select public.upgrade_exam_pass($1,'cs_x','pi_x','pi_pass','exam_pass_banks',array['ib-hl','igcse'],'exam_pass_banks',array['ib-hl','ib-sl','igcse'],'may-jun-2027',7,2100,'usd',now() + interval '201 days',now()) as r", [USER])).rows[0].r, 'stale');
    // The pass payment must look like one.
    await assert.rejects(upgrade(db, until, { base: 'not-a-payment' }), /invalid exam pass upgrade/);
  } finally { await db.close(); }
});

test('refunding an upgrade takes the pass back; refunding the pass ends it all', async () => {
  const db = await setup();
  try {
    const until = await withPass(db);
    // Refunded before fulfilment: never applied.
    await db.query("select public.revoke_exam_pass('pi_early','refunded')");
    assert.equal((await upgrade(db, until, { session: 'cs_early', pi: 'pi_early' })).rows[0].result, 'revoked');

    await upgrade(db, until);
    await upgrade(db, until, { session: 'cs_u3', pi: 'pi_u3', from: ['ib-hl', 'ib-sl', 'igcse'], product: 'exam_pass_all', banks: null, amount: 7000 });
    // Not the latest change: left for support.
    assert.equal((await db.query("select public.revoke_exam_pass('pi_u1','disputed') as r")).rows[0].r, 'manual');
    assert.equal((await pass(db))[0].product_id, 'exam_pass_all');
    // The latest one goes back to three banks.
    assert.equal((await db.query("select public.revoke_exam_pass('pi_u3','refunded') as r")).rows[0].r, 'revoked');
    assert.deepEqual((await pass(db))[0], { product_id: 'exam_pass_banks', selected_bank_ids: ['ib-hl', 'ib-sl', 'igcse'], status: 'active', source_reference: 'exam_pass:pi_pass' });
    assert.equal((await db.query("select public.revoke_exam_pass('pi_u3','refunded') as r")).rows[0].r, 'revoked');

    // The pass payment itself: the whole pass ends.
    assert.equal((await db.query("select public.revoke_exam_pass('pi_pass','refunded') as r")).rows[0].r, 'revoked');
    assert.equal((await pass(db))[0].status, 'revoked');
  } finally { await db.close(); }
});

test('an earlier upgrade refunds cleanly once it is the latest change again', async () => {
  const db = await setup();
  try {
    const until = await withPass(db);
    await upgrade(db, until);
    assert.equal((await db.query("select public.revoke_exam_pass('pi_u1','refunded') as r")).rows[0].r, 'revoked');
    assert.deepEqual((await pass(db))[0].selected_bank_ids, ['ib-hl', 'igcse']);
    assert.equal((await db.query("select status from public.exam_pass_upgrades where payment_intent_id='pi_u1'")).rows[0].status, 'revoked');
  } finally { await db.close(); }
});

test('only the service role can upgrade a pass or read upgrades', async () => {
  const db = await setup();
  try {
    const until = await withPass(db);
    for (const role of ['anon', 'authenticated']) {
      assert.equal((await db.query("select has_function_privilege($1,'public.upgrade_exam_pass(uuid,text,text,text,text,text[],text,text[],text,integer,integer,text,timestamptz,timestamptz)','execute') as ok", [role])).rows[0].ok, false);
      assert.equal((await db.query("select has_table_privilege($1,'public.exam_pass_upgrades','select') as ok", [role])).rows[0].ok, false);
      assert.equal((await db.query("select has_function_privilege($1,'public.current_exam_pass_payment(uuid)','execute') as ok", [role])).rows[0].ok, false);
    }
    await db.exec("set request.jwt.claim.role='authenticated'");
    await assert.rejects(upgrade(db, until), /server-only/);
  } finally { await db.close(); }
});

test('a paid upgrade that can\'t be applied is recorded for a refund, once', async () => {
  const db = await setup();
  try {
    const until = await withPass(db);
    assert.equal((await upgrade(db, until, { from: ['ib-hl', 'ib-sl'] })).rows[0].result, 'stale');
    assert.deepEqual(await ledger(db, 'pi_u1'), [{ status: 'refund_needed', base_payment_intent_id: 'pi_pass' }]);
    assert.equal((await upgrade(db, until, { from: ['ib-hl', 'ib-sl'] })).rows[0].result, 'duplicate');
    assert.equal((await db.query("select count(*)::int as n from public.exam_pass_upgrades")).rows[0].n, 1);
    assert.deepEqual((await pass(db))[0].selected_bank_ids, ['ib-hl', 'igcse']);
    // Support refunds it: recorded, the pass is untouched.
    assert.equal((await db.query("select public.revoke_exam_pass('pi_u1','refunded') as r")).rows[0].r, 'revoked');
    assert.deepEqual(await ledger(db, 'pi_u1'), [{ status: 'revoked', base_payment_intent_id: 'pi_pass' }]);
    assert.deepEqual((await pass(db))[0], { product_id: 'exam_pass_banks', selected_bank_ids: ['ib-hl', 'igcse'], status: 'active', source_reference: 'exam_pass:pi_pass' });
  } finally { await db.close(); }
});

test('an upgrade priced against an earlier pass never attaches to a replacement pass', async () => {
  const db = await setup();
  try {
    const until = await withPass(db);
    assert.equal((await db.query("select public.current_exam_pass_payment($1) as pi", [USER])).rows[0].pi, 'pi_pass');
    assert.equal((await db.query("select public.current_exam_pass_payment($1) as pi", [OTHER])).rows[0].pi, null);
    // The first pass is refunded and the same pass bought again; a delayed upgrade priced on the first one arrives.
    await db.query("select public.revoke_exam_pass('pi_pass','refunded')");
    await db.query("select public.fulfill_exam_pass($1,'cs_pass2','pi_pass2','exam_pass_banks',array['ib-hl','igcse'],'may-jun-2027',7,6300,'usd',$2,now())", [USER, until]);
    assert.equal((await db.query("select public.current_exam_pass_payment($1) as pi", [USER])).rows[0].pi, 'pi_pass2');
    assert.equal((await upgrade(db, until)).rows[0].result, 'stale');
    assert.deepEqual(await ledger(db, 'pi_u1'), [{ status: 'refund_needed', base_payment_intent_id: 'pi_pass' }]);
    assert.deepEqual((await pass(db))[0].selected_bank_ids, ['ib-hl', 'igcse']);
    assert.equal((await upgrade(db, until, { session: 'cs_u2', pi: 'pi_u2', base: 'pi_pass2' })).rows[0].result, 'applied');
  } finally { await db.close(); }
});

test('refunding an upgrade after its pass ended leaves a newer pass alone', async () => {
  const db = await setup();
  try {
    const until = await withPass(db);
    await upgrade(db, until, { from: ['ib-hl', 'igcse'], product: 'exam_pass_all', banks: null, amount: 9100 });
    // The All Access pass ends; a new bank pass for the next session takes the exam_pass_banks key.
    await db.query("update public.entitlements set expires_at = now() - interval '1 day' where user_id=$1", [USER]);
    await db.query("update public.exam_pass_upgrades set access_until = now() - interval '1 day', purchased_at = now() - interval '30 days'");
    await db.query("select public.fulfill_exam_pass($1,'cs_next','pi_next','exam_pass_banks',array['igcse'],'oct-nov-2027',7,3500,'usd',now() + interval '200 days',now())", [USER]);
    assert.equal((await db.query("select public.revoke_exam_pass('pi_u1','refunded') as r")).rows[0].r, 'revoked');
    const rows = (await db.query("select product_id, selected_bank_ids, status, source_reference from public.entitlements where user_id=$1 order by product_id", [USER])).rows;
    assert.deepEqual(rows, [
      { product_id: 'exam_pass_all', selected_bank_ids: null, status: 'active', source_reference: 'exam_pass:pi_pass' },
      { product_id: 'exam_pass_banks', selected_bank_ids: ['igcse'], status: 'active', source_reference: 'exam_pass:pi_next' },
    ]);
    assert.deepEqual(await ledger(db, 'pi_u1'), [{ status: 'revoked', base_payment_intent_id: 'pi_pass' }]);
  } finally { await db.close(); }
});
