import React, { useState } from 'react'
import { useStore } from '../lib/store.jsx'
import { insert, update, remove } from '../lib/db.js'
import { money, today, fmtDate } from '../lib/format.js'
import ConfirmButton from '../components/ConfirmButton.jsx'
import { PageHead, Modal, Field, AccountSelect, Empty } from '../components/ui.jsx'

function JournalForm({ j, onClose }) {
  const { data, reload, canEdit, isAdmin } = useStore()
  const blank = { account_id: '', debit: '', credit: '', memo: '' }
  const [f, setF] = useState(j || { date: today(), description: '', reference: '', lines: [{ ...blank }, { ...blank }] })
  const [err, setErr] = useState('')
  const setLine = (i, k, v) => setF({ ...f, lines: f.lines.map((l, x) => (x === i ? { ...l, [k]: v } : l)) })
  const D = f.lines.reduce((s, l) => s + (+l.debit || 0), 0), C = f.lines.reduce((s, l) => s + (+l.credit || 0), 0)
  async function save(e) {
    e.preventDefault()
    const lines = f.lines.filter((l) => l.account_id && (+l.debit || +l.credit)).map((l) => ({ account_id: l.account_id, debit: +l.debit || 0, credit: +l.credit || 0, memo: l.memo }))
    if (lines.length < 2) return setErr('Add at least two lines.')
    if (Math.abs(D - C) > 0.005) return setErr('Debits and credits must be equal.')
    const row = { date: f.date, description: f.description, reference: f.reference, lines }
    try { j ? await update('journals', j.id, row) : await insert('journals', row); await reload(); onClose() } catch (x) { setErr(x.message) }
  }
  async function del() { try { await remove('journals', j.id); await reload(); onClose() } catch (x) { setErr(x.message) } }
  return (
    <Modal title={j ? 'Edit journal entry' : 'New journal entry'} onClose={onClose} wide>
      <form className="form" onSubmit={save}>
        <div className="grid3">
          <Field label="Date"><input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} required /></Field>
          <Field label="Description"><input value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
          <Field label="Reference"><input value={f.reference} onChange={(e) => setF({ ...f, reference: e.target.value })} /></Field>
        </div>
        <table className="table lines"><thead><tr><th>Account</th><th>Memo</th><th className="r">Debit</th><th className="r">Credit</th><th></th></tr></thead>
          <tbody>{f.lines.map((l, i) => <tr key={i}>
            <td><AccountSelect accounts={data.accounts} value={l.account_id} onChange={(v) => setLine(i, 'account_id', v)} /></td>
            <td><input value={l.memo} onChange={(e) => setLine(i, 'memo', e.target.value)} /></td>
            <td><input type="number" step="any" min="0" value={l.debit} onChange={(e) => setLine(i, 'debit', e.target.value)} /></td>
            <td><input type="number" step="any" min="0" value={l.credit} onChange={(e) => setLine(i, 'credit', e.target.value)} /></td>
            <td>{f.lines.length > 2 && <button type="button" className="icon-btn" onClick={() => setF({ ...f, lines: f.lines.filter((_, x) => x !== i) })}>×</button>}</td></tr>)}</tbody>
          <tfoot><tr><td><button type="button" className="btn sm" onClick={() => setF({ ...f, lines: [...f.lines, { ...blank }] })}>+ Line</button></td><td className="r">Totals</td><td className="r strong">{money(D)}</td><td className="r strong">{money(C)}</td><td></td></tr></tfoot></table>
        {Math.abs(D - C) > 0.005 && <p className="error">Difference: {money(D - C)}</p>}
        {err && <p className="error">{err}</p>}
        <div className="modal-foot">{j && isAdmin && <ConfirmButton onConfirm={del} />}<span style={{ flex: 1 }} /><button type="button" className="btn" onClick={onClose}>Cancel</button>{canEdit && <button className="btn primary">Save</button>}</div>
      </form>
    </Modal>
  )
}

export default function Journals() {
  const { data, canEdit } = useStore()
  const [edit, setEdit] = useState(null)
  const acc = Object.fromEntries(data.accounts.map((a) => [a.id, a]))
  const rows = [...data.journals].sort((a, b) => b.date.localeCompare(a.date))
  return (
    <>
      <PageHead title="Journal Entries" sub="For adjustments your accountant needs (e.g. converting a partner loan to capital). Day-to-day entries go in Transactions.">
        {canEdit && <button className="btn primary" onClick={() => setEdit({})}>+ New journal entry</button>}
      </PageHead>
      <div className="card flush">{rows.length ? <table className="table"><thead><tr><th>Date</th><th>Description</th><th>Accounts</th><th className="r">Amount</th></tr></thead>
        <tbody>{rows.map((j) => <tr key={j.id} className="click" onClick={() => setEdit(j)}><td className="nowrap">{fmtDate(j.date)}</td><td>{j.description}</td><td className="muted">{j.lines.map((l) => acc[l.account_id]?.name).join(', ')}</td><td className="r">{money(j.lines.reduce((s, l) => s + +l.debit, 0))}</td></tr>)}</tbody></table>
        : <Empty>No journal entries.</Empty>}</div>
      {edit && <JournalForm j={edit.id ? edit : null} onClose={() => setEdit(null)} />}
    </>
  )
}
