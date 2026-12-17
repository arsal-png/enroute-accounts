import React, { useState } from 'react'
import { useStore } from '../lib/store.jsx'
import { balances, accountLedger, isMoney, isPartner } from '../lib/ledger.js'
import { money, fmtDate, downloadCSV } from '../lib/format.js'
import { PageHead, Empty } from '../components/ui.jsx'
import TxForm from '../components/TxForm.jsx'
import AccountForm from '../components/AccountForm.jsx'

export default function BankCash() {
  const { data, canEdit } = useStore()
  const b = balances(data)
  const money_ = data.accounts.filter((a) => isMoney(a) && !a.archived)
  const partners = data.accounts.filter((a) => isPartner(a) && !a.archived)
  const [sel, setSel] = useState(money_[0]?.id)
  const [tx, setTx] = useState(null); const [acc, setAcc] = useState(null)
  const [range, setRange] = useState({ from: '', to: '' })
  const L = accountLedger(data, sel, range.from || undefined, range.to || undefined)
  const a = data.accounts.find((x) => x.id === sel)
  const isLiab = a?.type === 'liability'

  return (
    <>
      <PageHead title="Bank & Cash" sub="Live balances and a running statement for each account.">
        {canEdit && <><button className="btn" onClick={() => setTx({ type: 'transfer' })}>⇄ Transfer</button><button className="btn primary" onClick={() => setAcc({ type: 'asset', subtype: 'bank' })}>+ Add bank / cash account</button></>}
      </PageHead>
      <div className="acct-cards">
        {money_.map((x) => <button key={x.id} className={'acct-card' + (sel === x.id ? ' on' : '')} onClick={() => setSel(x.id)}><span>{x.subtype === 'cash' ? 'Cash' : 'Bank'}</span><strong>{x.name}</strong><em className={b[x.id] < 0 ? 'neg' : ''}>{money(b[x.id])}</em></button>)}
        {partners.map((x) => <button key={x.id} className={'acct-card partner' + (sel === x.id ? ' on' : '')} onClick={() => setSel(x.id)}><span>Company owes</span><strong>{x.name}</strong><em>{money(b[x.id])}</em></button>)}
        {canEdit && <button className="acct-card add" onClick={() => setAcc({ type: 'liability', subtype: 'partner' })}>+ Add partner / lender</button>}
      </div>
      {a && <div className="card flush">
        <div className="card-head pad">
          <h3>{a.name} — statement</h3>
          <div className="actions">
            <input type="date" value={range.from} onChange={(e) => setRange({ ...range, from: e.target.value })} />
            <input type="date" value={range.to} onChange={(e) => setRange({ ...range, to: e.target.value })} />
            <button className="btn sm" onClick={() => downloadCSV(a.name + '.csv', [['Date', 'Details', isLiab ? 'Paid back / used' : 'In', isLiab ? 'Given to company' : 'Out', 'Balance'], ...L.rows.map((r) => [r.date, r.memo, r.debit || '', r.credit || '', r.balance])])}>CSV</button>
            {canEdit && <button className="btn sm" onClick={() => setAcc(a)}>Edit account</button>}
          </div>
        </div>
        {isLiab && <p className="muted pad-x">Credit = money the partner put in or paid on the company's behalf. Debit = money the company paid back. Balance = what the company currently owes.</p>}
        {L.rows.length ? <div className="table-wrap"><table className="table">
          <thead><tr><th>Date</th><th>Details</th><th className="r">{isLiab ? 'Paid back' : 'In'}</th><th className="r">{isLiab ? 'Given' : 'Out'}</th><th className="r">Balance</th></tr></thead>
          <tbody>
            <tr className="muted"><td></td><td>Opening balance</td><td></td><td></td><td className="r">{money(L.opening)}</td></tr>
            {[...L.rows].reverse().map((r, i) => {
              const t = r.source === 'tx' ? data.transactions.find((x) => x.id === r.ref) : null
              return <tr key={i} className={t ? 'click' : ''} onClick={() => t && setTx(t)}>
                <td className="nowrap">{r.source === 'opening' ? '' : fmtDate(r.date)}</td><td>{r.memo || <span className="muted">—</span>}</td>
                <td className="r pos">{r.debit ? money(r.debit) : ''}</td><td className="r neg">{r.credit ? money(r.credit) : ''}</td><td className="r strong">{money(r.balance)}</td></tr>
            })}
          </tbody></table></div> : <Empty>No entries in this period.</Empty>}
      </div>}
      {tx && <TxForm tx={tx.id ? tx : null} initial={tx.id ? {} : tx} onClose={() => setTx(null)} />}
      {acc && <AccountForm account={acc.id ? acc : null} initial={acc.id ? {} : acc} onClose={() => setAcc(null)} />}
    </>
  )
}
