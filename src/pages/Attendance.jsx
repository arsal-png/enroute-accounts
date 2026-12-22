import React, { useCallback, useEffect, useState } from 'react'
import { useStore } from '../lib/store.jsx'
import { att, DAYS, FINE_LABEL, clock, hhmm, time12, dow, lateText } from '../lib/attendance.js'
import { money, fmtDate, downloadCSV } from '../lib/format.js'
import { PageHead, Modal, Field, Empty } from '../components/ui.jsx'

const monthEnd = (m) => { const [y, n] = m.split('-').map(Number); return `${m}-${new Date(y, n, 0).getDate()}` }
const Late = ({ r }) => (r.late_minutes ? <span className="badge late">{lateText(r.late_minutes)}</span> : <span className="badge ok">On time</span>)

export default function Attendance() {
  const { profile, isAdmin, canEdit, reload } = useStore()
  const [s, setS] = useState(null)      // { today, rules, members, day: today's rows }
  const [month, setMonth] = useState('')
  const [rows, setRows] = useState([]); const [who, setWho] = useState('')
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false)
  const [edit, setEdit] = useState(null); const [pay, setPay] = useState(null); const [showRules, setShowRules] = useState(false)

  const loadToday = useCallback(async () => {
    const [today, rules, members] = await Promise.all([att.today(), att.rules(), att.members()])
    const day = await att.log(today, today)
    setS({ today, rules, members, day }); setMonth((m) => m || today.slice(0, 7))
  }, [])
  const loadMonth = useCallback(async () => { if (month) setRows(await att.log(month + '-01', monthEnd(month))) }, [month])
  const run = useCallback(async (fn) => { try { setErr(''); await fn() } catch (e) { setErr(e.message) } }, [])

  useEffect(() => {
    run(loadToday)
    const t = setInterval(() => document.visibilityState === 'visible' && run(loadToday), 60000)
    return () => clearInterval(t)
  }, [run, loadToday])
  useEffect(() => { run(loadMonth) }, [run, loadMonth])

  const refresh = async () => { await loadToday(); await loadMonth(); window.dispatchEvent(new Event('attendance')) }
  const act = async (fn) => { setBusy(true); await run(async () => { await fn(); await refresh() }); setBusy(false) }

  if (!s) return <><PageHead title="Attendance" />{err ? <p className="error">{err}</p> : <p className="muted">Loading…</p>}</>

  const { rules, today } = s
  const mine = s.day.find((r) => r.user_id === profile.id)
  const tracked = s.members.some((m) => m.id === profile.id)
  const offToday = rules.off_days.includes(dow(today))
  const board = [...s.members.map((m) => ({ ...m, r: s.day.find((r) => r.user_id === m.id) }))]
    .sort((a, b) => (a.r ? 0 : 1) - (b.r ? 0 : 1) || (a.r && b.r ? a.r.check_in.localeCompare(b.r.check_in) : a.name.localeCompare(b.name)))
  const shown = rows.filter((r) => !who || (r.user_id || r.member_name) === who)
  const names = [...new Map(rows.map((r) => [r.user_id || r.member_name, r.member_name]))].sort((a, b) => a[1].localeCompare(b[1]))
  const summary = names.map(([id, name]) => {
    const x = rows.filter((r) => (r.user_id || r.member_name) === id)
    const sum = (...st) => x.filter((r) => st.includes(r.fine_status)).reduce((t, r) => t + +r.fine, 0)
    return { id, name, days: x.length, late: x.filter((r) => r.late_minutes).length, due: sum('due'), settled: sum('paid', 'deducted') }
  })
  const seesFines = canEdit
  const exportCSV = () => downloadCSV(`enroute-attendance-${month}.csv`, [['Date', 'Name', 'Check in', 'Check out', 'Minutes late', 'Fine', 'Fine status', 'Note'],
    ...shown.map((r) => [r.day, r.member_name, clock(r.check_in), clock(r.check_out), r.late_minutes, r.fine ?? '', FINE_LABEL[r.fine_status] || '', r.note])])

  return (
    <>
      <PageHead title="Attendance" sub={`Office starts at ${time12(rules.start_time)}${rules.grace_minutes ? `, with ${rules.grace_minutes} minutes’ grace` : ''}.${+rules.fine_amount ? ` Late fine: ${money(rules.fine_amount)}.` : ''}`}>
        {isAdmin && <><button className="btn" onClick={() => setShowRules(true)}>Rules & fine</button><button className="btn" onClick={() => setEdit({ day: today })}>+ Add record</button></>}
      </PageHead>
      {err && <p className="error mb-err">{err}</p>}
      {isAdmin && !+rules.fine_amount && <div className="card warn-card row-card"><span>No fine amount is set, so late arrivals are marked but not fined.</span><button className="btn sm" onClick={() => setShowRules(true)}>Set the fine</button></div>}

      {tracked && <div className="card checkin">
        <div>
          <p className="muted">{fmtDate(today)}</p>
          <h2>{profile.full_name || profile.email}</h2>
          {mine ? <p>In at <strong>{clock(mine.check_in)}</strong>{mine.check_out && <> · Out at <strong>{clock(mine.check_out)}</strong></>} <Late r={mine} />{+mine.fine > 0 && <span className="muted"> Fine {money(mine.fine)} · {FINE_LABEL[mine.fine_status]}</span>}</p>
            : <p className="muted">{offToday ? 'Today is a day off. You can still check in.' : 'You have not checked in today.'}</p>}
        </div>
        {!mine && <button className="btn in big" disabled={busy} onClick={() => act(att.checkIn)}>{busy ? 'Saving…' : 'Check in'}</button>}
        {mine && !mine.check_out && <button className="btn big" disabled={busy} onClick={() => act(att.checkOut)}>{busy ? 'Saving…' : 'Check out'}</button>}
      </div>}

      <div className="card flush">
        <div className="card-head pad"><h3>Today · {s.day.length} of {s.members.length} in{offToday ? ' (day off)' : ''}</h3></div>
        <div className="table-wrap"><table className="table"><thead><tr><th>Name</th><th>In</th><th>Out</th><th>Status</th></tr></thead>
          <tbody>{board.map(({ id, name, r }) => <tr key={id}><td><strong>{name}</strong></td><td>{r ? clock(r.check_in) : ''}</td><td>{r ? clock(r.check_out) : ''}</td><td>{r ? <Late r={r} /> : <span className="muted">{offToday ? 'Day off' : 'Not in yet'}</span>}</td></tr>)}</tbody></table></div>
      </div>

      <div className="filters card">
        <label>Month <input type="month" value={month} max={today.slice(0, 7)} onChange={(e) => e.target.value && setMonth(e.target.value)} /></label>
        <select aria-label="Team member" value={who} onChange={(e) => setWho(e.target.value)}><option value="">Everyone</option>{names.map(([id, n]) => <option key={id} value={id}>{n}</option>)}</select>
        <button className="btn" onClick={exportCSV} disabled={!shown.length}>Export CSV</button>
      </div>

      {summary.length > 0 && <div className="card flush">
        <div className="card-head pad"><h3>Month summary</h3></div>
        <div className="table-wrap"><table className="table"><thead><tr><th>Name</th><th className="r">Days in</th><th className="r">Late</th>{seesFines && <><th className="r">Fines due</th><th className="r">Settled</th></>}</tr></thead>
          <tbody>{summary.filter((x) => !who || x.id === who).map((x) => <tr key={x.id}><td>{x.name}</td><td className="r">{x.days}</td><td className="r">{x.late}</td>{seesFines && <><td className="r strong">{x.due ? money(x.due) : '—'}</td><td className="r">{x.settled ? money(x.settled) : '—'}</td></>}</tr>)}</tbody></table></div>
      </div>}

      <div className="card flush">
        <div className="card-head pad"><h3>Log</h3></div>
        {shown.length ? <div className="table-wrap"><table className="table"><thead><tr><th>Date</th><th>Name</th><th>In</th><th>Out</th><th>Status</th><th>Fine</th>{isAdmin && <th></th>}</tr></thead>
          <tbody>{shown.map((r) => <tr key={r.id}>
            <td className="nowrap">{fmtDate(r.day)}</td>
            <td>{r.member_name}{r.edited && <span className="tag sm" title="An admin added or corrected this record">edited</span>}{r.note && <div className="muted small">{r.note}</div>}</td>
            <td className="nowrap">{clock(r.check_in)}</td><td className="nowrap">{clock(r.check_out)}</td><td><Late r={r} /></td>
            <td className="nowrap">{+r.fine > 0 && <>{money(r.fine)} <span className={'badge ' + (r.fine_status === 'due' ? 'late' : 'plain')}>{FINE_LABEL[r.fine_status]}</span></>}</td>
            {isAdmin && <td className="r nowrap">{+r.fine > 0 && <button className="btn sm" onClick={() => setPay(r)}>Settle fine</button>} {r.user_id && <button className="btn sm" onClick={() => setEdit(r)}>Edit</button>}</td>}
          </tr>)}</tbody></table></div> : <Empty>No attendance recorded this month.</Empty>}
      </div>

      {edit && <RecordForm r={edit} members={s.members} today={today} onClose={() => setEdit(null)} onDone={refresh} />}
      {pay && <FineForm r={pay} onClose={() => setPay(null)} onDone={async () => { await refresh(); await reload() }} />}
      {showRules && <RulesForm rules={rules} onClose={() => setShowRules(false)} onDone={refresh} />}
    </>
  )
}

function useSave(onDone, onClose) {
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false)
  const save = async (fn) => { setErr(''); setBusy(true); try { await fn(); await onDone(); onClose() } catch (e) { setErr(e.message); setBusy(false) } }
  return { err, busy, save }
}

function RecordForm({ r, members, today, onClose, onDone }) {
  const [f, setF] = useState({ user_id: r.user_id || '', day: r.day, in: hhmm(r.check_in), out: hhmm(r.check_out), note: r.note || '' })
  const [del, setDel] = useState(false)
  const { err, busy, save } = useSave(onDone, onClose)
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  return (
    <Modal title={r.id ? `${r.member_name} · ${fmtDate(r.day)}` : 'Add attendance record'} onClose={onClose}>
      <form className="form" onSubmit={(e) => { e.preventDefault(); save(() => att.save(f)) }}>
        {!r.id && <div className="grid2">
          <Field label="Team member"><select value={f.user_id} onChange={set('user_id')} required><option value="">Select…</option>{members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></Field>
          <Field label="Date"><input type="date" max={today} value={f.day} onChange={set('day')} required /></Field>
        </div>}
        <div className="grid2">
          <Field label="Check in"><input type="time" value={f.in} onChange={set('in')} required /></Field>
          <Field label="Check out (optional)"><input type="time" value={f.out} onChange={set('out')} /></Field>
        </div>
        <Field label="Note" hint="Lateness and the fine are worked out again when you save."><input value={f.note} onChange={set('note')} placeholder="e.g. Forgot to check in" /></Field>
        {err && <p className="error">{err}</p>}
        <div className="modal-foot">
          {r.id && <button type="button" className="btn danger ghost" disabled={busy} onClick={() => (del ? save(() => att.remove(r.id)) : setDel(true))}>{del ? 'Delete this record?' : 'Delete'}</button>}
          <span style={{ flex: 1 }} /><button type="button" className="btn" onClick={onClose}>Cancel</button><button className="btn primary" disabled={busy}>Save</button>
        </div>
      </form>
    </Modal>
  )
}

function FineForm({ r, onClose, onDone }) {
  const { data } = useStore()
  const accounts = data.accounts.filter((a) => ['cash', 'bank'].includes(a.subtype) && !a.archived)
  const [status, setStatus] = useState(r.fine_status === 'due' ? 'paid' : r.fine_status)
  const [account, setAccount] = useState(accounts.find((a) => a.subtype === 'cash')?.id || accounts[0]?.id || '')
  const { err, busy, save } = useSave(onDone, onClose)
  return (
    <Modal title={`Fine · ${r.member_name}`} onClose={onClose}>
      <form className="form" onSubmit={(e) => { e.preventDefault(); save(() => att.setFine(r.id, status, account)) }}>
        <p>{money(r.fine)} for {fmtDate(r.day)}, {lateText(r.late_minutes)}.</p>
        <Field label="What happened with this fine?"><select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="paid">Paid by the team member</option><option value="deducted">Cut from salary</option><option value="waived">Waived</option><option value="due">Still due</option></select></Field>
        {status === 'paid' && <Field label="Received into" hint="Saved as Money In under Late Fines Collected."><select value={account} onChange={(e) => setAccount(e.target.value)} required>{accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></Field>}
        {status === 'deducted' && <p className="note">When you pay the salary, enter the reduced amount in Transactions. Nothing is added to the books here.</p>}
        {err && <p className="error">{err}</p>}
        <div className="modal-foot"><span style={{ flex: 1 }} /><button type="button" className="btn" onClick={onClose}>Cancel</button><button className="btn primary" disabled={busy}>Save</button></div>
      </form>
    </Modal>
  )
}

function RulesForm({ rules, onClose, onDone }) {
  const [f, setF] = useState({ start_time: rules.start_time.slice(0, 5), grace_minutes: rules.grace_minutes, fine_amount: +rules.fine_amount, off_days: rules.off_days })
  const { err, busy, save } = useSave(onDone, onClose)
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const toggle = (d) => setF({ ...f, off_days: f.off_days.includes(d) ? f.off_days.filter((x) => x !== d) : [...f.off_days, d] })
  return (
    <Modal title="Attendance rules" onClose={onClose}>
      <form className="form" onSubmit={(e) => { e.preventDefault(); save(() => att.saveRules({ ...f, grace_minutes: +f.grace_minutes, fine_amount: +f.fine_amount })) }}>
        <div className="grid2">
          <Field label="Office starts at"><input type="time" value={f.start_time} onChange={set('start_time')} required /></Field>
          <Field label="Grace (minutes)"><input type="number" min="0" max="240" step="1" value={f.grace_minutes} onChange={set('grace_minutes')} required /></Field>
        </div>
        <Field label="Fine per late day (PKR)" hint="0 means no fine."><input type="number" min="0" step="any" value={f.fine_amount} onChange={set('fine_amount')} required /></Field>
        <fieldset className="days"><legend>Days off (never late)</legend>{DAYS.map((d, i) => <label className="check" key={d}><input type="checkbox" checked={f.off_days.includes(i)} onChange={() => toggle(i)} /> {d}</label>)}</fieldset>
        <p className="muted small">Changes apply from the next check-in. Fines already recorded stay the same.</p>
        {err && <p className="error">{err}</p>}
        <div className="modal-foot"><span style={{ flex: 1 }} /><button type="button" className="btn" onClick={onClose}>Cancel</button><button className="btn primary" disabled={busy}>Save</button></div>
      </form>
    </Modal>
  )
}

// Shown at the top of every page until the person has checked in for the day.
export function CheckInReminder() {
  const { profile } = useStore()
  const [due, setDue] = useState(false); const [busy, setBusy] = useState(false); const [err, setErr] = useState('')
  const look = useCallback(async () => {
    try {
      const [today, rules, members] = await Promise.all([att.today(), att.rules(), att.members()])
      const day = await att.log(today, today)
      setDue(members.some((m) => m.id === profile.id) && !rules.off_days.includes(dow(today)) && !day.some((r) => r.user_id === profile.id))
    } catch { setDue(false) }
  }, [profile.id])
  useEffect(() => {
    const vis = () => document.visibilityState === 'visible' && look()
    look(); window.addEventListener('attendance', look); document.addEventListener('visibilitychange', vis)
    return () => { window.removeEventListener('attendance', look); document.removeEventListener('visibilitychange', vis) }
  }, [look])
  if (!due) return null
  const go = async () => { setBusy(true); setErr(''); try { await att.checkIn(); await look() } catch (e) { setErr(e.message) } setBusy(false) }
  return <div className="reminder"><span>{err || 'You have not checked in today.'}</span><button className="btn in sm" disabled={busy} onClick={go}>{busy ? 'Saving…' : 'Check in'}</button></div>
}
