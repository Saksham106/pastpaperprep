import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';

const student = '00000000-0000-0000-0000-000000000001';
const other = '00000000-0000-0000-0000-000000000002';
const MIGRATIONS = ['20261204150000_practice_results.sql', '20261205010000_practice_results_correction.sql'];

async function setup(migrations = MIGRATIONS) {
  const db = new PGlite();
  await db.exec(`
    create role service_role bypassrls; create role anon; create role authenticated;
    create schema auth;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    insert into auth.users values ('${student}'), ('${other}');
    grant usage on schema public to anon, authenticated, service_role;
    create table public.attempts(id uuid primary key default gen_random_uuid(), user_id uuid not null, bank_slug text not null, question_id text not null, created_at timestamptz not null default now());
    create unique index attempts_user_bank_question_unique_idx on public.attempts(user_id, bank_slug, question_id);
  `);
  for (const file of migrations) await db.exec(await readFile(new URL(`../migrations/${file}`, import.meta.url), 'utf8'));
  return db;
}

const as = async (db, role, sub = '') => {
  await db.exec('reset role');
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [sub]);
  await db.exec(`set role ${role}`);
};
const self = async (db, grade, user = student, question = 'q1') => {
  await as(db, 'service_role');
  await db.query("select public.record_practice_result($1, 'igcse', $2, 'Vectors', 'self', $3)", [user, question, grade]);
};
const pepper = async (db, earned, available, grade) => {
  await as(db, 'service_role');
  await db.query("select public.record_practice_result($1, 'igcse', 'q1', 'Vectors', 'pepper', $2, $3, $4::smallint, '[]'::jsonb)", [student, grade, earned, available]);
};
const latest = async (db) => {
  await db.exec('reset role');
  return (await db.query("select source, grade from public.practice_results_latest where user_id = $1 and question_id = 'q1'", [student])).rows[0];
};
const count = async (db) => {
  await db.exec('reset role');
  return (await db.query('select count(*)::int as n from public.practice_results')).rows[0].n;
};

test('a correction after a Pepper score becomes the newest result (it used to revert after reload)', async () => {
  const before = await setup(MIGRATIONS.slice(0, 1));
  try {
    await self(before, 'missed');
    await pepper(before, 0, 5, 'missed');
    await self(before, 'got');
    // The reviewer's counterexample against the first migration alone.
    assert.deepEqual(await latest(before), { source: 'pepper', grade: 'missed' });
  } finally { await before.close(); }

  const db = await setup();
  try {
    await self(db, 'missed');
    await pepper(db, 0, 5, 'missed');
    await self(db, 'got');
    assert.deepEqual(await latest(db), { source: 'self', grade: 'got' });
    assert.equal(await count(db), 3);
  } finally { await db.close(); }
});

test('a quick change of mind replaces the newest self pick instead of adding a result', async () => {
  const db = await setup();
  try {
    await self(db, 'missed');
    await self(db, 'partly');
    await self(db, 'got');
    assert.deepEqual(await latest(db), { source: 'self', grade: 'got' });
    assert.equal(await count(db), 1);
    // Another student's pick is separate.
    await self(db, 'missed', other);
    assert.equal(await count(db), 2);
  } finally { await db.close(); }
});

test('a pick older than 30 minutes stays in the history and the new pick is added', async () => {
  const db = await setup();
  try {
    await self(db, 'missed');
    await db.exec("reset role; update public.practice_results set created_at = now() - interval '31 minutes'");
    await self(db, 'got');
    assert.equal(await count(db), 2);
    assert.deepEqual(await latest(db), { source: 'self', grade: 'got' });
  } finally { await db.close(); }
});

test('every result counts the question as practised once, so a Pepper mark before any reveal shows in progress', async () => {
  const db = await setup();
  try {
    await pepper(db, 3, 5, 'partly');
    await db.exec('reset role');
    const first = (await db.query('select user_id, question_id, created_at from public.attempts')).rows;
    assert.equal(first.length, 1);
    assert.equal(first[0].question_id, 'q1');
    await self(db, 'got');
    await self(db, 'got', student, 'q2');
    await db.exec('reset role');
    const all = (await db.query('select question_id, created_at from public.attempts order by question_id')).rows;
    assert.deepEqual(all.map((row) => row.question_id), ['q1', 'q2']);
    // The first practice time is kept.
    assert.deepEqual(all[0].created_at, first[0].created_at);
  } finally { await db.close(); }
});

test('students read only their own results and cannot write them', async () => {
  const db = await setup();
  try {
    await self(db, 'got');
    await self(db, 'missed', other);
    await as(db, 'authenticated', student);
    assert.deepEqual((await db.query('select user_id from public.practice_results')).rows, [{ user_id: student }]);
    await assert.rejects(db.query("select public.record_practice_result($1, 'igcse', 'q2', null, 'pepper', 'got', 5, 5::smallint, null)", [student]), /permission denied/);
    await assert.rejects(db.query("insert into public.practice_results (user_id, bank_slug, question_id, source, grade) values ($1, 'igcse', 'q3', 'self', 'got')", [student]), /permission denied/);
  } finally { await db.close(); }
});
