import React, { useState } from 'react'
import { supabase, DEMO } from '../lib/db.js'
import { Modal, Field } from './ui.jsx'

export default function PasswordForm({ onClose }) {
  const [a, setA] = useState(''); const [b, setB] = useState(''); const [msg, setMsg] = useState(''); const [ok, setOk] = useState(false); const [busy, setBusy] = useState(false)
  async function save(e) {
    e.preventDefault()
    if (a !== b) return setMsg('The two passwords are different.')
    if (DEMO) return setMsg('Passwords can only be changed on the live site.')
    setBusy(true); setMsg('')
    const { error } = await supabase.auth.updateUser({ password: a })
    setBusy(false)
    if (error) setMsg(error.message); else setOk(true)
  }
  return (
    <Modal title="Change password" onClose={onClose}>
      {ok ? <div className="form"><p className="note">Your new password is saved.</p><div className="modal-foot"><button className="btn primary" onClick={onClose}>Done</button></div></div> :
        <form className="form" onSubmit={save}>
          <Field label="New password" hint="At least 8 characters."><input type="password" autoComplete="new-password" minLength={8} required value={a} onChange={(e) => setA(e.target.value)} /></Field>
          <Field label="Type it again"><input type="password" autoComplete="new-password" minLength={8} required value={b} onChange={(e) => setB(e.target.value)} /></Field>
          {msg && <p className="error">{msg}</p>}
          <div className="modal-foot"><span style={{ flex: 1 }} /><button type="button" className="btn" onClick={onClose}>Cancel</button><button className="btn primary" disabled={busy}>Save password</button></div>
        </form>}
    </Modal>
  )
}
