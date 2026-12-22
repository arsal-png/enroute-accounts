import { createClient } from '@supabase/supabase-js'
import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../config.js'
import { seedData } from './seed.js'

// VITE_DEMO=1 (npm run demo) tries the app without touching the live database
export const DEMO = import.meta.env.VITE_DEMO === '1' || !SUPABASE_URL || !SUPABASE_ANON_KEY
// Read before Supabase clears it from the address: did we arrive from a "reset password" email?
export const RECOVERY = /type=recovery/.test(location.hash)
export const supabase = DEMO ? null : createClient(SUPABASE_URL, SUPABASE_ANON_KEY)

export const TABLES = ['accounts', 'contacts', 'transactions', 'journals', 'contact_notes']
export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random())

// ---------- demo (localStorage) backend ----------
const KEY = 'inroute-demo-v1'
function loadDemo() {
  let d = JSON.parse(localStorage.getItem(KEY) || 'null')
  if (!d) { d = seedData(); localStorage.setItem(KEY, JSON.stringify(d)) }
  d.contact_notes ??= []
  return d
}
const saveDemo = (d) => localStorage.setItem(KEY, JSON.stringify(d))
export const demoStore = { load: loadDemo, save: saveDemo }
export function resetDemo() { localStorage.removeItem(KEY) }

function check(error) { if (error) throw new Error(error.message) }

export async function loadAll() {
  if (DEMO) {
    const d = loadDemo()
    return { ...d, profiles: [{ id: 'demo', email: 'demo@inroute', full_name: 'Demo Admin', role: 'admin' }, { id: 'd2', email: 'ali.khan@team.enrouteconsultants.com', full_name: 'Ali Khan', role: 'staff' }] }
  }
  const out = {}
  await Promise.all(TABLES.map(async (t) => {
    out[t] = []
    for (;;) { // Supabase returns at most 1,000 rows at a time
      const { data, error } = await supabase.from(t).select('*').order('id').range(out[t].length, out[t].length + 999)
      check(error); out[t].push(...data)
      if (data.length < 1000) break
    }
  }))
  const s = await supabase.from('settings').select('*').eq('id', 1).maybeSingle()
  check(s.error); out.settings = s.data || {}
  const p = await supabase.from('profiles').select('*')
  check(p.error); out.profiles = p.data
  return out
}

export async function insert(table, row) {
  const r = { id: uid(), created_at: new Date().toISOString(), ...row }
  if (DEMO) {
    const d = loadDemo()
    if (table === 'transactions') r.slip_no = Math.max(0, ...d.transactions.map((t) => t.slip_no || 0)) + 1
    if (table === 'contact_notes') r.author = 'Demo Admin'
    d[table].push(r); saveDemo(d); return r }
  const { data, error } = await supabase.from(table).insert(r).select().single()
  check(error); return data
}
export async function insertMany(table, rows) {
  if (DEMO) { const d = loadDemo(); const ids = new Set(d[table].map((x) => x.id)); d[table].push(...rows.filter((r) => !ids.has(r.id))); saveDemo(d); return }
  for (let i = 0; i < rows.length; i += 500) {
    const { error } = await supabase.from(table).upsert(rows.slice(i, i + 500), { onConflict: 'id', ignoreDuplicates: true }); check(error)
  }
}
export async function update(table, id, patch) {
  if (DEMO) {
    const d = loadDemo(); d[table] = d[table].map((x) => (x.id === id ? { ...x, ...patch } : x)); saveDemo(d); return
  }
  const { error } = await supabase.from(table).update(patch).eq('id', id); check(error)
}
export async function remove(table, id) {
  if (DEMO) { const d = loadDemo(); d[table] = d[table].filter((x) => x.id !== id); saveDemo(d); return }
  const { data, error } = await supabase.from(table).delete().eq('id', id).select('id'); check(error)
  if (!data.length) throw new Error('Not deleted. Only an admin can delete.')
}
export async function removeWhere(table, column, value) {
  if (DEMO) { const d = loadDemo(); d[table] = d[table].filter((x) => x[column] !== value); saveDemo(d); return }
  const { error } = await supabase.from(table).delete().eq(column, value); check(error)
}
export async function saveSettings(patch) {
  if (DEMO) { const d = loadDemo(); d.settings = { ...d.settings, ...patch }; saveDemo(d); return }
  const { error } = await supabase.from('settings').upsert({ id: 1, ...patch }); check(error)
}
export async function setProfile(id, patch) {
  if (DEMO) return
  const { error } = await supabase.from('profiles').update(patch).eq('id', id); check(error)
}
export async function setRoleByEmail(email, role) {
  const { data, error } = await supabase.from('profiles').update({ role }).eq('email', email).select('id'); check(error)
  if (!data.length) throw new Error('The login was created with attendance only. Choose the role in the Users list.')
}
