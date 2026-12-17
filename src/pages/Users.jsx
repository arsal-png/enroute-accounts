import React from 'react'
import { useStore } from '../lib/store.jsx'
import { setProfile, DEMO } from '../lib/db.js'
import { PageHead } from '../components/ui.jsx'

const ROLES = [['pending', 'Pending (no access)'], ['viewer', 'Viewer (read-only)'], ['accountant', 'Accountant (can enter data)'], ['admin', 'Admin (everything)'], ['disabled', 'Disabled']]

export default function Users() {
  const { data, profile, reload } = useStore()
  const change = async (id, role) => { try { await setProfile(id, { role }); await reload() } catch (e) { alert(e.message) } }
  const pending = data.profiles.filter((p) => p.role === 'pending')
  return (
    <>
      <PageHead title="Users" sub="People who can sign in. New people click “Request access” on the login page, then you approve them here." />
      {DEMO && <div className="card note">User management works once the online database is connected.</div>}
      {pending.length > 0 && <div className="card warn-card">{pending.length} {pending.length === 1 ? 'person is' : 'people are'} waiting for approval.</div>}
      <div className="card flush"><table className="table"><thead><tr><th>Name</th><th>Email</th><th>Role</th></tr></thead>
        <tbody>{data.profiles.map((p) => <tr key={p.id}><td>{p.full_name || '—'}{p.id === profile.id && <span className="tag sm">you</span>}</td><td>{p.email}</td>
          <td><select value={p.role} disabled={p.id === profile.id} onChange={(e) => change(p.id, e.target.value)}>{ROLES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></td></tr>)}</tbody></table></div>
    </>
  )
}
