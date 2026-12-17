import { createClient } from '@supabase/supabase-js'
import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../config.js'
import { seedData } from './seed.js'

export const DEMO = !SUPABASE_URL || !SUPABASE_ANON_KEY
export const supabase = DEMO ? null : createClient(SUPABASE_URL, SUPABASE_ANON_KEY)

export const TABLES = ['accounts', 'contacts', 'transactions', 'journals']
export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random())

// ---------- demo (localStorage) backend ----------
const KEY = 'inroute-demo-v1'
function loadDemo() {
  let d = JSON.parse(localStorage.getItem(KEY) || 'null')
  if (!d) { d = seedData(); localStorage.setItem(KEY, JSON.stringify(d)) }
  return d
}
const saveDemo = (d) => localStorage.setItem(KEY, JSON.stringify(d))
export function resetDemo() { localStorage.removeItem(KEY) }

function check(error) { if (error) throw new Error(error.message) }

export async function loadAll() {
  if (DEMO) {
    const d = loadDemo()
    return { ...d, profiles: [{ id: 'demo', email: 'demo@inroute', full_name: 'Demo Admin', role: 'admin' }] }
  }
  const out = {}
  await Promise.all(TABLES.map(async (t) => {
    const { data, error } = await supabase.from(t).select('*').limit(50000)
    check(error); out[t] = data
  }))
  const s = await supabase.from('settings').select('*').eq('id', 1).maybeSingle()
  check(s.error); out.settings = s.data || {}
  const p = await supabase.from('profiles').select('*')
  check(p.error); out.profiles = p.data
  return out
}

export async function insert(table, row) {
  const r = { id: uid(), created_at: new Date().toISOString(), ...row }
  if (DEMO) { const d = loadDemo(); d[table].push(r); saveDemo(d); return r }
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
  const { error } = await supabase.from(table).delete().eq('id', id); check(error)
}
export async function saveSettings(patch) {
  if (DEMO) { const d = loadDemo(); d.settings = { ...d.settings, ...patch }; saveDemo(d); return }
  const { error } = await supabase.from('settings').upsert({ id: 1, ...patch }); check(error)
}
export async function setProfile(id, patch) {
  if (DEMO) return
  const { error } = await supabase.from('profiles').update(patch).eq('id', id); check(error)
}
