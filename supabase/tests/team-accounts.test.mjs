// The team-accounts Edge Function against a stand-in for Supabase
import { readFileSync } from 'node:fs'
import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { transformSync } from 'esbuild'

let people, calls, handler
globalThis.createClient = () => ({
  auth: { getUser: async (t) => ({ data: { user: people[t] ? { id: t } : null } }), admin: {
    createUser: async (u) => { calls.push(['create', u]); people.new = { id: 'new', role: 'pending', full_name: '' }; return { data: { user: { id: 'new' } }, error: null } },
    updateUserById: async (id, u) => { calls.push(['update', id, u]); return { error: u.email === 'taken@x.com' ? { message: 'Email already registered' } : null } } } },
  from: () => ({
    select: () => Object.assign(Promise.resolve({ data: Object.values(people) }), { eq: (_c, id) => ({ maybeSingle: async () => ({ data: people[id] || null }) }) }),
    update: (p) => ({ eq: async (_c, id) => { Object.assign(people[id], p); return { error: null } } }) }),
})
globalThis.Deno = { env: { get: () => 'x' }, serve: (h) => { handler = h } }
const src = readFileSync(new URL('../functions/team-accounts/index.ts', import.meta.url), 'utf8').replace(/^import .*\n/m, '')
new Function(transformSync(src, { loader: 'ts' }).code)()
const call = async (as, body) => { const r = await handler(new Request('http://x', { method: 'POST', headers: { Authorization: 'Bearer ' + as }, body: JSON.stringify(body) })); return [r.status, (await r.json()).error] }
beforeEach(() => { calls = []; people = { boss: { id: 'boss', role: 'admin', full_name: 'Boss' }, hamid: { id: 'hamid', role: 'admin', full_name: 'Hamid' }, sana: { id: 'sana', role: 'counsellor', full_name: 'Sana', email: 'sana@team.enrouteconsultants.com' } } })

test('only admins get in', async () => {
  assert.equal((await call('nobody', {}))[0], 401)
  for (const action of ['set_email', 'reset_password', 'create']) assert.equal((await call('sana', { action, id: 'sana', email: 'a@b.co', password: '12345678', name: 'X' }))[0], 403)
  assert.equal(calls.length, 0)
})
test('changing the email keeps the password and updates the profile', async () => {
  assert.equal((await call('boss', { action: 'set_email', id: 'sana', email: ' Sana@Example.com ' }))[0], 200)
  assert.deepEqual(calls, [['update', 'sana', { email: 'sana@example.com', email_confirm: true }]]); assert.equal(people.sana.email, 'sana@example.com')
  assert.equal((await call('boss', { action: 'set_email', id: 'sana', email: 'taken@x.com' }))[1], 'Email already registered'); assert.equal(people.sana.email, 'sana@example.com')
  assert.equal((await call('boss', { action: 'set_email', id: 'sana', email: 'nope' }))[0], 400)
})
test("another admin's login cannot be changed", async () => {
  for (const b of [{ action: 'set_email', email: 'a@b.co' }, { action: 'reset_password', password: '12345678' }]) { assert.equal((await call('boss', { ...b, id: 'hamid' }))[0], 400); assert.equal((await call('boss', { ...b, id: 'ghost' }))[0], 404) }
  assert.equal(calls.length, 0)
})
test('create by email or name; reset password', async () => {
  assert.equal((await call('boss', { action: 'create', name: 'Ali Khan', email: 'Ali@x.com', password: '12345678' }))[0], 200); assert.equal(calls[0][1].email, 'ali@x.com'); assert.equal(people.new.role, 'staff')
  assert.equal((await call('boss', { action: 'create', name: 'Omar Z', password: '12345678' }))[0], 200); assert.equal(calls[1][1].email, 'omar.z@team.enrouteconsultants.com')
  assert.equal((await call('boss', { action: 'create', name: 'Sana', password: '12345678' }))[0], 409)
  assert.equal((await call('boss', { action: 'reset_password', id: 'sana', password: 'short' }))[0], 400)
  assert.equal((await call('boss', { action: 'reset_password', id: 'sana', password: '12345678' }))[0], 200)
})
