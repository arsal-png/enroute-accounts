// The student team login: students and attendance only, never money
import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import { test, before } from 'node:test'
import assert from 'node:assert/strict'

const db = new PGlite()
const U = { admin: 1, acct: 2, view: 3, staff: 4, desk: 5, off: 6 }
const id = (k) => `00000000-0000-0000-0000-00000000000${U[k]}`
const sql = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8').replace(/create extension.*\n/, '')
const root = async (q, p = []) => (await db.query(q, p)).rows
const as = async (who, q, p = []) => {
  await db.exec(`set role ${who === 'anon' ? 'anon' : 'authenticated'}; set test.uid = '${U[who] ? id(who) : ''}'`)
  try { return (await db.query(q, p)).rows } finally { await db.exec('reset role') }
}
const save = async (who, sid, data) => (await as(who, 'select team_save_student($1,$2) id', [sid, JSON.stringify(data)]))[0].id

before(async () => {
  await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth;
    create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}');
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    grant usage on schema auth to anon, authenticated;
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    alter default privileges in schema public grant all on functions to anon, authenticated, service_role;`)
  for (const f of ['schema.sql', 'attendance.sql', 'students.sql', 'team.sql', 'team.sql']) await db.exec(sql(f))
  for (const k of Object.keys(U)) await root('insert into auth.users values ($1,$2,$3)', [id(k), k + '@x.com', { full_name: k }])
  await db.exec(`update profiles set role = case full_name when 'acct' then 'accountant' when 'view' then 'viewer' when 'staff' then 'staff' when 'desk' then 'counsellor' when 'off' then 'disabled' else 'admin' end;
    insert into contacts (id,name,kind,deal_value,commission,commission_to,notes) values ('s1','One','client',600000,50000,'Agent','secret'),('v1','Landlord','vendor',0,0,null,null);
    insert into transactions (id,date,type,amount,account_id,category_id,contact_id) values ('t1','2026-12-01','in',100,'acc-1000','acc-4000','s1');
    insert into contact_notes (contact_id,body) values ('v1','vendor note')`)
})
test('sees students without any money or office notes', async () => {
  const list = (await as('desk', 'select team_students() s'))[0].s
  assert.deepEqual(list.map((x) => x.name), ['One'])
  for (const k of ['deal_value', 'commission', 'commission_to', 'notes', 'status', 'created_by']) assert.ok(!(k in list[0]), k)
  assert.deepEqual((await as('desk', 'select team_student_notes() s'))[0].s, [])
})
test('cannot read or write any table directly', async () => {
  for (const t of ['contacts', 'transactions', 'accounts', 'journals', 'contact_notes', 'audit_log']) assert.equal((await as('desk', `select * from ${t}`)).length, 0, t)
  assert.equal((await as('desk', 'select * from profiles')).length, 1)
  await assert.rejects(as('desk', "insert into transactions (date,type,amount,account_id) values ('2026-12-01','in',1,'acc-1000')"), /row-level security/)
  await assert.rejects(as('desk', "insert into contacts (name) values ('x')"), /row-level security/)
  await as('desk', "update profiles set role='admin'"); await as('desk', "update contacts set deal_value=1"); await as('desk', 'delete from contacts')
  assert.equal((await root(`select role from profiles where id='${id('desk')}'`))[0].role, 'counsellor')
  assert.equal((await as('desk', 'select company_name from settings')).length, 1)
})
test('adds and edits students, but money fields are ignored', async () => {
  const n = await save('desk', null, { name: ' New ', stage: 'inquiry', dob: '2004-01-02', documents: ['CNIC'], deal_value: 5, commission: 5, kind: 'vendor' })
  let r = (await root('select * from contacts where id=$1', [n]))[0]
  assert.deepEqual([r.name, r.kind, +r.deal_value, +r.commission, r.documents, r.created_by], ['New', 'client', 0, 0, ['CNIC'], id('desk')])
  await save('desk', 's1', { stage: 'approved', deal_value: 1, notes: 'x', id: 'hack' })
  r = (await root("select * from contacts where id='s1'"))[0]
  assert.deepEqual([r.stage, r.status, +r.deal_value, +r.commission, r.notes, r.name], ['approved', 'completed', 600000, 50000, 'secret', 'One'])
  await save('desk', 's1', { documents: ['Passport'] }); assert.equal((await root("select stage from contacts where id='s1'"))[0].stage, 'approved')
  await save('desk', n, { dob: null }); assert.equal((await root('select dob from contacts where id=$1', [n]))[0].dob, null)
  await assert.rejects(save('desk', 'v1', { name: 'x' }), /not found/); await assert.rejects(save('desk', null, { name: ' ' }), /name/)
  await assert.rejects(save('desk', 's1', { documents: null }), /documents/)
})
test('adds notes in their own name', async () => {
  await as('desk', "select team_add_note('s1','Called')")
  assert.deepEqual(await root("select author, body from contact_notes where contact_id='s1'"), [{ author: 'desk', body: 'Called' }])
  await assert.rejects(as('desk', "select team_add_note('v1','x')"), /not found/)
})
test('nobody else can use the student team functions', async () => {
  for (const w of ['staff', 'off', 'view']) { await assert.rejects(as(w, 'select team_students()'), /do not have access/, w); await assert.rejects(save(w, null, { name: 'x' }), /do not have access/, w) }
  await assert.rejects(as('anon', 'select team_students()'), /permission denied/)
})
test('attendance works for the student team, without admin powers', async () => {
  await as('desk', 'select check_in()'); assert.equal((await as('desk', "select * from attendance_log('2020-01-01','2100-01-01')")).length, 1)
  assert.ok((await as('admin', 'select name from team_members()')).some((x) => x.name === 'desk'))
  await assert.rejects(as('desk', `select admin_save_attendance('${id('desk')}','2026-12-01','09:00',null,null)`), /Only an admin/)
})
