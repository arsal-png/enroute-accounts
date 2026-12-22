import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useStore } from '../lib/store.jsx'
import { insert, update, remove } from '../lib/db.js'
import { isMoney, canPayFrom } from '../lib/ledger.js'
import { suggestCategory } from '../lib/categorize.js'
import { today, txCode } from '../lib/format.js'
import { Modal, Field, AccountSelect } from './ui.jsx'
import ConfirmButton from './ConfirmButton.jsx'

const TITLES = { in: 'Money In', out: 'Money Out', transfer: 'Transfer' }

export default function TxForm({ tx, initial = {}, onClose }) {
  const { data, reload, canEdit, isAdmin } = useStore()
  const nav = useNavigate()
  const defMoney = data.accounts.find((a) => a.subtype === 'bank')?.id || ''
  const [f, setF] = useState({ type: 'in', date: today(), amount: '', account_id: defMoney, category_id: '', to_account_id: '', contact_id: '', ...initial, ...tx, party: tx?.party || initial.party || '', description: tx?.description || initial.description || '', reference: tx?.reference || '' })
  const [chosen, setChosen] = useState(!!(tx || initial.category_id)) // true once a person has picked the category
  const [newCat, setNewCat] = useState('')
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false)
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }))
  const suggested = suggestCategory(f, data.accounts)
  const category = chosen ? f.category_id : suggested
  const pick = (v) => { setChosen(!!v); set('category_id', v) }
  const parties = [...new Set(data.transactions.map((t) => t.party).filter(Boolean))].sort()

  async function save(print) {
    setErr('')
    const amt = Number(f.amount), move = f.type === 'transfer'
    if (!move && !f.description.trim()) return setErr('Write what this payment is for.')
    if (!(amt > 0)) return setErr('Enter an amount greater than zero.')
    if (!f.account_id) return setErr('Choose the account.')
    if (move && (!f.to_account_id || f.to_account_id === f.account_id)) return setErr('Choose two different accounts.')
    if (!move && !category) return setErr('Choose what to record this as.')
    if (category === 'new' && !newCat.trim()) return setErr('Type a name for the new category.')
    setBusy(true)
    try {
      let category_id = move ? null : category
      if (category_id === 'new') {
        const type = f.type === 'in' ? 'income' : 'expense', name = newCat.trim()
        const same = data.accounts.find((a) => a.type === type && a.name.toLowerCase() === name.toLowerCase())
        let code = type === 'income' ? 4500 : 6000
        while (data.accounts.some((a) => a.code === String(code))) code += 1
        category_id = (same || await insert('accounts', { code: String(code), name, type, subtype: null, opening_balance: 0, archived: false })).id
        set('category_id', category_id) // so a retry after an error does not add it twice
      }
      const row = { type: f.type, date: f.date, amount: amt, account_id: f.account_id, category_id, to_account_id: move ? f.to_account_id : null,
        contact_id: (!move && f.contact_id) || null, party: move ? null : f.party.trim() || null, description: f.description.trim(), reference: f.reference.trim() }
      const id = tx ? (await update('transactions', tx.id, row), tx.id) : (await insert('transactions', row)).id
      await reload(); onClose()
      if (print) nav('/print/slip/' + id)
    } catch (x) { setErr(x.message); setBusy(false) }
  }
  const del = async () => { try { await remove('transactions', tx.id); await reload(); onClose() } catch (x) { setErr(x.message) } }
  const extra = <option value="new">+ New category…</option>

  return (
    <Modal title={(tx ? 'Edit · ' + txCode(tx) + ' · ' : 'New · ') + TITLES[f.type]} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); save(false) }} className="form">
        <div className="seg">
          {Object.entries(TITLES).map(([k, v]) => <button type="button" key={k} className={f.type === k ? 'on ' + k : ''} onClick={() => { if (k !== f.type) { setChosen(false); setF({ ...f, type: k, category_id: '' }) } }}>{v}</button>)}
        </div>
        <Field label={f.type === 'transfer' ? 'Description (optional)' : 'What is this payment for?'}><input value={f.description} onChange={(e) => set('description', e.target.value)} required={f.type !== 'transfer'} autoFocus placeholder={f.type === 'in' ? 'e.g. First installment, visa fee' : f.type === 'out' ? 'e.g. Office boy, miscellaneous office expense' : 'e.g. Cash deposited in bank'} /></Field>
        {f.type !== 'transfer' && <>
          <Field label="Record as" hint={chosen ? '' : category ? 'Chosen from your description. Change it if it is not right.' : 'This fills in from your description.'}>
            <AccountSelect accounts={data.accounts} value={category} onChange={pick} extra={extra} first={f.type === 'in' ? 'income' : 'expense'}
              filter={f.type === 'in' ? (a) => ['income', 'liability', 'equity'].includes(a.type) || a.subtype === 'ar' : (a) => !isMoney(a) && a.subtype !== 'equity_open'} />
          </Field>
          {category === 'new' && <Field label="New category name"><input value={newCat} onChange={(e) => setNewCat(e.target.value)} placeholder="e.g. Office Boy" /></Field>}
        </>}
        <div className="grid2">
          <Field label="Amount (PKR)"><input type="number" min="0" step="any" inputMode="decimal" value={f.amount} onChange={(e) => set('amount', e.target.value)} required /></Field>
          <Field label="Date"><input type="date" value={f.date} onChange={(e) => set('date', e.target.value)} required /></Field>
        </div>
        {f.type === 'transfer' ? <div className="grid2">
          <Field label="From"><AccountSelect accounts={data.accounts} value={f.account_id} onChange={(v) => set('account_id', v)} filter={canPayFrom} /></Field>
          <Field label="To"><AccountSelect accounts={data.accounts} value={f.to_account_id} onChange={(v) => set('to_account_id', v)} filter={canPayFrom} /></Field>
        </div> : <>
          <div className="grid2">
            <Field label={f.type === 'in' ? 'Received from (optional)' : 'Paid to (optional)'}><input list="parties" value={f.party} onChange={(e) => set('party', e.target.value)} placeholder="Name for the slip" /></Field>
            <Field label={f.type === 'in' ? 'Received into' : 'Paid from'}><AccountSelect accounts={data.accounts} value={f.account_id} onChange={(v) => set('account_id', v)} filter={f.type === 'in' ? isMoney : canPayFrom} /></Field>
          </div>
          <datalist id="parties">{parties.map((p) => <option key={p} value={p} />)}</datalist>
          <Field label={f.type === 'in' ? 'Student / client (optional)' : 'Spent on student / client (optional)'}><ClientSelect clients={data.contacts} value={f.contact_id} onChange={(v) => set('contact_id', v)} /></Field>
        </>}
        <Field label="Reference / cheque no. (optional)"><input value={f.reference} onChange={(e) => set('reference', e.target.value)} /></Field>
        {err && <p className="error">{err}</p>}
        <div className="modal-foot wrap">
          {tx && isAdmin && <ConfirmButton onConfirm={del} ask="Really delete this entry?" />}
          <span style={{ flex: 1 }} />
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          {canEdit && f.type !== 'transfer' && <button type="button" className="btn" disabled={busy} onClick={(e) => e.currentTarget.form.reportValidity() && save(true)}>Save and print {f.type === 'in' ? 'receipt' : 'slip'}</button>}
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
