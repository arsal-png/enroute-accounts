// What the student team may load and save. The rules live in supabase/team.sql; the database sends them no money figures.
import { DEMO, supabase, demoStore, uid } from './db.js'
import { FIELDS, statusFor } from './student.js'

const KEYS = ['name', 'stage', 'deal_title', 'documents', ...FIELDS.map((f) => f[0])]
const only = (o, keys) => Object.fromEntries(keys.filter((k) => k in o).map((k) => [k, o[k]]))
async function rpc(name, args) {
  const { data, error } = await supabase.rpc(name, args)
  if (error) throw new Error(error.message)
  return data
}
export async function loadTeam() {
  const books = { desk: true, accounts: [], transactions: [], journals: [] }
  if (DEMO) { const d = demoStore.load(); return { ...books, settings: d.settings, contact_notes: d.contact_notes, contacts: d.contacts.filter((c) => (c.kind || 'client') === 'client').map((c) => only(c, ['id', 'kind', 'created_at', ...KEYS])) } }
  const [contacts, contact_notes, s] = await Promise.all([rpc('team_students'), rpc('team_student_notes'), supabase.from('settings').select('*').eq('id', 1).maybeSingle()])
  if (s.error) throw new Error(s.error.message)
  return { ...books, contacts, contact_notes, settings: s.data || {} }
}
export async function saveStudent(id, row) {
  const data = only(row, KEYS)
  if (!DEMO) return rpc('team_save_student', { p_id: id || null, p_data: data })
  const d = demoStore.load(), sid = id || uid()
  if (data.stage) data.status = statusFor(data.stage)
  if (id) d.contacts = d.contacts.map((c) => (c.id === id ? { ...c, ...data } : c))
  else d.contacts.push({ id: sid, kind: 'client', deal_value: 0, documents: [], created_at: new Date().toISOString(), ...data })
  demoStore.save(d); return sid
}
export async function addNote(id, body) {
  if (!DEMO) return rpc('team_add_note', { p_id: id, p_body: body })
  const d = demoStore.load(); d.contact_notes.push({ id: uid(), contact_id: id, body, author: 'Sana (demo)', created_at: new Date().toISOString() }); demoStore.save(d)
}
