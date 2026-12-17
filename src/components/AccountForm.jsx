import React, { useState } from 'react'
import { useStore } from '../lib/store.jsx'
import { insert, update, remove } from '../lib/db.js'
import { postings } from '../lib/ledger.js'
import { Modal, Field } from './ui.jsx'

const SUB = { asset: [['', 'General'], ['bank', 'Bank account'], ['cash', 'Cash'], ['ar', 'Receivable']], liability: [['', 'General'], ['partner', 'Partner account'], ['loan', 'Loan / lender']], equity: [['', 'General']], income: [['', 'General']], expense: [['', 'General']] }

export default function AccountForm({ account, initial = {}, onClose }) {
  const { data, reload, canEdit } = useStore()
  const [f, setF] = useState(account || { code: '', name: '', type: 'expense', subtype: '', opening_balance: 0, archived: false, ...initial })
  const [err, setErr] = useState('')
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }))
  const used = account && postings(data).some((l) => l.account_id === account.id && l.source !== 'opening')

  async function save(e) {
    e.preventDefault(); setErr('')
    if (data.accounts.some((a) => a.code === f.code && a.id !== account?.id)) return setErr('That code is already used.')
    const row = { code: f.code, name: f.name.trim(), type: f.type, subtype: f.subtype || null, opening_balance: Number(f.opening_balance) || 0, archived: !!f.archived }
    try { account ? await update('accounts', account.id, row) : await insert('accounts', row); await reload(); onClose() } catch (x) { setErr(x.message) }
  }
  async function del() {
    if (!confirm('Delete this account?')) return
    try { await remove('accounts', account.id); await reload(); onClose() } catch (x) { setErr(x.message) }
  }
  const nextCode = () => { const base = { asset: 1000, liability: 2000, equity: 3000, income: 4000, expense: 5000 }[f.type]; let c = base; while (data.accounts.some((a) => +a.code === c)) c += 10; return String(c) }

  return (
    <Modal title={account ? 'Edit account' : 'New account'} onClose={onClose}>
      <form className="form" onSubmit={save}>
        <div className="grid2">
          <Field label="Type"><select value={f.type} onChange={(e) => { set('type', e.target.value); set('subtype', '') }} disabled={used}>
            <option value="asset">Asset</option><option value="liability">Liability</option><option value="equity">Equity</option><option value="income">Income</option><option value="expense">Expense</option></select></Field>
          <Field label="Kind"><select value={f.subtype || ''} onChange={(e) => set('subtype', e.target.value)}>{SUB[f.type].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
        </div>
        <div className="grid2">
          <Field label="Code"><input value={f.code} onChange={(e) => set('code', e.target.value)} onFocus={() => !f.code && set('code', nextCode())} required /></Field>
          <Field label="Opening balance" hint="Balance before your first entry here."><input type="number" step="any" value={f.opening_balance} onChange={(e) => set('opening_balance', e.target.value)} /></Field>
        </div>
        <Field label="Name"><input value={f.name} onChange={(e) => set('name', e.target.value)} required placeholder="e.g. Meezan Bank, Zain – Partner Account" /></Field>
        {account && <label className="check"><input type="checkbox" checked={!!f.archived} onChange={(e) => set('archived', e.target.checked)} /> Archived (hide from forms)</label>}
        {err && <p className="error">{err}</p>}
        <div className="modal-foot">
          {account && canEdit && !used && <button type="button" className="btn danger ghost" onClick={del}>Delete</button>}
          <span style={{ flex: 1 }} /><button type="button" className="btn" onClick={onClose}>Cancel</button>{canEdit && <button className="btn primary">Save</button>}
        </div>
      </form>
    </Modal>
  )
}
