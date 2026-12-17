import React, { useState } from 'react'
import { Link } from 'react-router-dom'
import { useStore } from '../lib/store.jsx'
import { balances, profitLoss, monthlySeries, clientSummary, isMoney, isPartner } from '../lib/ledger.js'
import { money, today } from '../lib/format.js'
import { PageHead, Stat } from '../components/ui.jsx'
import { TxTable } from './Transactions.jsx'
import TxForm from '../components/TxForm.jsx'

function Bars({ series }) {
  const max = Math.max(1, ...series.flatMap((s) => [s.in, s.out]))
  const H = 150
  return (
    <div className="bars">
      {series.map((s) => (
        <div className="bar-col" key={s.key} title={`${s.label}: in ${money(s.in)}, out ${money(s.out)}`}>
          <div className="bar-pair" style={{ height: H }}>
            <div className="bar in" style={{ height: (s.in / max) * H }} />
            <div className="bar out" style={{ height: (s.out / max) * H }} />
          </div>
          <span>{s.label}</span>
        </div>
      ))}
    </div>
  )
}

export default function Dashboard() {
  const { data, canEdit } = useStore()
  const [edit, setEdit] = useState(null)
  const b = balances(data)
  const money_ = data.accounts.filter(isMoney)
  const totalCash = money_.reduce((s, a) => s + b[a.id], 0)
  const partners = data.accounts.filter(isPartner)
  const d = new Date(); const monthStart = today().slice(0, 8) + '01'
  const month = profitLoss(data, monthStart, today())
  const all = profitLoss(data, '0000-00-00', today())
  const clients = data.contacts.filter((c) => c.kind !== 'vendor').map((c) => ({ c, ...clientSummary(data, c) }))
  const pending = clients.reduce((s, x) => s + x.remaining, 0)
  const recent = [...data.transactions].sort((a, b) => b.date.localeCompare(a.date) || (b.created_at || '').localeCompare(a.created_at || '')).slice(0, 8)
  const topExp = month.exp.sort((a, b) => b.amount - a.amount).slice(0, 6)

  return (
    <>
      <PageHead title="Dashboard" sub={d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}>
        {canEdit && <><button className="btn in" onClick={() => setEdit('in')}>+ Money In</button><button className="btn out" onClick={() => setEdit('out')}>− Money Out</button></>}
      </PageHead>
      <div className="stats">
        <Stat label="Total cash (bank + hand)" value={money(totalCash)} tone="navy" sub={money_.map((a) => `${a.name.replace(' Account', '')}: ${money(b[a.id])}`).join(' · ')} />
        <Stat label="Received this month" value={money(month.totalIncome)} tone="green" />
        <Stat label="Spent this month" value={money(month.totalExpense)} tone="red" />
        <Stat label="Profit this month" value={money(month.net)} tone={month.net >= 0 ? 'green' : 'red'} sub={`All time: ${money(all.net)}`} />
        <Stat label="Pending from clients" value={money(pending)} tone="orange" sub={`${clients.filter((x) => x.remaining > 0).length} clients with balance due`} />
      </div>
      <div className="grid-dash">
        <div className="card">
          <div className="card-head"><h3>Money in vs out · last 6 months</h3><div className="legend"><i className="in" />In <i className="out" />Out</div></div>
          <Bars series={monthlySeries(data, 6)} />
        </div>
        <div className="card">
          <div className="card-head"><h3>Bank & cash</h3><Link to="/bank-cash">Details →</Link></div>
          {money_.map((a) => <div className="line" key={a.id}><span>{a.name}</span><strong className={b[a.id] < 0 ? 'neg' : ''}>{money(b[a.id])}</strong></div>)}
          <div className="card-head sub"><h4>Company owes partners</h4></div>
          {partners.map((a) => <div className="line" key={a.id}><span>{a.name}</span><strong>{money(b[a.id])}</strong></div>)}
        </div>
        <div className="card">
          <div className="card-head"><h3>Where money went this month</h3><Link to="/reports">Reports →</Link></div>
          {topExp.length ? topExp.map((a) => (
            <div className="hbar" key={a.id}><div className="hbar-top"><span>{a.name}</span><strong>{money(a.amount)}</strong></div><div className="hbar-track"><div style={{ width: (a.amount / topExp[0].amount) * 100 + '%' }} /></div></div>
          )) : <p className="muted">No expenses yet this month.</p>}
        </div>
        <div className="card">
          <div className="card-head"><h3>Clients with balance due</h3><Link to="/clients">All clients →</Link></div>
          {clients.filter((x) => x.remaining > 0).sort((a, b) => b.remaining - a.remaining).slice(0, 6).map((x) => (
            <Link to={'/clients/' + x.c.id} className="line" key={x.c.id}><span>{x.c.name}</span><strong className="orange">{money(x.remaining)}</strong></Link>
          ))}
          {!clients.some((x) => x.remaining > 0) && <p className="muted">Nothing pending. Add a deal amount on a client to track it.</p>}
        </div>
      </div>
      <div className="card flush"><div className="card-head pad"><h3>Recent entries</h3><Link to="/transactions">All transactions →</Link></div><TxTable rows={recent} onOpen={(t) => setEdit(t)} /></div>
      {edit && <TxForm tx={typeof edit === 'object' ? edit : null} initial={typeof edit === 'string' ? { type: edit } : {}} onClose={() => setEdit(null)} />}
    </>
  )
}
