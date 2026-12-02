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
    create function public.set_updated_at() returns trigger language plpgsql as $$ begin new.updated_at = now(); return new; end $$;
  `);
  await db.exec(await readFile(new URL('../migrations/20261201010000_practice_preferences.sql', import.meta.url), 'utf8'));
  return db;
}

const as = async (db, role, sub = '') => {
  await db.exec('reset role');
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [sub]);
  await db.exec(`set role ${role}`);
};

test('a student reads and writes only their own preferences', async () => {
  const db = await setup();
  try {
    await as(db, 'authenticated', student);
    await db.query("insert into public.practice_preferences (user_id, exam_month) values ($1, '2027-05-01')", [student]);
    await db.query("update public.practice_preferences set streaks_enabled = false where user_id = $1", [student]);
    await assert.rejects(db.query("insert into public.practice_preferences (user_id) values ($1)", [other]), /row-level security/);

    await as(db, 'authenticated', other);
    assert.equal((await db.query('select * from public.practice_preferences')).rows.length, 0);
    const changed = await db.query("update public.practice_preferences set suggestions_enabled = false where user_id = $1 returning user_id", [student]);
    assert.equal(changed.rows.length, 0);

    await as(db, 'authenticated', student);
    const [row] = (await db.query('select exam_month::text, streaks_enabled, suggestions_enabled from public.practice_preferences')).rows;
    assert.deepEqual(row, { exam_month: '2027-05-01', streaks_enabled: false, suggestions_enabled: true });
  } finally { await db.close(); }
});

test('only the first of a month is stored, and anon cannot touch the table', async () => {
  const db = await setup();
  try {
    await as(db, 'authenticated', student);
    await assert.rejects(db.query("insert into public.practice_preferences (user_id, exam_month) values ($1, '2027-05-14')", [student]), /exam_month/);
    await as(db, 'anon');
    await assert.rejects(db.query('select * from public.practice_preferences'), /permission denied/);
    await db.exec('reset role');
    const privileges = (await db.query(`select
      has_table_privilege('service_role', 'public.practice_preferences', 'insert') as service_insert,
      has_table_privilege('service_role', 'public.practice_preferences', 'update') as service_update,
      has_table_privilege('authenticated', 'public.practice_preferences', 'delete') as student_delete`)).rows[0];
    assert.deepEqual(privileges, { service_insert: false, service_update: false, student_delete: false });
  } finally { await db.close(); }
});
