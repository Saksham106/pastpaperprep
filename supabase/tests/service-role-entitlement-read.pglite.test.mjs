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
    revoke all on table public.entitlements from anon, authenticated, service_role;
    insert into public.entitlements(user_id, product_id, status, source) values ('${student}', 'lifetime_all_access', 'active', 'stripe');
  `);
  return db;
}

const applyMigration = async (db) => db.exec(await readFile(new URL('../migrations/20261206020000_service_role_reads_entitlement_summary.sql', import.meta.url), 'utf8'));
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
