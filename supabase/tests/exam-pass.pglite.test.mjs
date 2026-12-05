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
  for (const file of ['20261205000000_exam_pass.sql', '20261205020000_exam_pass_pricing.sql']) {
    const migration = (await readFile(new URL(`../migrations/${file}`, import.meta.url), 'utf8')).replace(/notify pgrst, 'reload schema';\s*/g, '');
    await db.exec(migration);
  }
  return db;
}

// Defaults: two banks for 7 months ($9 a month, $63), ending in 200 days.
const fulfil = (db, { user = USER, session = 'cs_1', pi = 'pi_1', product = 'exam_pass_banks', banks = ['ib-hl', 'igcse'], months = 7, amount = 6300, until = "now() + interval '200 days'", purchased = 'now()' } = {}) =>
  db.query(`select public.fulfill_exam_pass($1,$2,$3,$4,$5,'may-jun-2027',$6,$7,'usd',${until},${purchased}) as result`, [user, session, pi, product, banks, months, amount]);

test('exam pass fulfils once, grants until the session end and blocks a second pass and new subscriptions', async () => {
  const db = await setup();
  try {
    assert.equal((await fulfil(db)).rows[0].result, 'applied');
    assert.equal((await fulfil(db)).rows[0].result, 'duplicate');
    const row = (await db.query("select product_id, selected_bank_ids, status, source, source_reference, expires_at > now() + interval '199 days' as long from public.entitlements where user_id=$1", [USER])).rows[0];
    assert.deepEqual(row, { product_id: 'exam_pass_banks', selected_bank_ids: ['ib-hl', 'igcse'], status: 'active', source: 'stripe', source_reference: 'exam_pass:pi_1', long: true });
    // Same payment, different session (or user) is an identity conflict, never a second grant.
    await assert.rejects(fulfil(db, { session: 'cs_other' }));
    await assert.rejects(fulfil(db, { user: OTHER }));
    // A second banks pass while the first is current is refused.
    await assert.rejects(fulfil(db, { session: 'cs_2', pi: 'pi_2' }), /already current/);
    // Subscription checkout and add-on for a covered bank are blocked; an uncovered bank add-on is not.
    await db.exec(`insert into public.billing_checkout_reservations values ('${USER}','00000000-0000-0000-0000-0000000000aa',now()+interval '5 minutes',now())`);
    assert.equal((await db.query(`select public.confirm_billing_checkout($1,'00000000-0000-0000-0000-0000000000aa') as r`, [USER])).rows[0].r, false);
    assert.equal((await db.query(`select public.confirm_addon_billing_checkout($1,'00000000-0000-0000-0000-0000000000aa','bank_igcse') as r`, [USER])).rows[0].r, false);
    assert.equal((await db.query(`select public.confirm_addon_billing_checkout($1,'00000000-0000-0000-0000-0000000000aa','bank_ib_ai_hl') as r`, [USER])).rows[0].r, true);
  } finally { await db.close(); }
});

test('exam pass prices, months and shapes are checked again in SQL', async () => {
  const db = await setup();
  try {
    await assert.rejects(fulfil(db, { amount: 2900 }), /invalid exam pass payment/);
    await assert.rejects(fulfil(db, { product: 'exam_pass_all', banks: ['igcse'], amount: 12600 }), /invalid exam pass payment/);
    // Amount must be the pass total for the months; months stay within 1-36 and must reach the session end.
    await assert.rejects(fulfil(db, { months: 6, amount: 6300 }), /invalid exam pass payment/);
    // The first version's price (annual rate x months) is no longer accepted.
    await assert.rejects(fulfil(db, { amount: 4900 }), /invalid exam pass payment/);
    await assert.rejects(fulfil(db, { months: 0, amount: 0 }), /invalid exam pass payment/);
    await assert.rejects(fulfil(db, { months: 37, amount: 25900, until: "now() + interval '1100 days'" }), /invalid exam pass payment/);
    await assert.rejects(fulfil(db, { months: null }), /invalid exam pass payment/);
    await assert.rejects(fulfil(db, { months: 2, amount: 1400 }), /invalid exam pass payment/);
    await assert.rejects(fulfil(db, { banks: ['igcse', 'igcse'], amount: 6300 }), /invalid exam pass payment/);
    await assert.rejects(fulfil(db, { banks: ['nope'], amount: 3500 }), /invalid exam pass payment/);
    await assert.rejects(fulfil(db, { until: 'now() - interval \'1 day\'' }), /invalid exam pass payment/);
    await assert.rejects(db.query("select public.fulfill_exam_pass($1,'cs','pi','exam_pass_banks',array['igcse'],'may-jun-2027',1,500,'eur',now()+interval '1 day',now())", [USER]), /invalid exam pass payment/);
    for (const [banks, monthly] of [[['igcse'], 400], [['igcse', 'ib-hl', 'ib-sl'], 1000], [['igcse', 'ib-hl', 'ib-sl', 'ib-ai-hl', 'ib-ai-sl'], 1600]]) {
      assert.equal((await db.query('select public.exam_pass_monthly_cents($1,$2) as p', ['exam_pass_banks', banks])).rows[0].p, monthly);
    }
    assert.equal((await db.query("select public.exam_pass_monthly_cents('exam_pass_all',null) as p")).rows[0].p, 1800);
    // Short rates: $5 one bank, $9 two (+$3 a bank), $22 All Access; never above a year of annual; annual rate past a year.
    const total = async (product, banks, months) => (await db.query('select public.exam_pass_total_cents($1,$2,$3) as p', [product, banks, months])).rows[0].p;
    for (const [banks, rate] of [[['igcse'], 500], [['igcse', 'ib-hl'], 900], [['igcse', 'ib-hl', 'ib-sl'], 1200], [['igcse', 'ib-hl', 'ib-sl', 'ib-ai-hl', 'ib-ai-sl'], 1800]]) {
      assert.equal((await db.query('select public.exam_pass_short_rate_cents($1,$2) as p', ['exam_pass_banks', banks])).rows[0].p, rate);
    }
    assert.equal((await db.query("select public.exam_pass_short_rate_cents('exam_pass_all',null) as p")).rows[0].p, 2200);
    assert.deepEqual(await Promise.all([1, 7, 10, 12, 13, 31].map((m) => total('exam_pass_banks', ['igcse'], m))), [500, 3500, 4800, 4800, 5200, 12400]);
    assert.deepEqual(await Promise.all([7, 12, 31].map((m) => total('exam_pass_all', null, m))), [15400, 21600, 55800]);
    assert.equal(await total('exam_pass_banks', ['igcse'], 0), null);
    assert.equal(await total('exam_pass_banks', ['igcse'], 37), null);
    assert.equal(await total('exam_pass_all', ['igcse'], 7), null);
    assert.equal(await total('exam_pass_banks', null, 7), null);
    for (const fn of ['public.exam_pass_short_rate_cents(text,text[])', 'public.exam_pass_total_cents(text,text[],integer)']) {
      for (const role of ['anon', 'authenticated', 'public']) {
        if (role === 'public') continue;
        assert.equal((await db.query('select has_function_privilege($1,$2,\'execute\') as ok', [role, fn])).rows[0].ok, false, `${role} ${fn}`);
      }
      assert.equal((await db.query("select has_function_privilege('service_role',$1,'execute') as ok", [fn])).rows[0].ok, true, fn);
    }
    assert.equal((await fulfil(db, { product: 'exam_pass_all', banks: null, amount: 15400 })).rows[0].result, 'applied');
    assert.equal((await db.query("select months, amount_cents from public.exam_pass_purchases where product_id='exam_pass_all'")).rows[0].months, 7);
    assert.equal((await db.query("select selected_bank_ids from public.entitlements where product_id='exam_pass_all'")).rows[0].selected_bank_ids, null);
  } finally { await db.close(); }
});

test('refunds and disputes revoke a pass, before or after fulfilment, and an ended pass can be replaced', async () => {
  const db = await setup();
  try {
    assert.equal((await db.query("select public.revoke_exam_pass('pi_early','refunded') as r")).rows[0].r, 'unknown');
    assert.equal((await fulfil(db, { session: 'cs_early', pi: 'pi_early' })).rows[0].result, 'revoked');
    assert.equal((await db.query('select count(*)::int as n from public.entitlements')).rows[0].n, 0);

    assert.equal((await fulfil(db)).rows[0].result, 'applied');
    assert.equal((await db.query("select public.revoke_exam_pass('pi_1','disputed') as r")).rows[0].r, 'revoked');
    assert.equal((await db.query("select status from public.entitlements where user_id=$1", [USER])).rows[0].status, 'revoked');
    assert.equal((await db.query("select status from public.exam_pass_purchases where payment_intent_id='pi_1'")).rows[0].status, 'revoked');
    assert.equal((await db.query("select public.revoke_exam_pass('pi_1','refunded') as r")).rows[0].r, 'revoked');
    await assert.rejects(db.query("select public.revoke_exam_pass('pi_1','lost')"));

    // A revoked pass does not block a new purchase.
    assert.equal((await fulfil(db, { session: 'cs_3', pi: 'pi_3', banks: ['igcse'], amount: 3500 })).rows[0].result, 'applied');
    assert.deepEqual((await db.query("select status, selected_bank_ids from public.entitlements where user_id=$1", [USER])).rows[0], { status: 'active', selected_bank_ids: ['igcse'] });

    // A manual (support) grant of another product is untouched by a revocation.
    await db.exec(`insert into public.entitlements(user_id,product_id,status,starts_at,source) values ('${USER}','bundle_all','active',now(),'manual')`);
    await db.query("select public.revoke_exam_pass('pi_3','refunded')");
    assert.equal((await db.query("select status from public.entitlements where product_id='bundle_all'")).rows[0].status, 'active');
  } finally { await db.close(); }
});

test('exam pass rows obey the entitlement shape and only the service role can call the functions', async () => {
  const db = await setup();
  try {
    await assert.rejects(db.exec(`insert into public.entitlements(user_id,product_id,status,starts_at,source) values ('${USER}','exam_pass_banks','active',now(),'manual')`));
    await assert.rejects(db.exec(`insert into public.entitlements(user_id,product_id,selected_bank_ids,status,starts_at,source) values ('${USER}','exam_pass_all',array['igcse'],'active',now(),'manual')`));
    await db.exec(`insert into public.entitlements(user_id,product_id,selected_bank_ids,status,starts_at,source) values ('${USER}','exam_pass_banks',array['igcse'],'active',now(),'manual')`);
    await db.exec("set request.jwt.claim.role='authenticated'");
    await assert.rejects(fulfil(db, { user: OTHER }), /server-only/);
    await assert.rejects(db.query("select public.revoke_exam_pass('pi_x','refunded')"), /server-only/);
  } finally { await db.close(); }
});
