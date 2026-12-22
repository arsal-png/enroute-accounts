import React, { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useStore } from '../lib/store.jsx'
import { money, fmtDate, downloadCSV, txCode } from '../lib/format.js'
import { PageHead, Empty } from '../components/ui.jsx'
import { remove } from '../lib/db.js'
import ConfirmButton from '../components/ConfirmButton.jsx'
import TxForm from '../components/TxForm.jsx'

export function TxTable({ rows, onOpen, showClient = true }) {
  const { data, isAdmin, reload } = useStore()
  const [err, setErr] = useState('')
  const del = async (id) => { setErr(''); try { await remove('transactions', id); await reload() } catch (x) { setErr(x.message) } }
  const acc = Object.fromEntries(data.accounts.map((a) => [a.id, a]))
  const con = Object.fromEntries(data.contacts.map((c) => [c.id, c]))
  if (!rows.length) return <Empty>No entries yet.</Empty>
  return (
    <>{err && <p className="error">{err}</p>}<div className="table-wrap"><table className="table">
      <thead><tr><th>Code</th><th>Date</th><th>Details</th><th>Category</th><th>Account</th>{showClient && <th>Client</th>}<th className="r">In</th><th className="r">Out</th><th></th></tr></thead>
      <tbody>{rows.map((t) => (
        <tr key={t.id} onClick={() => onOpen(t)} className="click">
          <td className="nowrap code">{txCode(t)}</td>
          <td className="nowrap">{fmtDate(t.date)}</td>
          <td>{t.description || <span className="muted">—</span>}{t.reference && <small className="muted"> · {t.reference}</small>}{t.party && <div className="muted small">{t.type === 'in' ? 'From' : 'To'} {t.party}</div>}</td>
          <td>{t.type === 'transfer' ? <span className="tag">Transfer → {acc[t.to_account_id]?.name}</span> : <span className="tag">{acc[t.category_id]?.name || '?'}</span>}</td>
          <td className="muted">{acc[t.account_id]?.name}</td>
          {showClient && <td>{con[t.contact_id]?.name || ''}</td>}
          <td className="r pos">{t.type === 'in' ? money(t.amount) : ''}</td>
          <td className="r neg">{t.type === 'out' ? money(t.amount) : t.type === 'transfer' ? <span className="muted">{money(t.amount)}</span> : ''}</td>
          <td className="r nowrap row-acts" onClick={(e) => e.stopPropagation()}>{t.type !== 'transfer' && <Link className="btn sm" to={'/print/slip/' + t.id}>{t.type === 'in' ? 'Receipt' : 'Slip'}</Link>} {isAdmin && <ConfirmButton small onConfirm={() => del(t.id)} />}</td>
        </tr>))}
      </tbody>
    </table></div></>
  )
}

export default function Transactions() {
  const { data, canEdit } = useStore()
  const [edit, setEdit] = useState(null)
  const [q, setQ] = useState({ text: '', type: '', account: '', category: '', client: '', from: '', to: '' })
  const set = (k) => (e) => setQ({ ...q, [k]: e.target.value })
  const acc = Object.fromEntries(data.accounts.map((a) => [a.id, a]))
  const con = Object.fromEntries(data.contacts.map((c) => [c.id, c]))

  const rows = useMemo(() => data.transactions.filter((t) =>
    (!q.type || t.type === q.type) &&
    (!q.account || t.account_id === q.account || t.to_account_id === q.account) &&
    (!q.category || t.category_id === q.category) &&
    (!q.client || t.contact_id === q.client) &&
    (!q.from || t.date >= q.from) && (!q.to || t.date <= q.to) &&
    (!q.text || [txCode(t), t.description, t.reference, t.party, con[t.contact_id]?.name, acc[t.category_id]?.name].join(' ').toLowerCase().includes(q.text.toLowerCase()))
  ).sort((a, b) => b.date.localeCompare(a.date) || (b.created_at || '').localeCompare(a.created_at || '')), [data, q])

  const tin = rows.filter((t) => t.type === 'in').reduce((s, t) => s + +t.amount, 0)
  const tout = rows.filter((t) => t.type === 'out').reduce((s, t) => s + +t.amount, 0)
  const exportCSV = () => downloadCSV('enroute-transactions.csv', [['Date', 'Code', 'Type', 'Paid to / from', 'Details', 'Category', 'Account', 'To account', 'Client', 'Amount', 'Reference'],
    ...rows.map((t) => [t.date, txCode(t), t.type, t.party, t.description, acc[t.category_id]?.name, acc[t.account_id]?.name, acc[t.to_account_id]?.name, con[t.contact_id]?.name, t.amount, t.reference])])

  return (
    <>
      <PageHead title="Transactions" sub="Every rupee in and out of the business.">
        <button className="btn" onClick={exportCSV}>Export CSV</button>
        {canEdit && <><button className="btn in" onClick={() => setEdit({ new: 'in' })}>+ Money In</button><button className="btn out" onClick={() => setEdit({ new: 'out' })}>− Money Out</button><button className="btn" onClick={() => setEdit({ new: 'transfer' })}>⇄ Transfer</button></>}
      </PageHead>
      <div className="filters card">
        <input placeholder="Search code, details, client…" value={q.text} onChange={set('text')} />
        <select value={q.type} onChange={set('type')}><option value="">All types</option><option value="in">Money In</option><option value="out">Money Out</option><option value="transfer">Transfers</option></select>
        <select value={q.account} onChange={set('account')}><option value="">All accounts</option>{data.accounts.filter((a) => ['bank', 'cash', 'partner', 'loan'].includes(a.subtype)).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select>
        <select value={q.category} onChange={set('category')}><option value="">All categories</option>{data.accounts.filter((a) => a.type === 'income' || a.type === 'expense').map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select>
        <select value={q.client} onChange={set('client')}><option value="">All clients</option>{data.contacts.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
        <input type="date" value={q.from} onChange={set('from')} title="From" /><input type="date" value={q.to} onChange={set('to')} title="To" />
      </div>
      <div className="totals"><span>{rows.length} entries</span><span className="pos">In {money(tin)}</span><span className="neg">Out {money(tout)}</span><strong>Net {money(tin - tout)}</strong></div>
      <div className="card flush"><TxTable rows={rows} onOpen={(t) => setEdit(t)} /></div>
      {edit && <TxForm tx={edit.new ? null : edit} initial={edit.new ? { type: edit.new } : {}} onClose={() => setEdit(null)} />}
    </>
  )
}
