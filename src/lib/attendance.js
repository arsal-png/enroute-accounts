// Attendance. The rules (server clock, lateness, fines, who sees what) live in supabase/attendance.sql.
import { DEMO, supabase, demoStore } from './db.js'

const TZ = 'Asia/Karachi'
export const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
export const FINE_LABEL = { due: 'Due', paid: 'Paid', deducted: 'Cut from salary', waived: 'Waived' }
export const clock = (iso) => (iso ? new Date(iso).toLocaleTimeString('en-US', { timeZone: TZ, hour: 'numeric', minute: '2-digit' }) : '')
export const hhmm = (iso) => (iso ? new Date(iso).toLocaleTimeString('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit' }) : '')
export const time12 = (t) => { const [h, m] = t.split(':').map(Number); return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}` }
export const dow = (day) => new Date(day + 'T12:00:00').getDay()
export const lateText = (m) => (m < 60 ? `${m} min late` : `${Math.floor(m / 60)}h ${m % 60}m late`)

async function rpc(name, args) {
  if (DEMO) return demo[name](args || {})
  const { data, error } = await supabase.rpc(name, args)
  if (error) throw new Error(error.message)
  return data
}
async function log(from, to) {
  if (DEMO) return rpc('attendance_log', { p_from: from, p_to: to })
  const out = []
  for (;;) { // Supabase returns at most 1,000 rows at a time
    const { data, error } = await supabase.rpc('attendance_log', { p_from: from, p_to: to }).range(out.length, out.length + 999)
    if (error) throw new Error(error.message)
    out.push(...data)
    if (data.length < 1000) return out
  }
}
export const att = {
  log,
  checkIn: () => rpc('check_in'), checkOut: () => rpc('check_out'),
  today: () => rpc('attendance_today'), members: () => rpc('team_members'),
  save: (a) => rpc('admin_save_attendance', { p_user: a.user_id, p_day: a.day, p_in: a.in || null, p_out: a.out || null, p_note: a.note || null }),
  setFine: (id, status, account) => rpc('admin_set_fine', { p_id: id, p_status: status, p_account: account || null }),
  remove: (id) => rpc('admin_delete_attendance', { p_id: id }),
  async rules() {
    if (DEMO) return demo.rules()
    const { data, error } = await supabase.from('attendance_settings').select('*').eq('id', 1).single()
    if (error) throw new Error(error.message)
    return data
  },
  async saveRules(patch) {
    if (DEMO) return demo.saveRules(patch)
    const { error } = await supabase.from('attendance_settings').update(patch).eq('id', 1)
    if (error) throw new Error(error.message)
  },
}
export async function teamAccount(body) {
  if (DEMO) throw new Error('Team logins can only be created on the live site.')
  const { error } = await supabase.functions.invoke('team-accounts', { body })
  if (!error) return
  let msg = 'Could not reach the server. Please try again.'
  try { msg = (await error.context.json()).error || msg } catch { /* keep the general message */ }
  throw new Error(msg)
}

// ---------- demo mode: a simplified stand-in so the screens can be tried without the database ----------
const at = (day, t) => new Date(`${day}T${t}:00+05:00`).toISOString()
const dayOf = (d) => d.toLocaleDateString('en-CA', { timeZone: TZ })
const people = [['demo', 'Demo Admin'], ['d2', 'Ali Khan'], ['d3', 'Sana Noor']]
const demoLate = (r, day, iso) => {
  if (r.off_days.includes(dow(day))) return 0
  const mins = (t) => +t.slice(0, 2) * 60 + +t.slice(3, 5)
  const late = mins(hhmm(iso)) - mins(r.start_time)
  return late > r.grace_minutes ? late : 0
}
const edit = (fn) => { const d = demoStore.load(); d.attRules ??= { start_time: '10:00:00', grace_minutes: 0, fine_amount: 500, off_days: [0] }
  if (!d.att) { d.att = []; const y = dayOf(new Date(Date.now() - 864e5)); put(d, 'd2', y, at(y, '09:52'), at(y, '18:05')); put(d, 'd3', y, at(y, '10:25'), null) }
  const out = fn(d); demoStore.save(d); return out }
const put = (d, user_id, day, check_in, check_out, note = null) => {
  const late_minutes = demoLate(d.attRules, day, check_in), fine = late_minutes ? d.attRules.fine_amount : 0
  d.att = d.att.filter((r) => !(r.user_id === user_id && r.day === day))
  d.att.push({ id: user_id + day, user_id, member_name: people.find((p) => p[0] === user_id)[1], day, check_in, check_out, late_minutes, fine, fine_status: fine ? 'due' : 'none', note })
}
const demo = {
  attendance_today: () => dayOf(new Date()),
  team_members: () => people.map(([id, name]) => ({ id, name })),
  attendance_log: ({ p_from, p_to }) => edit((d) => d.att.filter((r) => r.day >= p_from && r.day <= p_to).sort((a, b) => b.day.localeCompare(a.day) || a.check_in.localeCompare(b.check_in))),
  check_in: () => edit((d) => { const t = dayOf(new Date()); if (!d.att.some((r) => r.user_id === 'demo' && r.day === t)) put(d, 'demo', t, new Date().toISOString(), null) }),
  check_out: () => edit((d) => { d.att.find((r) => r.user_id === 'demo' && r.day === dayOf(new Date())).check_out = new Date().toISOString() }),
  admin_save_attendance: (a) => edit((d) => put(d, a.p_user, a.p_day, at(a.p_day, a.p_in.slice(0, 5)), a.p_out && at(a.p_day, a.p_out.slice(0, 5)), a.p_note)),
  admin_set_fine: (a) => edit((d) => { const r = d.att.find((x) => x.id === a.p_id); r.fine_status = a.p_status; d.transactions = d.transactions.filter((t) => t.id !== 'fine-' + r.id)
    if (a.p_status === 'paid') d.transactions.push({ id: 'fine-' + r.id, date: dayOf(new Date()), type: 'in', amount: r.fine, account_id: a.p_account, category_id: 'acc-4950', description: `Late fine – ${r.member_name}`, reference: 'Attendance', created_at: new Date().toISOString() }) }),
  admin_delete_attendance: (a) => edit((d) => { d.att = d.att.filter((r) => r.id !== a.p_id) }),
  rules: () => edit((d) => d.attRules),
  saveRules: (p) => edit((d) => { Object.assign(d.attRules, p) }),
}
