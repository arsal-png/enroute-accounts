import React, { useState } from 'react'
import { useStore } from '../lib/store.jsx'
import { insert, update, remove } from '../lib/db.js'
import { isMoney, canPayFrom } from '../lib/ledger.js'
import { today } from '../lib/format.js'
import { Modal, Field, AccountSelect } from './ui.jsx'

const TITLES = { in: 'Money In', out: 'Money Out', transfer: 'Transfer' }

export default function TxForm({ tx, initial = {}, onClose }) {
  const { data, reload, canEdit } = useStore()
  const defMoney = data.accounts.find((a) => a.subtype === 'bank')?.id || ''
  const [f, setF] = useState(tx || { type: 'in', date: today(), amount: '', account_id: defMoney, category_id: '', to_account_id: '', contact_id: '', description: '', reference: '', ...initial })
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false)
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }))
  const clients = data.contacts.filter((c) => !c.archived)

  async function save(e) {
    e.preventDefault(); setErr('')
    const amt = Number(f.amount)
    if (!(amt > 0)) return setErr('Enter an amount greater than zero.')
    if (!f.account_id) return setErr('Choose the account.')
    if (f.type === 'transfer' && (!f.to_account_id || f.to_account_id === f.account_id)) return setErr('Choose two different accounts.')
    if (f.type !== 'transfer' && !f.category_id) return setErr(f.type === 'in' ? 'Choose what this money is for.' : 'Choose an expense category.')
    const row = { type: f.type, date: f.date, amount: amt, account_id: f.account_id, category_id: f.type === 'transfer' ? null : f.category_id,
      to_account_id: f.type === 'transfer' ? f.to_account_id : null, contact_id: f.contact_id || null, description: f.description.trim(), reference: f.reference.trim() }
    setBusy(true)
    try { tx ? await update('transactions', tx.id, row) : await insert('transactions', row); await reload(); onClose() }
    catch (x) { setErr(x.message) } finally { setBusy(false) }
  }
  async function del() {
    if (!confirm('Delete this entry? This cannot be undone.')) return
    await remove('transactions', tx.id); await reload(); onClose()
  }

  return (
    <Modal title={(tx ? 'Edit · ' : 'New · ') + TITLES[f.type]} onClose={onClose}>
      <form onSubmit={save} className="form">
        <div className="seg">
          {Object.entries(TITLES).map(([k, v]) => <button type="button" key={k} className={f.type === k ? 'on ' + k : ''} onClick={() => set('type', k)}>{v}</button>)}
        </div>
        <div className="grid2">
          <Field label="Date"><input type="date" value={f.date} onChange={(e) => set('date', e.target.value)} required /></Field>
          <Field label="Amount (PKR)"><input type="number" min="0" step="any" inputMode="decimal" value={f.amount} onChange={(e) => set('amount', e.target.value)} required autoFocus /></Field>
        </div>
        {f.type === 'in' && <>
          <Field label="Received into"><AccountSelect accounts={data.accounts} value={f.account_id} onChange={(v) => set('account_id', v)} filter={isMoney} /></Field>
          <Field label="What is this money for?" hint="Client fees → an income head. Money put in by a partner → that partner's account.">
            <AccountSelect accounts={data.accounts} value={f.category_id} onChange={(v) => set('category_id', v)} filter={(a) => ['income', 'liability', 'equity'].includes(a.type) || a.subtype === 'ar'} />
          </Field>
          <Field label="Client (optional)"><ClientSelect clients={clients} value={f.contact_id} onChange={(v) => set('contact_id', v)} /></Field>
        </>}
        {f.type === 'out' && <>
          <Field label="Paid from" hint="If a partner paid from their own pocket, choose their partner account — the company then owes them.">
            <AccountSelect accounts={data.accounts} value={f.account_id} onChange={(v) => set('account_id', v)} filter={canPayFrom} />
          </Field>
          <Field label="Expense category" hint="Repaying a partner's loan? Choose the partner's account here.">
            <AccountSelect accounts={data.accounts} value={f.category_id} onChange={(v) => set('category_id', v)} filter={(a) => !isMoney(a) && a.subtype !== 'equity_open'} />
          </Field>
          <Field label="Spent on client (optional)"><ClientSelect clients={clients} value={f.contact_id} onChange={(v) => set('contact_id', v)} /></Field>
        </>}
        {f.type === 'transfer' && <div className="grid2">
          <Field label="From"><AccountSelect accounts={data.accounts} value={f.account_id} onChange={(v) => set('account_id', v)} filter={canPayFrom} /></Field>
          <Field label="To"><AccountSelect accounts={data.accounts} value={f.to_account_id} onChange={(v) => set('to_account_id', v)} filter={canPayFrom} /></Field>
        </div>}
        <Field label="Details"><input value={f.description} onChange={(e) => set('description', e.target.value)} placeholder="e.g. Rent for December, client application fee" /></Field>
        <Field label="Reference / receipt no. (optional)"><input value={f.reference} onChange={(e) => set('reference', e.target.value)} /></Field>
        {err && <p className="error">{err}</p>}
        <div className="modal-foot">
          {tx && canEdit && <button type="button" className="btn danger ghost" onClick={del}>Delete</button>}
          <span style={{ flex: 1 }} />
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          {canEdit && <button className="btn primary" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>}
        </div>
      </form>
    </Modal>
  )
}

function ClientSelect({ clients, value, onChange }) {
  return <select value={value || ''} onChange={(e) => onChange(e.target.value)}>
    <option value="">— None —</option>
    {clients.filter((c) => c.kind !== 'vendor').sort((a, b) => a.name.localeCompare(b.name)).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
  </select>
}
