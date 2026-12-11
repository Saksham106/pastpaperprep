import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';

const student = '00000000-0000-0000-0000-000000000001';

// Mirrors production: postgres-owned tables whose default privileges give service_role no SELECT.
async function setup() {
  const db = new PGlite();
  await db.exec(`
    create role service_role bypassrls; create role anon; create role authenticated;
    grant usage on schema public to anon, authenticated, service_role;
    create table public.attempts(id uuid primary key default gen_random_uuid(), user_id uuid not null, bank_slug text not null, question_id text not null, confidence text, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
    create table public.saved_worksheets(id uuid primary key default gen_random_uuid(), user_id uuid not null, bank_slug text not null, title text not null, question_ids text[] not null default '{}', created_at timestamptz not null default now(), updated_at timestamptz not null default now());
    revoke all on table public.attempts, public.saved_worksheets from anon, authenticated, service_role;
    insert into public.attempts(user_id, bank_slug, question_id, updated_at) values ('${student}', 'ib-hl', 'q1', '2026-12-01T10:00:00Z');
    insert into public.saved_worksheets(user_id, bank_slug, title, updated_at) values ('${student}', 'ib-hl', 'Vectors', '2026-12-03T10:00:00Z');
  `);
  return db;
}

const migration = async (db, file) => db.exec(await readFile(new URL(`../migrations/${file}`, import.meta.url), 'utf8'));
// Production already has 20261206030000's attempts grant (user_id, bank_slug, question_id, created_at).
const priorAttemptsGrant = 'grant select (user_id, bank_slug, question_id, created_at) on table public.attempts to service_role';
const applyAll = async (db) => {
  await db.exec(priorAttemptsGrant);
  await migration(db, '20261210120000_service_role_reads_study_activity.sql');
};
const asService = async (db, sql) => {
  await db.exec('reset role; set role service_role');
  try { return await db.query(sql, [student]); } finally { await db.exec('reset role'); }
};
// The exact read lastStudyActivity() makes against each table.
const latest = (table) => `select updated_at from public.${table} where user_id = $1 order by updated_at desc limit 1`;

test('without the grant, the cancel flow activity read is refused (the production failure)', async () => {
  const db = await setup();
  try {
    await db.exec(priorAttemptsGrant);
    await assert.rejects(asService(db, latest('attempts')), /permission denied/);
    await assert.rejects(asService(db, latest('saved_worksheets')), /permission denied/);
  } finally { await db.close(); }
});

test('service_role can read the latest activity from both tables', async () => {
  const db = await setup();
  try {
    await applyAll(db);
    const a = await asService(db, latest('attempts'));
    const w = await asService(db, latest('saved_worksheets'));
    assert.equal(a.rows[0].updated_at.toISOString(), '2026-12-01T10:00:00.000Z');
    assert.equal(w.rows[0].updated_at.toISOString(), '2026-12-03T10:00:00.000Z');
  } finally { await db.close(); }
});

test('the grant is read-only and limited to those columns', async () => {
  const db = await setup();
  try {
    await applyAll(db);
    await assert.rejects(asService(db, 'select title from public.saved_worksheets where user_id = $1'), /permission denied/);
    await assert.rejects(asService(db, 'select question_ids from public.saved_worksheets where user_id = $1'), /permission denied/);
    await assert.rejects(asService(db, 'select confidence from public.attempts where user_id = $1'), /permission denied/);
    await assert.rejects(asService(db, 'update public.saved_worksheets set updated_at = now() where user_id = $1'), /permission denied/);
    await assert.rejects(asService(db, 'update public.attempts set updated_at = now() where user_id = $1'), /permission denied/);
    await assert.rejects(asService(db, 'delete from public.saved_worksheets where user_id = $1'), /permission denied/);
  } finally { await db.close(); }
});
