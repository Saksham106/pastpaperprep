import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';

const student = '00000000-0000-0000-0000-000000000001';
const other = '00000000-0000-0000-0000-000000000002';

async function setup() {
  const db = new PGlite();
  await db.exec(`
    create role service_role bypassrls; create role anon; create role authenticated;
    create schema auth;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    insert into auth.users values ('${student}'), ('${other}');
    grant usage on schema public to anon, authenticated, service_role;
  `);
  await db.exec(await readFile(new URL('../migrations/20261201000000_ambassador_applications.sql', import.meta.url), 'utf8'));
  return db;
}

const as = async (db, role, sub = '') => {
  await db.exec('reset role');
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [sub]);
  await db.exec(`set role ${role}`);
};

const answers = {
  name: '  Asha   Rao ', school: 'Example School', country: 'India', board: 'ib', year: 'DP1',
  exams: 2028, cohort: '25_to_100', pitch: 'I run the maths club at my school.', guardian: true,
};
const submit = (db, overrides = {}) => {
  const a = { ...answers, ...overrides };
  return db.query('select public.submit_ambassador_application($1, $2, $3, $4, $5, $6, $7, $8, $9) as result',
    [a.name, a.school, a.country, a.board, a.year, a.exams, a.cohort, a.pitch, a.guardian]);
};
const result = async (promise) => (await promise).rows[0].result;

test('a signed-in student applies once; the row belongs to their account', async () => {
  const db = await setup();
  try {
    await as(db, 'authenticated', student);
    assert.equal(await result(submit(db)), 'submitted');
    assert.equal(await result(submit(db, { school: 'Another School' })), 'already_applied');
    assert.equal((await db.query('select public.my_ambassador_application_status() as s')).rows[0].s, 'pending');
    await as(db, 'authenticated', other);
    assert.equal((await db.query('select public.my_ambassador_application_status() as s')).rows[0].s, null);
    await db.exec('reset role');
    assert.deepEqual((await db.query('select user_id, full_name, school, status from public.ambassador_applications')).rows,
      [{ user_id: student, full_name: 'Asha Rao', school: 'Example School', status: 'pending' }]);
  } finally { await db.close(); }
});

test('invalid, missing and NULL answers are refused', async () => {
  const db = await setup();
  try {
    await as(db, 'authenticated', student);
    for (const overrides of [
      { name: ' ' }, { school: null }, { country: 'x' }, { board: 'edexcel' }, { board: null }, { year: '' },
      { exams: 2025 }, { exams: null }, { cohort: 'huge' }, { pitch: 'short' }, { pitch: 'x'.repeat(601) },
      { guardian: false }, { guardian: null },
    ]) {
      await assert.rejects(submit(db, overrides), /invalid ambassador application/, JSON.stringify(overrides));
    }
    await db.exec('reset role');
    assert.equal((await db.query('select count(*)::int as n from public.ambassador_applications')).rows[0].n, 0);
  } finally { await db.close(); }
});

test('signed-out and anonymous callers cannot apply or read', async () => {
  const db = await setup();
  try {
    await as(db, 'authenticated', '');
    await assert.rejects(submit(db), /sign in to apply/);
    await as(db, 'anon');
    await assert.rejects(submit(db), /permission denied/);
    await assert.rejects(db.query('select public.my_ambassador_application_status()'), /permission denied/);
  } finally { await db.close(); }
});

test('students cannot touch the table directly; the service role can only record decisions', async () => {
  const db = await setup();
  try {
    await as(db, 'authenticated', student);
    await submit(db);
    await assert.rejects(db.query('select * from public.ambassador_applications'), /permission denied/);
    await assert.rejects(db.query("update public.ambassador_applications set status = 'accepted'"), /permission denied/);
    await assert.rejects(db.query('select public.ambassador_clean_text($1)', ['x']), /permission denied/);
    await as(db, 'service_role');
    await db.query("update public.ambassador_applications set status = 'accepted', reviewed_at = now()");
    await assert.rejects(db.query("update public.ambassador_applications set school = 'Changed'"), /permission denied/);
    await assert.rejects(db.query('delete from public.ambassador_applications'), /permission denied/);
    await assert.rejects(db.query(`insert into public.ambassador_applications (user_id, full_name, school, country, board, year_group, final_exams_year, cohort_size, pitch, guardian_ok) values ('${other}', 'Ab', 'School', 'India', 'ib', 'DP1', 2028, 'not_sure', 'twenty characters long!', true)`), /permission denied/);
    await as(db, 'authenticated', student);
    assert.equal((await db.query('select public.my_ambassador_application_status() as s')).rows[0].s, 'accepted');
  } finally { await db.close(); }
});
