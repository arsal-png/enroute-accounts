import React from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useStore } from '../lib/store.jsx'
import { clientSummary, isMoney } from '../lib/ledger.js'
import { money, fmtDate, today } from '../lib/format.js'
import { amountInWords } from '../lib/words.js'
import { GROUPS, stageLabel } from '../lib/student.js'
import { BRAND } from '../brand.js'
import { Empty } from '../components/ui.jsx'

const slipNo = (t) => `${t.type === 'in' ? 'RC' : 'PV'}-${String(t.slip_no || 0).padStart(5, '0')}`

function Letterhead({ s, title, children }) {
  return <header className="lh"><img src="./logo.png" alt={s.company_name || BRAND.name} /><div className="lh-co">{s.address}<br />{[s.phone, s.email].filter(Boolean).join(' · ')}</div><div className="lh-t"><h2>{title}</h2>{children}</div></header>
}
const Row = ({ l, children }) => <div className="sl-row"><span>{l}</span><strong>{children || '\u00a0'}</strong></div>
const Sign = ({ l, sub }) => <div className="sign"><i />{l}{sub && <small>{sub}</small>}</div>

function Page({ children }) {
  const nav = useNavigate()
  return <><div className="no-print print-bar"><button className="btn" onClick={() => nav(-1)}>← Back</button><button className="btn primary" onClick={() => window.print()}>Print</button><span className="muted">To save a PDF, choose “Save as PDF” in the print window.</span></div>{children}</>
}

export function Slip() {
  const { id } = useParams(); const { data } = useStore()
  const t = data.transactions.find((x) => x.id === id)
  if (!t || t.type === 'transfer') return <Empty>There is no slip for this entry.</Empty>
  const acc = (x) => data.accounts.find((a) => a.id === x), con = data.contacts.find((c) => c.id === t.contact_id), s = data.settings, money_in = t.type === 'in'
  const from = acc(t.account_id)
  const method = isMoney(from) ? (from.subtype === 'cash' ? 'Cash' : from.name) : from?.name
  const deal = +con?.deal_value || 0
  // paid so far = up to and including this receipt, so an old receipt reprints with the same figures
  const paid = money_in && deal ? data.transactions.filter((x) => x.contact_id === con.id && x.type === 'in' && (x.date < t.date || (x.date === t.date && (x.slip_no || 0) <= (t.slip_no || 0)))).reduce((n, x) => n + +x.amount, 0) : 0
  const copy = (name) => <section className="slip" key={name}>
    <Letterhead s={s} title={money_in ? 'Payment Receipt' : 'Payment Slip'}><p>No. <b>{slipNo(t)}</b></p><p>Date <b>{fmtDate(t.date)}</b></p></Letterhead>
    <div className="sl-body">
      <div className="sl-main">
        <Row l={money_in ? 'Received from' : 'Paid to'}>{t.party || (money_in && con?.name)}</Row>
        <Row l="For">{t.description || acc(t.category_id)?.name}</Row>
        {!money_in && <Row l="Category">{acc(t.category_id)?.name}</Row>}
        {con && (!money_in || t.party && t.party !== con.name || con.deal_title) && <Row l="Student">{[con.name, con.deal_title].filter(Boolean).join(' · ')}</Row>}
        <Row l={money_in ? 'Received in' : 'Paid from'}>{[method, t.reference && !t.reference.startsWith('Old sheet') && 'Ref. ' + t.reference].filter(Boolean).join(' · ')}</Row>
      </div>
      <div className="sl-amt"><span>Amount</span><b>{money(t.amount)}</b><small>{amountInWords(t.amount)}</small></div>
    </div>
    {deal > 0 && money_in && <div className="sl-deal"><span>Total agreed <b>{money(deal)}</b></span><span>Paid so far <b>{money(paid)}</b></span><span>Remaining <b>{money(Math.max(deal - paid, 0))}</b></span></div>}
    <div className="signs">{money_in ? <><Sign l="Student / payer" /><Sign l="Received by" sub="Signature and stamp" /></> : <><Sign l="Prepared by" /><Sign l="Approved by" /><Sign l="Received by" sub="Name, CNIC and signature" /></>}</div>
    <footer>{name}</footer>
  </section>
  return <Page><div className="sheet two">{copy('Office copy')}<div className="cut" />{copy(money_in ? 'Student copy' : 'Receiver’s copy')}</div></Page>
}

export function StudentSheet() {
  const { id } = useParams(); const { data } = useStore()
  const c = data.contacts.find((x) => x.id === id)
  if (!c) return <Empty>This student was not found.</Empty>
  const s = clientSummary(data, c), paid = s.tx.filter((t) => t.type === 'in').sort((a, b) => a.date.localeCompare(b.date))
  return <Page><div className="sheet"><section className="profile">
    <Letterhead s={data.settings} title="Student Profile"><p>Printed <b>{fmtDate(today())}</b></p></Letterhead>
    <h1>{c.name}</h1><p className="pf-sub">{[c.deal_title, stageLabel(c.stage)].filter(Boolean).join(' · ')}</p>
    {GROUPS.map(([title, fields]) => <div key={title} className="pf-g"><h4>{title}</h4><dl className="facts">{fields.filter(([k]) => k !== 'follow_up').map(([k, l, ty]) => <div key={k}><dt>{l}</dt><dd>{(ty === 'date' ? fmtDate(c[k]) : c[k]) || '—'}</dd></div>)}</dl></div>)}
    <div className="pf-g"><h4>Documents received</h4><p>{(c.documents || []).join(', ') || 'None yet'}</p></div>
    <div className="pf-g"><h4>Payments</h4>
      <table className="table"><thead><tr><th>Date</th><th>Receipt no.</th><th>For</th><th className="r">Amount</th></tr></thead>
        <tbody>{paid.map((t) => <tr key={t.id}><td className="nowrap">{fmtDate(t.date)}</td><td>{slipNo(t)}</td><td>{t.description}</td><td className="r">{money(t.amount)}</td></tr>)}{!paid.length && <tr><td colSpan="4">No payments yet</td></tr>}</tbody></table>
      <div className="sl-deal">{s.deal > 0 && <span>Total agreed <b>{money(s.deal)}</b></span>}<span>Received <b>{money(s.received)}</b></span>{s.deal > 0 && <span>Remaining <b>{money(s.remaining)}</b></span>}</div></div>
    <div className="signs"><Sign l="Student" /><Sign l="For Enroute Consultants" sub="Signature and stamp" /></div>
  </section></div></Page>
}
