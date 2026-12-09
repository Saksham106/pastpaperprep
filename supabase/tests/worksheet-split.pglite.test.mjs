import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';

const student = '00000000-0000-0000-0000-000000000001';
const other = '00000000-0000-0000-0000-000000000002';
const op = '11111111-1111-1111-1111-111111111111';
const op2 = '22222222-2222-2222-2222-222222222222';
const MIGRATIONS = ['20260924110000_saved_worksheets.sql', '20261208120000_saved_worksheet_splits.sql'];

async function setup() {
  const db = new PGlite();
  await db.exec(`
    create role service_role bypassrls; create role anon; create role authenticated;
    create schema auth;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth to anon, authenticated, service_role;
    grant execute on function auth.uid() to anon, authenticated, service_role;
    insert into auth.users values ('${student}'), ('${other}');
    grant usage on schema public to anon, authenticated, service_role;
  `);
  for (const file of MIGRATIONS) await db.exec(await readFile(new URL(`../migrations/${file}`, import.meta.url), 'utf8'));
  return db;
}

const as = async (db, role, sub = '') => {
  await db.exec('reset role');
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [sub]);
  await db.exec(`set role ${role}`);
};
const split = (db, { operation = op, titles = ['Mix (1 of 2)', 'Mix (2 of 2)'], parts = [['a', 'b'], ['c']], source = null, revision = null } = {}) =>
  db.query('select id, title, question_ids, revision, split_part from public.save_worksheet_split($1, $2, $3, $4::jsonb, $5, $6, $7)',
    [operation, 'ib-sl', titles, JSON.stringify(parts), 'questions', source, revision]);
const rows = async (db, user = student) => {
  await db.exec('reset role');
  return (await db.query('select title, question_ids, revision, split_part from public.saved_worksheets where user_id = $1 order by title', [user])).rows;
};
const errorCode = async (promise) => { try { await promise; return null; } catch (error) { return error.code; } };

test('creates every part in one call and a replay returns them without duplicating', async () => {
  const db = await setup();
  try {
    await as(db, 'authenticated', student);
    const first = (await split(db)).rows;
    assert.deepEqual(first.map((row) => [row.title, row.question_ids, row.split_part]), [['Mix (1 of 2)', ['a', 'b'], 1], ['Mix (2 of 2)', ['c'], 2]]);
    const again = (await split(db)).rows;
    assert.deepEqual(again.map((row) => row.id), first.map((row) => row.id));
    assert.equal((await rows(db)).length, 2);
  } finally { await db.close(); }
});

test('updates the edited set as part 1 only at its expected revision, all or nothing', async () => {
  const db = await setup();
  try {
    await as(db, 'authenticated', student);
    const source = (await db.query("insert into public.saved_worksheets (user_id, bank_slug, title, question_ids, content_mode) values ($1, 'ib-sl', 'Big set', '[\"a\"]', 'questions') returning id", [student])).rows[0].id;

    assert.equal(await errorCode(split(db, { source, revision: 7 })), '40001');
    assert.deepEqual(await rows(db), [{ title: 'Big set', question_ids: ['a'], revision: 1, split_part: null }]);

    await as(db, 'authenticated', student);
    const saved = (await split(db, { operation: op2, source, revision: 1, titles: ['Big set (1 of 2)', 'Big set (2 of 2)'] })).rows;
    assert.equal(saved[0].id, source);
    assert.deepEqual(await rows(db), [
      { title: 'Big set (1 of 2)', question_ids: ['a', 'b'], revision: 2, split_part: 1 },
      { title: 'Big set (2 of 2)', question_ids: ['c'], revision: 1, split_part: 2 },
    ]);
    // A replay after the revision moved on still returns the committed split.
    await as(db, 'authenticated', student);
    assert.equal((await split(db, { operation: op2, source, revision: 1 })).rows.length, 2);
    assert.equal((await rows(db)).length, 2);
  } finally { await db.close(); }
});

test('a part that breaks a rule rolls back the whole split', async () => {
  const db = await setup();
  try {
    await as(db, 'authenticated', student);
    const source = (await db.query("insert into public.saved_worksheets (user_id, bank_slug, title, question_ids, content_mode) values ($1, 'ib-sl', 'Big set', '[\"a\"]', 'questions') returning id", [student])).rows[0].id;
    const tooBig = Array.from({ length: 51 }, (_, index) => `q${index}`);
    assert.notEqual(await errorCode(split(db, { source, revision: 1, parts: [['a'], tooBig] })), null);
    assert.deepEqual(await rows(db), [{ title: 'Big set', question_ids: ['a'], revision: 1, split_part: null }]);
  } finally { await db.close(); }
});

test('cannot touch another student’s set and rejects malformed or anonymous calls', async () => {
  const db = await setup();
  try {
    await as(db, 'authenticated', other);
    const theirs = (await db.query("insert into public.saved_worksheets (user_id, bank_slug, title, question_ids, content_mode) values ($1, 'ib-sl', 'Theirs', '[\"z\"]', 'questions') returning id", [other])).rows[0].id;
    await as(db, 'authenticated', student);
    assert.equal(await errorCode(split(db, { source: theirs, revision: 1 })), '40001');
    assert.deepEqual((await rows(db, other)).map((row) => row.title), ['Theirs']);

    await as(db, 'authenticated', student);
    assert.equal(await errorCode(split(db, { titles: ['Only one'] })), '22023');
    assert.equal(await errorCode(split(db, { parts: [['a']], titles: ['One'] })), '22023');
    assert.equal(await errorCode(split(db, { source: theirs })), '22023');
    assert.equal(await errorCode(split(db, { operation: null })), '22023');

    await as(db, 'anon');
    assert.notEqual(await errorCode(split(db)), null);
    assert.equal((await rows(db)).length, 0);
  } finally { await db.close(); }
});
