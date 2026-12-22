// Student, slip number and delete rules in a throwaway in-memory Postgres
import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import { test, before } from 'node:test'
import assert from 'node:assert/strict'

const db = new PGlite()
const U = { admin: 1, acct: 2, view: 3, staff: 4 }
const id = (k) => `00000000-0000-0000-0000-00000000000${U[k]}`
const sql = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8').replace(/create extension.*\n/, '')
const root = async (q, p = []) => (await db.query(q, p)).rows
const as = async (who, q, p = []) => {
  await db.exec(`set role ${who === 'anon' ? 'anon' : 'authenticated'}; set test.uid = '${U[who] ? id(who) : ''}'`)
  try { return (await db.query(q, p)).rows } finally { await db.exec('reset role') }
}
const pay = (who, i, contact = null) => as(who, `insert into transactions (id,date,type,amount,account_id,category_id,contact_id,description,party) values ($1,'2026-12-21','out',500,'acc-1000','acc-5600',$2,'Misc','Riyasat') returning slip_no`, [i, contact])

before(async () => {
  await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth;
    create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}');
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    grant usage on schema auth to anon, authenticated;
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    alter default privileges in schema public grant all on functions to anon, authenticated, service_role;`)
  await db.exec(sql('schema.sql')); await db.exec(sql('attendance.sql'))
  for (const k of Object.keys(U)) { await root('insert into auth.users values ($1,$2,$3)', [id(k), k + '@x.com', { full_name: k }]) }
  await db.exec(`update profiles set role = case full_name when 'acct' then 'accountant' when 'view' then 'viewer' when 'staff' then 'staff' else 'admin' end;
    insert into transactions (id,date,type,amount,account_id,category_id) values ('old1','2026-05-01','out',10,'acc-1000','acc-5000'),('old2','2026-05-02','in',20,'acc-1000','acc-4000')`)
  await db.exec(sql('students.sql')); await db.exec(sql('students.sql'))
})
test('old entries are kept and get slip numbers; new ones continue', async () => {
  const old = await root("select slip_no::int n, amount from transactions order by id"); assert.deepEqual(old.map((r) => r.n), [1, 2])
  assert.equal(Number((await pay('acct', 't1'))[0].slip_no), 3)
})
test('accountant adds and edits but cannot delete; admin can', async () => {
  await as('acct', "insert into contacts (id,name,stage,dob,documents) values ('s1','Test Student','inquiry','2004-01-02','[\"Passport\"]')")
  await as('acct', "update contacts set stage='applied' where id='s1'")
  await as('acct', "insert into contact_notes (id,contact_id,body) values ('n1','s1','Called')")
  assert.equal((await root("select author from contact_notes"))[0].author, 'acct')
  assert.equal((await as('acct', "delete from transactions where id='t1' returning id")).length, 0)
  assert.equal((await as('acct', "delete from contacts where id='s1' returning id")).length, 0)
  assert.equal((await as('admin', "delete from transactions where id='t1' returning id")).length, 1)
  assert.equal((await root("select old_row->>'party' p from audit_log where table_name='transactions' and action='DELETE'"))[0].p, 'Riyasat')
})
test('deleting a student keeps payments, removes notes', async () => {
  await pay('admin', 't2', 's1'); await as('admin', "delete from contacts where id='s1'")
  assert.equal((await root("select contact_id from transactions where id='t2'"))[0].contact_id, null)
  assert.equal((await root('select * from contact_notes')).length, 0)
})
test('viewer reads only; team members and visitors see nothing', async () => {
  await root("insert into contacts (id,name) values ('s2','Two')")
  assert.equal((await as('view', 'select * from contacts')).length, 1)
  await assert.rejects(as('view', "insert into contacts (name) values ('x')"), /row-level security/)
  assert.equal((await as('staff', 'select * from contacts')).length, 0)
  await assert.rejects(as('anon', 'select * from contact_notes'), /permission denied/)
})
