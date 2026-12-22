import React, { useState } from 'react'
import { Link } from 'react-router-dom'
import { useStore } from '../lib/store.jsx'
import { balances, profitLoss, clientSummary, isMoney, isPartner } from '../lib/ledger.js'
import { PERIODS, periodRange, periodSeries, periodText } from '../lib/period.js'
import { money, today, fmtDate } from '../lib/format.js'
import { PageHead, Stat } from '../components/ui.jsx'
import { TxTable } from './Transactions.jsx'
import TxForm from '../components/TxForm.jsx'

function Bars({ series }) {
  const max = Math.max(1, ...series.flatMap((s) => [s.in, s.out]))
  const H = 150
  return (
    <div className="bars">
      {series.map((s) => (
        <div className="bar-col" key={s.from} title={`${fmtDate(s.from)} to ${fmtDate(s.to)}: in ${money(s.in)}, out ${money(s.out)}`}>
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
  const [period, setPeriod] = useState(() => { const p = localStorage.getItem('dash-period'); return PERIODS.some((x) => x[0] === p) ? p : '30d' })
  const pick = (p) => { setPeriod(p); localStorage.setItem('dash-period', p) }
  const range = periodRange(period), text = periodText(period)
  const b = balances(data)
  const money_ = data.accounts.filter(isMoney)
  const totalCash = money_.reduce((s, a) => s + b[a.id], 0)
  const partners = data.accounts.filter(isPartner)
  const d = new Date()
  const sel = profitLoss(data, range.from, range.to)
  const all = profitLoss(data, '0000-00-00', today())
  const clients = data.contacts.filter((c) => c.kind !== 'vendor').map((c) => ({ c, ...clientSummary(data, c) }))
  const pending = clients.reduce((s, x) => s + x.remaining, 0)
  const recent = [...data.transactions].sort((a, b) => b.date.localeCompare(a.date) || (b.created_at || '').localeCompare(a.created_at || '')).slice(0, 8)
  const topExp = sel.exp.sort((a, b) => b.amount - a.amount).slice(0, 6)

  return (
    <>
      <PageHead title="Dashboard" sub={d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}>
        {canEdit && <><button className="btn in" onClick={() => setEdit('in')}>+ Money In</button><button className="btn out" onClick={() => setEdit('out')}>− Money Out</button></>}
      </PageHead>
      <div className="periods no-print" role="group" aria-label="Period">
        {PERIODS.map(([k, l]) => <button type="button" key={k} aria-pressed={k === period} className={k === period ? 'on' : ''} onClick={() => pick(k)}>{l}</button>)}
        <span className="muted small">{fmtDate(range.from)} to {fmtDate(range.to)}</span>
      </div>
      <div className="stats">
        <Stat label="Total cash (bank + hand)" value={money(totalCash)} tone="navy" sub={money_.map((a) => `${a.name.replace(' Account', '')}: ${money(b[a.id])}`).join(' · ')} />
        <Stat label={`Received ${text}`} value={money(sel.totalIncome)} tone="green" />
        <Stat label={`Spent ${text}`} value={money(sel.totalExpense)} tone="red" />
        <Stat label={`Profit ${text}`} value={money(sel.net)} tone={sel.net >= 0 ? 'green' : 'red'} sub={`All time: ${money(all.net)}`} />
        <Stat label="Pending from clients" value={money(pending)} tone="orange" sub={`${clients.filter((x) => x.remaining > 0).length} with balance due`} />
      </div>
      <div className="grid-dash">
        <div className="card">
          <div className="card-head"><h3>Money in vs out · {text}</h3><div className="legend"><i className="in" />In <i className="out" />Out</div></div>
          <Bars series={periodSeries(data.transactions, period)} />
          <p className="muted small">“In” here also counts money put in by partners and loans. “Received” above does not.</p>
        </div>
        <div className="card">
          <div className="card-head"><h3>Bank & cash</h3><Link to="/bank-cash">Details →</Link></div>
          {money_.map((a) => <div className="line" key={a.id}><span>{a.name}</span><strong className={b[a.id] < 0 ? 'neg' : ''}>{money(b[a.id])}</strong></div>)}
          <div className="card-head sub"><h4>Company owes partners</h4></div>
          {partners.map((a) => <div className="line" key={a.id}><span>{a.name}</span><strong>{money(b[a.id])}</strong></div>)}
        </div>
        <div className="card">
          <div className="card-head"><h3>Where money went · {text}</h3><Link to="/reports">Reports →</Link></div>
          {topExp.length ? topExp.map((a) => (
            <div className="hbar" key={a.id}><div className="hbar-top"><span>{a.name}</span><strong>{money(a.amount)}</strong></div><div className="hbar-track"><div style={{ width: (a.amount / topExp[0].amount) * 100 + '%' }} /></div></div>
          )) : <p className="muted">No expenses in this period.</p>}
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
