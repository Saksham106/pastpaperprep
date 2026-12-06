import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';

const student = '00000000-0000-0000-0000-000000000001';

// Mirrors production: a postgres-owned table whose default privileges give service_role no SELECT.
async function setup() {
  const db = new PGlite();
  await db.exec(`
    create role service_role bypassrls; create role anon; create role authenticated;
    grant usage on schema public to anon, authenticated, service_role;
    create table public.entitlements(id uuid primary key default gen_random_uuid(), user_id uuid not null, product_id text not null, selected_bank_ids text[], status text not null, source text not null default 'stripe', starts_at timestamptz not null default now(), expires_at timestamptz);
    create table public.products(id text primary key, name text not null, active boolean not null default true, created_at timestamptz not null default now());
    create table public.attempts(id uuid primary key default gen_random_uuid(), user_id uuid not null, bank_slug text not null, question_id text not null, confidence text, correct boolean, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
    revoke all on table public.entitlements, public.products, public.attempts from anon, authenticated, service_role;
    insert into public.products values ('lifetime_all_access', 'Lifetime All Access');
    insert into public.attempts(user_id, bank_slug, question_id, confidence) values ('${student}', 'ib-hl', 'q1', 'sure');
    insert into public.entitlements(user_id, product_id, status, source) values ('${student}', 'lifetime_all_access', 'active', 'stripe');
  `);
  return db;
}

const migration = async (db, file) => db.exec(await readFile(new URL(`../migrations/${file}`, import.meta.url), 'utf8'));
const applyMigration = (db) => migration(db, '20261206020000_service_role_reads_entitlement_summary.sql');
const applyBoth = async (db) => { await applyMigration(db); await migration(db, '20261206030000_service_role_reads_access_and_practice.sql'); };
const asService = async (db, sql) => {
  await db.exec('reset role; set role service_role');
  try { return await db.query(sql, [student]); } finally { await db.exec('reset role'); }
};

test('without the grant, the reminder read is refused (the production failure)', async () => {
  const db = await setup();
  try {
    await assert.rejects(asService(db, 'select product_id, status, source, expires_at from public.entitlements where user_id = $1'), /permission denied/);
  } finally { await db.close(); }
});

test('service_role can read exactly the columns the reminder job and strip select', async () => {
  const db = await setup();
  try {
    await applyMigration(db);
    const { rows } = await asService(db, 'select product_id, status, source, expires_at from public.entitlements where user_id = $1');
    assert.deepEqual(rows, [{ product_id: 'lifetime_all_access', status: 'active', source: 'stripe', expires_at: null }]);
  } finally { await db.close(); }
});

test('the grant is read-only and limited to those columns', async () => {
  const db = await setup();
  try {
    await applyMigration(db);
    await assert.rejects(asService(db, 'select selected_bank_ids from public.entitlements where user_id = $1'), /permission denied/);
    await assert.rejects(asService(db, "update public.entitlements set status = 'revoked' where user_id = $1"), /permission denied/);
    await assert.rejects(asService(db, "insert into public.entitlements(user_id, product_id, status) values ($1, 'bundle_all', 'active')"), /permission denied/);
    await assert.rejects(asService(db, 'delete from public.entitlements where user_id = $1'), /permission denied/);
  } finally { await db.close(); }
});

test('parent pay can read the access columns and product names it embeds', async () => {
  const db = await setup();
  try {
    await applyBoth(db);
    const { rows } = await asService(db, 'select e.product_id, e.selected_bank_ids, e.status, e.starts_at is not null as started, e.expires_at, e.source, p.name from public.entitlements e join public.products p on p.id = e.product_id where e.user_id = $1');
    assert.deepEqual(rows, [{ product_id: 'lifetime_all_access', selected_bank_ids: null, status: 'active', started: true, expires_at: null, source: 'stripe', name: 'Lifetime All Access' }]);
  } finally { await db.close(); }
});

test('the parent weekly email can read practice rows, but not confidence or answers', async () => {
  const db = await setup();
  try {
    await applyBoth(db);
    const { rows } = await asService(db, 'select bank_slug, question_id from public.attempts where user_id = $1 order by created_at');
    assert.deepEqual(rows, [{ bank_slug: 'ib-hl', question_id: 'q1' }]);
    await assert.rejects(asService(db, 'select confidence from public.attempts where user_id = $1'), /permission denied/);
    await assert.rejects(asService(db, "update public.attempts set bank_slug = 'x' where user_id = $1"), /permission denied/);
    await assert.rejects(asService(db, "update public.products set name = 'x' where id = $1"), /permission denied/);
  } finally { await db.close(); }
});
