// Runs the real SQL in a throwaway in-memory Postgres: npm run test:db
import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import { test, before } from 'node:test'
import assert from 'node:assert/strict'

const db = new PGlite()
const U = { admin: '00000000-0000-0000-0000-000000000001', ali: '00000000-0000-0000-0000-000000000002', sana: '00000000-0000-0000-0000-000000000003', wait: '00000000-0000-0000-0000-000000000004' }
const as = async (who, sql, params = []) => {
  await db.exec(`set role ${who === 'anon' ? 'anon' : 'authenticated'}; set test.uid = '${U[who] || ''}'`)
  try { return (await db.query(sql, params)).rows } finally { await db.exec('reset role') }
}
const root = async (sql, params = []) => (await db.query(sql, params)).rows
const fails = (p, re) => assert.rejects(p, re)
const DAY = '2026-12-21' // a Monday
const save = (user, day, tin, out = null) => as('admin', 'select admin_save_attendance($1,$2,$3,$4,null)', [U[user], day, tin, out])
const rec = async (user, day = DAY) => (await root('select * from attendance where user_id=$1 and day=$2', [U[user], day]))[0]

before(async () => {
  await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth;
    create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}');
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    grant usage on schema auth to anon, authenticated;
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    alter default privileges in schema public grant all on functions to anon, authenticated, service_role;`)
  await db.exec(readFileSync(new URL('../schema.sql', import.meta.url), 'utf8').replace(/create extension.*\n/, ''))
  for (const [k, id] of Object.entries(U)) await db.query('insert into auth.users values ($1,$2,$3)', [id, k + '@x.com', { full_name: { admin: 'Arsal Javed', ali: 'Ali Khan', sana: 'Sana Noor', wait: 'New Person' }[k] }])
  const sql = readFileSync(new URL('../attendance.sql', import.meta.url), 'utf8')
  await db.exec(sql); await db.exec(sql) // must be safe to run twice
  await db.exec(`update profiles set role='staff' where id in ('${U.ali}','${U.sana}'); update attendance_settings set fine_amount = 500`)
})

test('late rule: 10:00 on time, 10:01 late, Sunday never late, grace respected', async () => {
  const late = async (t) => (await root('select late_minutes_for($1::timestamptz) m', [t]))[0].m
  assert.equal(await late('2026-12-21 09:30+05'), 0)
  assert.equal(await late('2026-12-21 10:00:59+05'), 0)
  assert.equal(await late('2026-12-21 10:01+05'), 1)
  assert.equal(await late('2026-12-21 13:30+05'), 210)
  assert.equal(await late('2026-12-20 13:30+05'), 0)
  await root('update attendance_settings set grace_minutes = 15')
  assert.equal(await late('2026-12-21 10:15+05'), 0)
  assert.equal(await late('2026-12-21 10:16+05'), 16)
  await root('update attendance_settings set grace_minutes = 0')
})
test('check in uses server time, once a day; check out once', async () => {
  await as('ali', 'select check_in()')
  const [a] = await root('select *, abs(extract(epoch from now() - check_in)) < 10 as fresh, late_minutes_for(check_in) exp from attendance where user_id=$1', [U.ali])
  assert.ok(a.fresh); assert.equal(a.member_name, 'Ali Khan'); assert.equal(a.late_minutes, a.exp)
  assert.equal(Number(a.fine), a.exp > 0 ? 500 : 0); assert.equal(a.fine_status, a.exp > 0 ? 'due' : 'none')
  await as('ali', 'select check_in()')
  assert.equal((await root('select count(*)::int n from attendance'))[0].n, 1)
  await as('ali', 'select check_out()')
  await fails(as('ali', 'select check_out()'), /already checked out/)
  await root('delete from attendance')
})
test('staff cannot see the books or tamper with attendance', async () => {
  for (const t of ['accounts', 'transactions', 'contacts', 'journals', 'settings', 'audit_log']) assert.equal((await as('ali', `select * from ${t}`)).length, 0, t)
  await fails(as('ali', 'select * from attendance'), /permission denied/)
  await fails(as('ali', `insert into attendance (user_id, member_name, day, check_in) values ('${U.ali}','x','2026-12-21',now())`), /permission denied/)
  await fails(as('ali', 'select admin_save_attendance($1,$2,$3,null,null)', [U.ali, DAY, '09:00']), /Only an admin/)
  await as('ali', 'update attendance_settings set fine_amount = 0'); await as('ali', "update profiles set role='admin', full_name='Someone'")
  assert.equal(Number((await root('select fine_amount from attendance_settings'))[0].fine_amount), 500)
  assert.equal((await root('select role from profiles where id=$1', [U.ali]))[0].role, 'staff')
})
test('pending and signed-out people get nothing', async () => {
  await fails(as('wait', 'select check_in()'), /not active/)
  assert.equal((await as('wait', 'select * from team_members()')).length, 0)
  await fails(as('anon', 'select * from team_members()'), /permission denied/)
  await fails(as('anon', 'select check_in()'), /permission denied/)
})
test('everyone sees times; fines only to the person and admin', async () => {
  await save('ali', DAY, '10:20', '18:00'); await save('sana', DAY, '10:45')
  const rows = await as('ali', 'select * from attendance_log($1,$1)', [DAY])
  assert.equal(rows.length, 2)
  const sana = rows.find((r) => r.member_name === 'Sana Noor'), ali = rows.find((r) => r.member_name === 'Ali Khan')
  assert.equal(sana.late_minutes, 45); assert.equal(sana.fine, null); assert.equal(Number(ali.fine), 500)
  assert.equal(Number((await as('admin', 'select * from attendance_log($1,$1)', [DAY])).find((r) => r.member_name === 'Sana Noor').fine), 500)
})
test('collecting a fine posts Money In, undoing removes it', async () => {
  const { id } = await rec('ali')
  await fails(as('admin', "select admin_set_fine($1,'paid','acc-5000')", [id]), /where the money/)
  await as('admin', "select admin_set_fine($1,'paid','acc-1000')", [id])
  const [t] = await root("select * from transactions where reference='Attendance'")
  assert.equal(Number(t.amount), 500); assert.equal(t.category_id, 'acc-4950'); assert.match(t.description, /Ali Khan/)
  await fails(save('ali', DAY, '09:00'), /already settled/); await fails(as('admin', 'select admin_delete_attendance($1)', [id]), /already settled/)
  await as('admin', "select admin_set_fine($1,'waived')", [id])
  assert.equal((await root('select * from transactions')).length, 0); assert.equal((await rec('ali')).fine_status, 'waived')
  await as('admin', "select admin_set_fine($1,'paid','acc-1000')", [id])
  await as('admin', 'delete from transactions')
  assert.equal((await rec('ali')).fine_status, 'due')
})
test('raising the fine later does not change old fines; correcting to on time clears it', async () => {
  await root('update attendance_settings set fine_amount = 900')
  await save('ali', DAY, '10:25'); assert.equal(Number((await rec('ali')).fine), 500)
  await save('ali', DAY, '09:55'); const r = await rec('ali'); assert.equal(Number(r.fine), 0); assert.equal(r.fine_status, 'none')
})
test('disabled and untracked people cannot check in', async () => {
  await root("update profiles set role='disabled' where id=$1", [U.sana]); await fails(as('sana', 'select check_in()'), /not active/)
  await root("update profiles set role='staff', track_attendance=false where id=$1", [U.sana]); await fails(as('sana', 'select check_in()'), /not switched on/)
})
