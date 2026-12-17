import React, { useState } from 'react'
import { useStore } from '../lib/store.jsx'
import { profitLoss, balanceSheet, trialBalance, accountLedger, isMoney } from '../lib/ledger.js'
import { money, today, fmtDate, downloadCSV, isoLocal } from '../lib/format.js'
import { PageHead } from '../components/ui.jsx'

const TABS = [['pl', 'Profit & Loss'], ['monthly', 'Monthly Summary'], ['bs', 'Balance Sheet'], ['cash', 'Cash Summary'], ['tb', 'Trial Balance'], ['gl', 'Account Ledger']]

const Row = ({ l, v, strong, indent, tone }) => <div className={'rrow' + (strong ? ' strong' : '') + (indent ? ' indent' : '')}><span>{l}</span><span className={tone || ''}>{money(v)}</span></div>

export default function Reports() {
  const { data } = useStore()
  const [tab, setTab] = useState('pl')
  const y = new Date().getFullYear()
  const [from, setFrom] = useState(`${y}-01-01`); const [to, setTo] = useState(today())
  const [acc, setAcc] = useState(data.accounts[0]?.id)
  const name = data.settings?.company_name || 'Enroute Consultants'
  const preset = (k) => {
    const d = new Date(); const iso = isoLocal
    if (k === 'month') { setFrom(iso(new Date(d.getFullYear(), d.getMonth(), 1, 12))); setTo(today()) }
    if (k === 'last') { setFrom(iso(new Date(d.getFullYear(), d.getMonth() - 1, 1, 12))); setTo(iso(new Date(d.getFullYear(), d.getMonth(), 0, 12))) }
    if (k === 'year') { setFrom(`${d.getFullYear()}-01-01`); setTo(today()) }
    if (k === 'fy') { const s = d.getMonth() >= 6 ? d.getFullYear() : d.getFullYear() - 1; setFrom(`${s}-07-01`); setTo(today()) }
    if (k === 'all') { setFrom('2000-01-01'); setTo(today()) }
  }

  let body = null, csv = null
  if (tab === 'pl') {
    const p = profitLoss(data, from, to)
    csv = [['Account', 'Amount'], ...p.inc.map((a) => [a.name, a.amount]), ['Total income', p.totalIncome], ...p.exp.map((a) => [a.name, a.amount]), ['Total expenses', p.totalExpense], ['Net profit', p.net]]
    body = <>
      <h4>Income</h4>{p.inc.map((a) => <Row key={a.id} l={a.name} v={a.amount} indent />)}<Row l="Total income" v={p.totalIncome} strong tone="pos" />
      <h4>Expenses</h4>{p.exp.sort((a, b) => b.amount - a.amount).map((a) => <Row key={a.id} l={a.name} v={a.amount} indent />)}<Row l="Total expenses" v={p.totalExpense} strong tone="neg" />
      <div className="rtotal"><Row l={p.net >= 0 ? 'Net profit' : 'Net loss'} v={p.net} strong tone={p.net >= 0 ? 'pos' : 'neg'} /></div>
    </>
  }
  if (tab === 'monthly') {
    const months = []
    const s = new Date(from + 'T12:00:00'), e = new Date(to + 'T12:00:00')
    for (let d = new Date(s.getFullYear(), s.getMonth(), 1, 12); d <= e; d = new Date(d.getFullYear(), d.getMonth() + 1, 1, 12)) {
      const a = isoLocal(d), b = isoLocal(new Date(d.getFullYear(), d.getMonth() + 1, 0, 12))
      const p = profitLoss(data, a, b)
      const tx = data.transactions.filter((t) => t.date >= a && t.date <= b)
      months.push({ label: d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' }), inc: p.totalIncome, exp: p.totalExpense, net: p.net,
        cin: tx.filter((t) => t.type === 'in').reduce((x, t) => x + +t.amount, 0), cout: tx.filter((t) => t.type === 'out').reduce((x, t) => x + +t.amount, 0) })
    }
    csv = [['Month', 'Income', 'Expenses', 'Profit', 'All money in', 'All money out'], ...months.map((m) => [m.label, m.inc, m.exp, m.net, m.cin, m.cout])]
    body = <table className="table"><thead><tr><th>Month</th><th className="r">Income</th><th className="r">Expenses</th><th className="r">Profit</th><th className="r">All money in*</th><th className="r">All money out*</th></tr></thead>
      <tbody>{months.map((m) => <tr key={m.label}><td>{m.label}</td><td className="r pos">{money(m.inc)}</td><td className="r neg">{money(m.exp)}</td><td className={'r strong ' + (m.net < 0 ? 'neg' : '')}>{money(m.net)}</td><td className="r muted">{money(m.cin)}</td><td className="r muted">{money(m.cout)}</td></tr>)}</tbody>
      <tfoot><tr><td colSpan="6" className="muted small">* includes partner loans and repayments, which are not income or expenses.</td></tr></tfoot></table>
  }
  if (tab === 'bs') {
    const b = balanceSheet(data, to)
    csv = [['Section', 'Account', 'Amount'], ...b.assets.map((a) => ['Assets', a.name, a.amount]), ...b.liabilities.map((a) => ['Liabilities', a.name, a.amount]), ...b.equity.map((a) => ['Equity', a.name, a.amount]), ['Equity', 'Retained earnings', b.earnings]]
    body = <>
      <h4>Assets</h4>{b.assets.map((a) => <Row key={a.id} l={a.name} v={a.amount} indent />)}<Row l="Total assets" v={b.totalAssets} strong />
      <h4>Liabilities (what the company owes)</h4>{b.liabilities.map((a) => <Row key={a.id} l={a.name} v={a.amount} indent />)}<Row l="Total liabilities" v={b.totalLiab} strong />
      <h4>Equity</h4>{b.equity.map((a) => <Row key={a.id} l={a.name} v={a.amount} indent />)}<Row l="Retained earnings (profit to date)" v={b.earnings} indent /><Row l="Total equity" v={b.totalEquity} strong />
      <div className="rtotal"><Row l="Liabilities + equity" v={b.totalLiab + b.totalEquity} strong /></div>
      {Math.abs(b.totalAssets - b.totalLiab - b.totalEquity) > 0.01 && <p className="error">Out of balance — check journal entries.</p>}
    </>
  }
  if (tab === 'cash') {
    const accs = data.accounts.filter(isMoney)
    const rows = accs.map((a) => { const L = accountLedger(data, a.id, from, to); return { a, open: L.opening, inn: L.rows.reduce((s, r) => s + r.debit, 0), out: L.rows.reduce((s, r) => s + r.credit, 0), close: L.closing } })
    csv = [['Account', 'Opening', 'In', 'Out', 'Closing'], ...rows.map((r) => [r.a.name, r.open, r.inn, r.out, r.close])]
    body = <table className="table"><thead><tr><th>Account</th><th className="r">Opening</th><th className="r">In</th><th className="r">Out</th><th className="r">Closing</th></tr></thead>
      <tbody>{rows.map((r) => <tr key={r.a.id}><td>{r.a.name}</td><td className="r">{money(r.open)}</td><td className="r pos">{money(r.inn)}</td><td className="r neg">{money(r.out)}</td><td className="r strong">{money(r.close)}</td></tr>)}</tbody>
      <tfoot><tr className="strong"><td>Total</td>{['open', 'inn', 'out', 'close'].map((k) => <td key={k} className="r">{money(rows.reduce((s, r) => s + r[k], 0))}</td>)}</tr></tfoot></table>
  }
  if (tab === 'tb') {
    const rows = trialBalance(data, to)
    const D = rows.reduce((s, r) => s + r.debit, 0), C = rows.reduce((s, r) => s + r.credit, 0)
    csv = [['Code', 'Account', 'Debit', 'Credit'], ...rows.map((r) => [r.code, r.name, r.debit, r.credit]), ['', 'Total', D, C]]
    body = <table className="table"><thead><tr><th>Code</th><th>Account</th><th className="r">Debit</th><th className="r">Credit</th></tr></thead>
      <tbody>{rows.map((r) => <tr key={r.id}><td className="muted">{r.code}</td><td>{r.name}</td><td className="r">{r.debit ? money(r.debit) : ''}</td><td className="r">{r.credit ? money(r.credit) : ''}</td></tr>)}</tbody>
      <tfoot><tr className="strong"><td></td><td>Total</td><td className="r">{money(D)}</td><td className="r">{money(C)}</td></tr></tfoot></table>
  }
  if (tab === 'gl') {
    const L = accountLedger(data, acc, from, to)
    csv = [['Date', 'Details', 'Debit', 'Credit', 'Balance'], ...L.rows.map((r) => [r.date, r.memo, r.debit, r.credit, r.balance])]
    body = <>
      <select value={acc} onChange={(e) => setAcc(e.target.value)} className="mb">{data.accounts.map((a) => <option key={a.id} value={a.id}>{a.code} · {a.name}</option>)}</select>
      <table className="table"><thead><tr><th>Date</th><th>Details</th><th className="r">Debit</th><th className="r">Credit</th><th className="r">Balance</th></tr></thead>
        <tbody><tr className="muted"><td></td><td>Opening</td><td></td><td></td><td className="r">{money(L.opening)}</td></tr>
          {L.rows.map((r, i) => <tr key={i}><td className="nowrap">{r.source === 'opening' ? 'Opening' : fmtDate(r.date)}</td><td>{r.memo}</td><td className="r">{r.debit ? money(r.debit) : ''}</td><td className="r">{r.credit ? money(r.credit) : ''}</td><td className="r strong">{money(r.balance)}</td></tr>)}</tbody></table>
    </>
  }
  const asOfOnly = tab === 'bs' || tab === 'tb'
  return (
    <>
      <PageHead title="Reports"><button className="btn" onClick={() => csv && downloadCSV(`enroute-${tab}-${to}.csv`, csv)}>Export CSV</button><button className="btn" onClick={() => window.print()}>Print / PDF</button></PageHead>
      <div className="tabs no-print">{TABS.map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}</div>
      <div className="filters card no-print">
        {!asOfOnly && <><label>From <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label></>}
        <label>{asOfOnly ? 'As of' : 'To'} <input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label>
        {!asOfOnly && <div className="chips">{[['month', 'This month'], ['last', 'Last month'], ['fy', 'Financial year'], ['year', 'This year'], ['all', 'All time']].map(([k, l]) => <button key={k} className="chip" onClick={() => preset(k)}>{l}</button>)}</div>}
      </div>
      <div className="card report">
        <div className="report-head"><img src="./logo.png" alt="" /><div><h2>{TABS.find((t) => t[0] === tab)[1]}</h2><p>{name} · {asOfOnly ? 'As of ' + fmtDate(to) : fmtDate(from) + ' – ' + fmtDate(to)}</p></div></div>
        {body}
      </div>
    </>
  )
}
