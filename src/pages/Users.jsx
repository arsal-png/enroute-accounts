import React, { useState } from 'react'
import { useStore } from '../lib/store.jsx'
import { setProfile, setRoleByEmail, DEMO } from '../lib/db.js'
import { teamAccount } from '../lib/attendance.js'
import { isTeamLogin, toEmail } from '../lib/username.js'
import { PageHead, Modal, Field } from '../components/ui.jsx'

const ROLES = [['pending', 'Pending (no access)'], ['counsellor', 'Student team (students and attendance)'], ['staff', 'Team member (attendance only)'], ['viewer', 'Viewer (sees the books)'], ['accountant', 'Accountant (adds and edits, cannot delete)'], ['admin', 'Admin (everything)'], ['disabled', 'Disabled']]

export default function Users() {
  const { data, profile, reload } = useStore()
  const [form, setForm] = useState(null); const [err, setErr] = useState(''); const [done, setDone] = useState('')
  const change = async (id, patch) => { setErr(''); try { await setProfile(id, patch); await reload() } catch (e) { setErr(e.message) } }
  const pending = data.profiles.filter((p) => p.role === 'pending')
  return (
    <>
      <PageHead title="Users" sub="Create a login for each team member. They sign in with their name and the password you give them.">
        <button className="btn primary" onClick={() => { setDone(''); setForm({}) }}>+ Add team member</button>
      </PageHead>
      {DEMO && <div className="card note">User management works once the online database is connected.</div>}
      {err && <p className="error mb-err">{err}</p>}
      {done && <div className="card note">{done}</div>}
      {pending.length > 0 && <div className="card warn-card">{pending.length} {pending.length === 1 ? 'person is' : 'people are'} waiting for approval.</div>}
      <div className="card flush"><div className="table-wrap"><table className="table"><thead><tr><th>Name</th><th>Signs in with</th><th>Role</th><th>Attendance</th><th></th></tr></thead>
        <tbody>{data.profiles.map((p) => { const team = isTeamLogin(p.email); return <tr key={p.id}><td>{p.full_name || '—'}{p.id === profile.id && <span className="tag sm">you</span>}</td><td>{team ? p.full_name : p.email}</td>
          <td><select aria-label={`Role for ${p.full_name || p.email}`} value={p.role} disabled={p.id === profile.id} onChange={(e) => change(p.id, { role: e.target.value })}>{ROLES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></td>
          <td><label className="check"><input type="checkbox" checked={p.track_attendance !== false} onChange={(e) => change(p.id, { track_attendance: e.target.checked })} /> Checks in</label></td>
          <td className="r">{team && <button className="btn sm" onClick={() => { setDone(''); setForm(p) }}>New password</button>}</td></tr> })}</tbody></table></div></div>
      {form && <TeamForm p={form} onClose={() => setForm(null)} onDone={async (m) => { setForm(null); setDone(m); await reload() }} />}
    </>
  )
}

function TeamForm({ p, onClose, onDone }) {
  const [name, setName] = useState(p.full_name || ''); const [password, setPassword] = useState(''); const [role, setRole] = useState('counsellor')
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false)
  async function save(e) {
    e.preventDefault(); setErr(''); setBusy(true)
    try {
      await teamAccount(p.id ? { action: 'reset_password', id: p.id, password } : { action: 'create', name, password })
      if (!p.id && role !== 'staff') await setRoleByEmail(toEmail(name), role) // new logins start as attendance only
      await onDone(p.id ? `New password saved for ${p.full_name}.` : `${name.trim()} can now sign in with the name “${name.trim()}” and the password you chose.`)
    } catch (x) { setErr(x.message); setBusy(false) }
  }
  return (
    <Modal title={p.id ? `New password · ${p.full_name}` : 'Add team member'} onClose={onClose}>
      <form className="form" onSubmit={save} autoComplete="off">
        {!p.id && <Field label="Name" hint="This is their username. It appears in the attendance log."><input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Ali Khan" required autoFocus /></Field>}
        <Field label="Password" hint="At least 8 characters. They can change it after signing in."><input type="text" value={password} onChange={(e) => setPassword(e.target.value)} minLength={8} required autoComplete="off" /></Field>
        {!p.id && <Field label="Access" hint="They never see payments, deals, commission or the accounts."><select value={role} onChange={(e) => setRole(e.target.value)}><option value="counsellor">Students and attendance</option><option value="staff">Attendance only</option></select></Field>}
        {err && <p className="error">{err}</p>}
        <div className="modal-foot"><span style={{ flex: 1 }} /><button type="button" className="btn" onClick={onClose}>Cancel</button><button className="btn primary" disabled={busy}>{busy ? 'Saving…' : p.id ? 'Save password' : 'Create login'}</button></div>
      </form>
    </Modal>
  )
}
