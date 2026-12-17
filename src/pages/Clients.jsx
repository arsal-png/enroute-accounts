import React, { useState } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { useStore } from '../lib/store.jsx'
import { insert, update, remove } from '../lib/db.js'
import { clientSummary } from '../lib/ledger.js'
import { money, downloadCSV } from '../lib/format.js'
import { PageHead, Modal, Field, Stat, Empty } from '../components/ui.jsx'
import { TxTable } from './Transactions.jsx'
import TxForm from '../components/TxForm.jsx'

function ClientForm({ c, onClose }) {
  const { reload, canEdit, data } = useStore()
  const nav = useNavigate()
  const [f, setF] = useState(c || { name: '', kind: 'client', deal_title: '', deal_value: '', status: 'active', phone: '', email: '', address: '', notes: '' })
  const [err, setErr] = useState('')
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  async function save(e) {
    e.preventDefault()
    const row = { name: f.name.trim(), kind: f.kind, deal_title: f.deal_title, deal_value: Number(f.deal_value) || 0, status: f.status || 'active', phone: f.phone, email: f.email, address: f.address, notes: f.notes }
    try { const r = c ? await update('contacts', c.id, row) : await insert('contacts', row); await reload(); onClose(); if (!c && r) nav('/clients/' + r.id) } catch (x) { setErr(x.message) }
  }
  async function del() {
    if (data.transactions.some((t) => t.contact_id === c.id)) return setErr('This client has entries. Remove or re-assign them first, or set status to Closed.')
    if (!confirm('Delete this client?')) return
    await remove('contacts', c.id); await reload(); onClose(); nav('/clients')
  }
  return (
    <Modal title={c ? 'Edit client' : 'New client'} onClose={onClose}>
      <form className="form" onSubmit={save}>
        <Field label="Name"><input value={f.name} onChange={set('name')} required autoFocus placeholder="Client name" /></Field>
        <div className="grid2">
          <Field label="Case / service"><input value={f.deal_title} onChange={set('deal_title')} placeholder="e.g. USA Student Visa" /></Field>
          <Field label="Total deal amount (PKR)"><input type="number" min="0" step="any" value={f.deal_value} onChange={set('deal_value')} /></Field>
        </div>
        <div className="grid2">
          <Field label="Type"><select value={f.kind} onChange={set('kind')}><option value="client">Client</option><option value="vendor">Vendor / supplier</option><option value="other">Other</option></select></Field>
          <Field label="Status"><select value={f.status || 'active'} onChange={set('status')}><option value="active">Active</option><option value="completed">Completed</option><option value="closed">Closed / cancelled</option></select></Field>
        </div>
        <div className="grid2">
          <Field label="Phone"><input value={f.phone} onChange={set('phone')} /></Field>
          <Field label="Email"><input type="email" value={f.email} onChange={set('email')} /></Field>
        </div>
        <Field label="Notes"><textarea rows="2" value={f.notes} onChange={set('notes')} /></Field>
        {err && <p className="error">{err}</p>}
        <div className="modal-foot">{c && canEdit && <button type="button" className="btn danger ghost" onClick={del}>Delete</button>}<span style={{ flex: 1 }} /><button type="button" className="btn" onClick={onClose}>Cancel</button>{canEdit && <button className="btn primary">Save</button>}</div>
      </form>
    </Modal>
  )
}

function ClientDetail({ c }) {
  const { data, canEdit } = useStore()
  const [edit, setEdit] = useState(false); const [tx, setTx] = useState(null)
  const s = clientSummary(data, c)
  const rows = [...s.tx].sort((a, b) => b.date.localeCompare(a.date))
  const pct = s.deal ? Math.min(100, (s.received / s.deal) * 100) : 0
  return (
    <>
      <PageHead title={c.name} sub={[c.deal_title, c.phone, c.status && c.status !== 'active' ? c.status : ''].filter(Boolean).join(' · ')}>
        <Link className="btn" to="/clients">← All clients</Link>
        {canEdit && <><button className="btn" onClick={() => setEdit(true)}>Edit</button><button className="btn in" onClick={() => setTx({ type: 'in', contact_id: c.id, category_id: 'acc-4000' })}>+ Received</button><button className="btn out" onClick={() => setTx({ type: 'out', contact_id: c.id, category_id: 'acc-5800' })}>− Spent on client</button></>}
      </PageHead>
      <div className="stats">
        <Stat label="Total deal" value={money(s.deal)} tone="navy" />
        <Stat label="Received" value={money(s.received)} tone="green" sub={s.deal ? pct.toFixed(0) + '% of deal' : ''} />
        <Stat label="Remaining to receive" value={money(s.remaining)} tone="orange" />
        <Stat label="Spent on this client" value={money(s.spent)} tone="red" />
        <Stat label="In hand from this client" value={money(s.balance)} tone={s.balance >= 0 ? 'green' : 'red'} sub={'Received − spent'} />
      </div>
      {s.deal > 0 && <div className="progress"><div style={{ width: pct + '%' }} /></div>}
      <div className="card flush"><div className="card-head pad"><h3>All entries for {c.name}</h3></div><TxTable rows={rows} onOpen={setTx} showClient={false} /></div>
      {c.notes && <div className="card"><h4>Notes</h4><p>{c.notes}</p></div>}
      {edit && <ClientForm c={c} onClose={() => setEdit(false)} />}
      {tx && <TxForm tx={tx.id ? tx : null} initial={tx.id ? {} : tx} onClose={() => setTx(null)} />}
    </>
  )
}

export default function Clients() {
  const { id } = useParams()
  const { data, canEdit } = useStore()
  const [add, setAdd] = useState(false); const [q, setQ] = useState(''); const [st, setSt] = useState('')
  const nav = useNavigate()
  const c = id && data.contacts.find((x) => x.id === id)
  if (c) return <ClientDetail c={c} />
  const rows = data.contacts.filter((x) => (!q || x.name.toLowerCase().includes(q.toLowerCase()) || (x.deal_title || '').toLowerCase().includes(q.toLowerCase())) && (!st || (x.status || 'active') === st))
    .map((x) => ({ x, ...clientSummary(data, x) })).sort((a, b) => b.remaining - a.remaining || a.x.name.localeCompare(b.x.name))
  const T = rows.reduce((t, r) => ({ deal: t.deal + r.deal, received: t.received + r.received, remaining: t.remaining + r.remaining, spent: t.spent + r.spent }), { deal: 0, received: 0, remaining: 0, spent: 0 })
  return (
    <>
      <PageHead title="Clients & Deals" sub="Deal amount, what's received, what's remaining and what's been spent — per client.">
        <button className="btn" onClick={() => downloadCSV('enroute-clients.csv', [['Client', 'Case', 'Deal', 'Received', 'Remaining', 'Spent', 'Balance'], ...rows.map((r) => [r.x.name, r.x.deal_title, r.deal, r.received, r.remaining, r.spent, r.balance])])}>Export CSV</button>
        {canEdit && <button className="btn primary" onClick={() => setAdd(true)}>+ New client</button>}
      </PageHead>
      <div className="stats">
        <Stat label="Total deals" value={money(T.deal)} tone="navy" /><Stat label="Received" value={money(T.received)} tone="green" />
        <Stat label="Remaining" value={money(T.remaining)} tone="orange" /><Stat label="Spent on clients" value={money(T.spent)} tone="red" />
      </div>
      <div className="filters card"><input placeholder="Search clients…" value={q} onChange={(e) => setQ(e.target.value)} />
        <select value={st} onChange={(e) => setSt(e.target.value)}><option value="">All statuses</option><option value="active">Active</option><option value="completed">Completed</option><option value="closed">Closed</option></select></div>
      <div className="card flush">{rows.length ? <div className="table-wrap"><table className="table">
        <thead><tr><th>Client</th><th>Case / service</th><th className="r">Deal</th><th className="r">Received</th><th className="r">Remaining</th><th className="r">Spent</th><th className="r">Balance</th></tr></thead>
        <tbody>{rows.map((r) => <tr key={r.x.id} className="click" onClick={() => nav('/clients/' + r.x.id)}>
          <td><strong>{r.x.name}</strong>{r.x.status && r.x.status !== 'active' && <span className="tag sm">{r.x.status}</span>}</td><td className="muted">{r.x.deal_title}</td>
          <td className="r">{r.deal ? money(r.deal) : <span className="muted">—</span>}</td><td className="r pos">{money(r.received)}</td>
          <td className="r orange">{r.remaining ? money(r.remaining) : ''}</td><td className="r neg">{r.spent ? money(r.spent) : ''}</td><td className="r strong">{money(r.balance)}</td></tr>)}</tbody>
      </table></div> : <Empty>No clients yet. Add one to start tracking deals.</Empty>}</div>
      {add && <ClientForm onClose={() => setAdd(false)} />}
    </>
  )
}
