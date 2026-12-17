import React, { useState } from 'react'
import { useStore } from '../lib/store.jsx'
import { saveSettings, DEMO, resetDemo, TABLES, insertMany } from '../lib/db.js'
import { PageHead, Field } from '../components/ui.jsx'

export default function Settings() {
  const { data, reload } = useStore()
  const [f, setF] = useState({ company_name: '', currency: 'PKR', address: '', phone: '', email: '', ...data.settings })
  const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false)
  async function importFile(e) {
    const file = e.target.files[0]; e.target.value = ''
    if (!file) return
    try {
      const h = JSON.parse(await file.text())
      if (!Array.isArray(h.transactions)) throw new Error('This is not an Enroute import file.')
      if (!confirm(`Import ${h.transactions.length} entries and ${(h.contacts || []).length} clients?`)) return
      setBusy(true)
      await insertMany('contacts', h.contacts || []); await insertMany('transactions', h.transactions); await reload(); setMsg('Imported.')
    } catch (x) { alert(x.message) } finally { setBusy(false) }
  }
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  async function save(e) {
    e.preventDefault()
    const { company_name, currency, address, phone, email } = f
    await saveSettings({ company_name, currency, address, phone, email }); await reload(); setMsg('Saved.')
  }
  function backup() {
    const blob = new Blob([JSON.stringify({ exported_at: new Date().toISOString(), ...Object.fromEntries(TABLES.map((t) => [t, data[t]])), settings: data.settings }, null, 2)], { type: 'application/json' })
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `enroute-backup-${new Date().toISOString().slice(0, 10)}.json`; a.click()
  }
  return (
    <>
      <PageHead title="Settings" />
      <form className="card form narrow-form" onSubmit={save}>
        <h3>Company</h3>
        <Field label="Company name"><input value={f.company_name} onChange={set('company_name')} /></Field>
        <Field label="Currency code"><input value={f.currency} onChange={set('currency')} maxLength={3} /></Field>
        <Field label="Address"><input value={f.address} onChange={set('address')} /></Field>
        <div className="grid2"><Field label="Phone"><input value={f.phone} onChange={set('phone')} /></Field><Field label="Email"><input value={f.email} onChange={set('email')} /></Field></div>
        {msg && <p className="note">{msg}</p>}
        <div><button className="btn primary">Save settings</button></div>
      </form>
      <div className="card narrow-form">
        <h3>Import old Google Sheets data</h3>
        <p className="muted">Upload the file <strong>enroute-old-sheets-import.json</strong> (May – Dec 2026, already sorted into bank / cash, partner accounts and categories). Importing twice is safe — entries already present are skipped.</p>
        {data.transactions.some((t) => t.id.startsWith('h-')) && <p className="note">Old sheets data is already imported.</p>}
        <label className="btn primary" style={{ alignSelf: 'start' }}>{busy ? 'Importing…' : 'Choose import file'}<input type="file" accept=".json,application/json" onChange={importFile} hidden disabled={busy} /></label>
      </div>
      <div className="card narrow-form">
        <h3>Backup</h3>
        <p className="muted">Download a full copy of all your accounting data. Do this monthly and keep it safe.</p>
        <button className="btn" onClick={backup}>Download backup (JSON)</button>
        {DEMO && <><hr /><p className="muted">Demo mode: reset this browser's data back to the start.</p><button className="btn danger ghost" onClick={() => { if (confirm('Erase demo data in this browser?')) { resetDemo(); location.reload() } }}>Reset demo data</button></>}
      </div>
    </>
  )
}
