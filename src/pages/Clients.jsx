import React, { useRef, useState } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { useStore } from '../lib/store.jsx'
import { insert, update, remove, removeWhere } from '../lib/db.js'
import { clientSummary, isMoney } from '../lib/ledger.js'
import { suggestCategory } from '../lib/categorize.js'
import { money, fmtDate, today, downloadCSV } from '../lib/format.js'
import { saveStudent, addNote } from '../lib/team.js'
import { STAGES, stageLabel, statusFor, GROUPS, FIELDS, DOCS } from '../lib/student.js'
import { PageHead, Modal, Field, Stat, Empty, AccountSelect } from '../components/ui.jsx'
import ConfirmButton from '../components/ConfirmButton.jsx'
import { TxTable } from './Transactions.jsx'
import TxForm from '../components/TxForm.jsx'

const Stage = ({ c }) => (c.kind === 'vendor' ? <span className="badge plain">Vendor</span> : <span className={'badge ' + (c.stage === 'approved' ? 'ok' : c.stage === 'rejected' ? 'late' : 'plain')}>{stageLabel(c.stage)}</span>)
// Everyone on the team, plus the name already saved if that person has since left
function CounsellorSelect({ value, onChange, disabled }) {
  const { data } = useStore()
  const names = value && !data.team.includes(value) ? [...data.team, value] : data.team
  return <select value={value || ''} onChange={(e) => onChange(e.target.value)} disabled={disabled}><option value="">Not assigned</option>{names.map((n) => <option key={n} value={n}>{n}</option>)}</select>
}
const isOpen = (c) => !['approved', 'rejected', 'closed'].includes(c.stage)

function ClientForm({ c, onClose }) {
  const { data, reload, canEdit, desk } = useStore()
  const nav = useNavigate()
  const [f, setF] = useState({ kind: 'client', stage: c ? '' : 'inquiry', ...Object.fromEntries(['name', 'deal_title', 'deal_value', 'commission', 'commission_to', 'notes', ...FIELDS.map((x) => x[0])].map((k) => [k, c?.[k] ?? ''])), ...(c && { kind: c.kind || 'client', stage: c.stage || '' }) })
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false)
  const [pay, setPay] = useState({ amount: '', date: today(), account_id: data.accounts.find((a) => a.subtype === 'cash')?.id || '', description: '' })
  const savedId = useRef(c?.id) // a retry after a failed payment must not add the student twice
  const already = c ? clientSummary(data, c).received : 0
  const now = Number(pay.amount) || 0
  const pending = Math.max((Number(f.deal_value) || 0) - already - now, 0)
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const setP = (k) => (e) => setPay({ ...pay, [k]: e.target.value })
  async function save(e) {
    e.preventDefault(); setErr('')
    const paying = f.kind === 'client' && now > 0
    if (paying && !pay.account_id) return setErr('Choose where the payment was received.')
    if (paying && !pay.description.trim()) return setErr('Write what the payment is for.')
    setBusy(true)
    const row = { name: f.name.trim(), kind: f.kind, stage: f.stage || null, deal_title: f.deal_title, deal_value: Number(f.deal_value) || 0, commission: Number(f.commission) || 0, commission_to: f.commission_to.trim(), notes: f.notes }
    if (f.stage) row.status = statusFor(f.stage)
    for (const [k, , type] of FIELDS) row[k] = type === 'date' ? f[k] || null : String(f[k]).trim()
    try {
      if (desk) savedId.current = await saveStudent(savedId.current, row)
      else if (savedId.current) await update('contacts', savedId.current, row)
      else savedId.current = (await insert('contacts', { documents: [], ...row })).id
      if (paying) {
        const tx = { type: 'in', date: pay.date, amount: now, account_id: pay.account_id, to_account_id: null, contact_id: savedId.current, party: row.name, description: pay.description.trim(), reference: '' }
        await insert('transactions', { ...tx, category_id: suggestCategory(tx, data.accounts) || 'acc-4000' })
      }
      await reload(); onClose(); if (!c) nav('/clients/' + savedId.current)
    } catch (x) { setErr(x.message); setBusy(false) }
  }
  return (
    <Modal title={c ? 'Edit ' + c.name : 'New student'} onClose={onClose} wide>
      <form className="form" onSubmit={save}>
        <div className="grid2">
          <Field label="Full name"><input value={f.name} onChange={set('name')} required autoFocus /></Field>
          <Field label="Stage"><select value={f.stage} onChange={set('stage')}>{!c?.stage && c && <option value="">Not set</option>}{STAGES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
        </div>
        <Field label="Case / service"><input value={f.deal_title} onChange={set('deal_title')} placeholder="e.g. USA student visa" /></Field>
        {!desk && f.kind === 'client' && <div className="paybox">
          <h4>Payment</h4>
          <div className="gridfit">
            <Field label="Total deal (PKR)"><input type="number" min="0" step="any" inputMode="decimal" value={f.deal_value} onChange={set('deal_value')} /></Field>
            {c && <Field label="Received so far"><output>{money(already)}</output></Field>}
            <Field label={c ? 'Received now (PKR)' : 'Received (PKR)'}><input type="number" min="0" step="any" inputMode="decimal" value={pay.amount} onChange={setP('amount')} placeholder="0" /></Field>
            <Field label="Pending"><output className="orange">{money(pending)}</output></Field>
          </div>
          <div className="gridfit">
            <Field label="Commission to pay (PKR)"><input type="number" min="0" step="any" inputMode="decimal" value={f.commission} onChange={set('commission')} placeholder="0" /></Field>
            <Field label="Commission goes to"><input value={f.commission_to} onChange={set('commission_to')} placeholder="Who referred this student" /></Field>
          </div>
          {now > 0 && <><div className="gridfit">
            <Field label="What is it for?"><input value={pay.description} onChange={setP('description')} placeholder="e.g. First installment" required /></Field>
            <Field label="Received into"><AccountSelect accounts={data.accounts} value={pay.account_id} onChange={(v) => setPay({ ...pay, account_id: v })} filter={isMoney} /></Field>
            <Field label="Date received"><input type="date" value={pay.date} onChange={setP('date')} required /></Field>
          </div><p className="muted small">This is saved as a payment, with its own receipt.</p></>}
        </div>}
        {GROUPS.map(([title, fields]) => <React.Fragment key={title}><h4>{title}</h4><div className="gridfit">{fields.map(([k, label, type]) => <Field key={k} label={label}>{k === 'counsellor' ? <CounsellorSelect value={f[k]} onChange={(v) => setF({ ...f, [k]: v })} /> : <input type={type || 'text'} value={f[k]} onChange={set(k)} />}</Field>)}</div></React.Fragment>)}
        {!desk && <><Field label="Notes"><textarea rows="2" value={f.notes} onChange={set('notes')} /></Field>
        <Field label="Type"><select value={f.kind} onChange={set('kind')}><option value="client">Student / client</option><option value="vendor">Vendor / supplier</option><option value="other">Other</option></select></Field></>}
        {err && <p className="error">{err}</p>}
        <div className="modal-foot"><span style={{ flex: 1 }} /><button type="button" className="btn" onClick={onClose}>Cancel</button>{(canEdit || desk) && <button className="btn primary" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>}</div>
      </form>
    </Modal>
  )
}

function DeleteForm({ c, count, onClose }) {
  const { reload } = useStore()
  const nav = useNavigate()
  const [how, setHow] = useState('keep'); const [err, setErr] = useState('')
  const go = async () => {
    try { if (how === 'all' && count) await removeWhere('transactions', 'contact_id', c.id); await remove('contacts', c.id); onClose(); nav('/clients'); await reload() } catch (x) { setErr(x.message) }
  }
  return (
    <Modal title={'Delete ' + c.name} onClose={onClose}>
      <div className="form">
        <p>This removes the student’s details, documents list and follow-up notes.</p>
        {count > 0 && <Field label={`What about their ${count} payment ${count === 1 ? 'entry' : 'entries'}?`} hint={how === 'keep' ? 'Your cash and bank balances stay the same.' : 'Your cash, bank and profit figures will change.'}>
          <select value={how} onChange={(e) => setHow(e.target.value)}><option value="keep">Keep the payments in the accounts</option><option value="all">Delete the payments too</option></select></Field>}
        {err && <p className="error">{err}</p>}
        <div className="modal-foot"><span style={{ flex: 1 }} /><button className="btn" onClick={onClose}>Cancel</button><ConfirmButton onConfirm={go} ask={how === 'all' && count ? 'Really delete everything?' : 'Really delete?'}>Delete student</ConfirmButton></div>
      </div>
    </Modal>
  )
}

function Assign({ c }) {
  const { reload, canEdit, desk } = useStore()
  const [busy, setBusy] = useState(false); const [err, setErr] = useState('')
  const save = async (counsellor) => { setBusy(true); setErr(''); try { await (desk ? saveStudent(c.id, { counsellor }) : update('contacts', c.id, { counsellor })); await reload() } catch (x) { setErr(x.message) } setBusy(false) }
  return <div className="card assign"><Field label="Counsellor"><CounsellorSelect value={c.counsellor} onChange={save} disabled={!(canEdit || desk) || busy} /></Field>{err && <p className="error">{err}</p>}</div>
}

function Documents({ c }) {
  const { reload, canEdit, desk } = useStore()
  const [busy, setBusy] = useState(false); const [err, setErr] = useState('')
  const have = c.documents || []
  const toggle = async (d) => { setBusy(true); setErr(''); try { const documents = have.includes(d) ? have.filter((x) => x !== d) : [...have, d]; await (desk ? saveStudent(c.id, { documents }) : update('contacts', c.id, { documents })); await reload() } catch (x) { setErr(x.message) } setBusy(false) }
  return <div className="card"><div className="card-head"><h3>Documents received</h3><span className="muted">{have.length} of {DOCS.length}</span></div>
    <div className="gridfit tight">{DOCS.map((d) => <label className="check" key={d}><input type="checkbox" checked={have.includes(d)} disabled={!(canEdit || desk) || busy} onChange={() => toggle(d)} /> {d}</label>)}</div>{err && <p className="error">{err}</p>}</div>
}

function Notes({ c }) {
  const { data, reload, canEdit, isAdmin, desk } = useStore()
  const [body, setBody] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false)
  const rows = data.contact_notes.filter((n) => n.contact_id === c.id).sort((a, b) => b.created_at.localeCompare(a.created_at))
  const add = async (e) => { e.preventDefault(); if (!body.trim()) return; setBusy(true); setErr(''); try { await (desk ? addNote(c.id, body.trim()) : insert('contact_notes', { contact_id: c.id, body: body.trim() })); setBody(''); await reload() } catch (x) { setErr(x.message) } setBusy(false) }
  const del = async (id) => { try { await remove('contact_notes', id); await reload() } catch (x) { setErr(x.message) } }
  return <div className="card"><h3>Follow-up notes</h3>
    {(canEdit || desk) && <form className="note-add" onSubmit={add}><input aria-label="New note" value={body} onChange={(e) => setBody(e.target.value)} placeholder="e.g. Called, will bring the bank statement on Monday" /><button className="btn primary" disabled={busy}>Add note</button></form>}
    {err && <p className="error">{err}</p>}
    {rows.map((n) => <div className="line" key={n.id}><div>{n.body}<div className="muted small">{fmtDate(n.created_at.slice(0, 10))}{n.author ? ' · ' + n.author : ''}</div></div>{isAdmin && <ConfirmButton small onConfirm={() => del(n.id)} />}</div>)}
    {!rows.length && <p className="muted">No notes yet.</p>}</div>
}

function ClientDetail({ c }) {
  const { data, canEdit, isAdmin, desk } = useStore()
  const [edit, setEdit] = useState(false); const [del, setDel] = useState(false); const [tx, setTx] = useState(null)
  const s = clientSummary(data, c)
  const rows = [...s.tx].sort((a, b) => b.date.localeCompare(a.date))
  const pct = s.deal ? Math.min(100, (s.received / s.deal) * 100) : 0
  return (
    <>
      <PageHead title={c.name} sub={<><Stage c={c} /> {[c.deal_title, c.phone].filter(Boolean).join(' · ')}</>}>
        <Link className="btn" to="/clients">← All students</Link>
        <Link className="btn" to={'/print/student/' + c.id}>Print profile</Link>
        {(canEdit || desk) && <button className="btn" onClick={() => setEdit(true)}>Edit</button>}
        {canEdit && <><button className="btn in" onClick={() => setTx({ type: 'in', contact_id: c.id, party: c.name })}>+ Received</button><button className="btn out" onClick={() => setTx({ type: 'out', contact_id: c.id })}>− Spent</button>{s.commissionLeft > 0 && <button className="btn" onClick={() => setTx({ type: 'out', contact_id: c.id, category_id: 'acc-5820', party: c.commission_to, description: 'Commission for ' + c.name })}>Pay commission</button>}</>}
        {isAdmin && <button className="btn danger ghost" onClick={() => setDel(true)}>Delete</button>}
      </PageHead>
      {c.kind !== 'vendor' && <Assign c={c} />}
      {!desk && <><div className="stats six">
        <Stat label="Total deal" value={money(s.deal)} tone="navy" sub={s.deal ? '' : 'Not entered yet'} />
        <Stat label="Received" value={money(s.received)} tone="green" sub={s.deal ? pct.toFixed(0) + '% of deal' : ''} />
        <Stat label="Remaining to receive" value={money(s.remaining)} tone="orange" />
        <Stat label="Spent on this student" value={money(s.spent)} tone="red" sub={s.commissionPaid ? 'Includes commission paid' : ''} />
        <Stat label={'Commission' + (c.commission_to ? ' · ' + c.commission_to : '')} value={money(s.commission)} tone="orange" sub={s.commission || s.commissionPaid ? `Paid ${money(s.commissionPaid)} · Left ${money(s.commissionLeft)}` : 'Not entered yet'} />
        <Stat label="In hand from this student" value={money(s.balance)} tone={s.balance >= 0 ? 'green' : 'red'} sub="Received − spent" />
      </div>
      {s.deal > 0 && <div className="progress"><div style={{ width: pct + '%' }} /></div>}
      <div className="card flush"><div className="card-head pad"><h3>Payments</h3></div><TxTable rows={rows} onOpen={setTx} showClient={false} /></div></>}
      <div className="card"><h3>Details</h3>
        {GROUPS.map(([title, fields]) => { const x = fields.filter(([k]) => c[k]); return x.length > 0 && <React.Fragment key={title}><h4>{title}</h4><dl className="facts">{x.map(([k, l, t]) => <div key={k}><dt>{l}</dt><dd>{t === 'date' ? fmtDate(c[k]) : c[k]}</dd></div>)}</dl></React.Fragment> })}
        {!FIELDS.some(([k]) => c[k]) && <p className="muted">No details added yet. Click Edit to add them.</p>}
        {c.notes && <><h4>Notes</h4><p>{c.notes}</p></>}
      </div>
      <Documents c={c} />
      <Notes c={c} />
      {edit && <ClientForm c={c} onClose={() => setEdit(false)} />}
      {del && <DeleteForm c={c} count={rows.length} onClose={() => setDel(false)} />}
      {tx && <TxForm tx={tx.id ? tx : null} initial={tx.id ? {} : tx} onClose={() => setTx(null)} />}
    </>
  )
}

export default function Clients() {
  const { id } = useParams()
  const { data, canEdit, desk } = useStore()
  const [add, setAdd] = useState(false); const [q, setQ] = useState(''); const [st, setSt] = useState(''); const [who, setWho] = useState('')
  const nav = useNavigate()
  const c = id && data.contacts.find((x) => x.id === id)
  if (c) return <ClientDetail key={c.id} c={c} />
  const due = (x) => x.follow_up && x.follow_up <= today() && isOpen(x) && x.kind !== 'vendor'
  const match = (x) => (st === 'vendor' ? x.kind === 'vendor' : x.kind !== 'vendor' && (!st || (st === 'due' ? due(x) : st === 'none' ? !x.stage : x.stage === st)))
  const forWho = (x) => !who || (who === '-' ? !x.counsellor : x.counsellor === who)
  const counsellors = [...new Set([...data.team, ...data.contacts.map((x) => x.counsellor).filter(Boolean)])].sort((a, b) => a.localeCompare(b))
  const text = (x) => [x.name, x.deal_title, x.phone, x.cnic, x.passport_no, x.country, x.university, x.counsellor].join(' ').toLowerCase()
  const rows = data.contacts.filter((x) => match(x) && forWho(x) && text(x).includes(q.trim().toLowerCase()))
    .map((x) => ({ x, ...clientSummary(data, x) })).sort((a, b) => b.remaining - a.remaining || a.x.name.localeCompare(b.x.name))
  const T = rows.reduce((t, r) => ({ deal: t.deal + r.deal, received: t.received + r.received, remaining: t.remaining + r.remaining, spent: t.spent + r.spent }), { deal: 0, received: 0, remaining: 0, spent: 0 })
  const nDue = data.contacts.filter(due).length
  const exportCSV = () => downloadCSV('enroute-students.csv', [['Name', 'Stage', 'Case', ...FIELDS.map((x) => x[1]), 'Documents', 'Deal', 'Received', 'Remaining', 'Spent', 'Balance', 'Commission', 'Commission to', 'Commission paid'],
    ...rows.map((r) => [r.x.name, stageLabel(r.x.stage), r.x.deal_title, ...FIELDS.map((x) => r.x[x[0]]), (r.x.documents || []).join('; '), r.deal, r.received, r.remaining, r.spent, r.balance, r.commission, r.x.commission_to, r.commissionPaid])])
  return (
    <>
      <PageHead title={desk ? 'Students' : 'Students & Clients'} sub={desk ? 'Each student’s details, documents and progress.' : 'Each student’s details, progress and payments.'}>
        {!desk && <button className="btn" onClick={exportCSV}>Export CSV</button>}
        {(canEdit || desk) && <button className="btn primary" onClick={() => setAdd(true)}>+ New student</button>}
      </PageHead>
      {nDue > 0 && st !== 'due' && <div className="card warn-card row-card"><span>{nDue} {nDue === 1 ? 'student needs' : 'students need'} a follow-up.</span><button className="btn sm" onClick={() => setSt('due')}>Show</button></div>}
      {!desk && <div className="stats">
        <Stat label="Total deals" value={money(T.deal)} tone="navy" /><Stat label="Received" value={money(T.received)} tone="green" />
        <Stat label="Remaining" value={money(T.remaining)} tone="orange" /><Stat label="Spent on students" value={money(T.spent)} tone="red" />
      </div>}
      <div className="filters card"><input placeholder="Search name, phone, CNIC, passport, country…" value={q} onChange={(e) => setQ(e.target.value)} />
        <select aria-label="Stage" value={st} onChange={(e) => setSt(e.target.value)}><option value="">All stages</option><option value="due">Follow-up due</option>{STAGES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}<option value="none">Stage not set</option>{!desk && <option value="vendor">Vendors</option>}</select>
        <select aria-label="Counsellor" value={who} onChange={(e) => setWho(e.target.value)}><option value="">All counsellors</option>{counsellors.map((n) => <option key={n} value={n}>{n}</option>)}<option value="-">Not assigned</option></select></div>
      <div className="card flush">{rows.length ? <div className="table-wrap"><table className="table">
        <thead><tr><th>Name</th><th>Stage</th><th>Counsellor</th><th>Case</th>{desk ? <><th>Country</th><th>Documents</th></> : <><th className="r">Deal</th><th className="r">Received</th><th className="r">Remaining</th><th className="r">Spent</th><th className="r">Balance</th></>}</tr></thead>
        <tbody>{rows.map((r) => <tr key={r.x.id} className="click" onClick={() => nav('/clients/' + r.x.id)}>
          <td><strong>{r.x.name}</strong>{r.x.phone && <div className="muted small">{r.x.phone}</div>}</td><td><Stage c={r.x} />{due(r.x) && <div className="neg small">Follow up {fmtDate(r.x.follow_up)}</div>}</td><td>{r.x.counsellor || <span className="muted">—</span>}</td><td className="muted">{r.x.deal_title}</td>
          {desk ? <><td>{r.x.country}</td><td>{(r.x.documents || []).length} of {DOCS.length}</td></> : <><td className="r">{r.deal ? money(r.deal) : <span className="muted">—</span>}</td><td className="r pos">{money(r.received)}</td>
          <td className="r orange">{r.remaining ? money(r.remaining) : ''}</td><td className="r neg">{r.spent ? money(r.spent) : ''}</td><td className="r strong">{money(r.balance)}</td></>}</tr>)}</tbody>
      </table></div> : <Empty>{q || st || who ? 'No students match.' : 'No students yet. Add the first one.'}</Empty>}</div>
      {add && <ClientForm onClose={() => setAdd(false)} />}
    </>
  )
}
