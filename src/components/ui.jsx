import React from 'react'
import { money } from '../lib/format.js'

export function Modal({ title, onClose, children, wide }) {
  return (
    <div className="modal-bg" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={'modal' + (wide ? ' wide' : '')} role="dialog" aria-label={title}>
        <div className="modal-head"><h3>{title}</h3><button className="icon-btn" onClick={onClose} aria-label="Close">×</button></div>
        {children}
      </div>
    </div>
  )
}
export const Field = ({ label, children, hint }) => (
  <label className="field"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>
)
export const Stat = ({ label, value, tone, sub }) => (
  <div className={'stat ' + (tone || '')}><div className="stat-label">{label}</div><div className="stat-value">{value}</div>{sub && <div className="stat-sub">{sub}</div>}</div>
)
export const Amount = ({ v, signed }) => <span className={'amt' + (signed && v < 0 ? ' neg' : '')}>{money(v)}</span>
export const Empty = ({ children }) => <div className="empty">{children}</div>
export function PageHead({ title, sub, children }) {
  return <div className="page-head"><div><h1>{title}</h1>{sub && <p>{sub}</p>}</div><div className="actions">{children}</div></div>
}
export function AccountSelect({ accounts, value, onChange, filter, placeholder = 'Select…', required, extra, first }) {
  const list = accounts.filter((a) => !a.archived && (!filter || filter(a)))
  const groups = ['asset', 'liability', 'equity', 'income', 'expense'].sort((a, b) => (b === first) - (a === first))
  return (
    <select value={value || ''} onChange={(e) => onChange(e.target.value)} required={required}>
      <option value="">{placeholder}</option>{extra}
      {groups.map((g) => {
        const items = list.filter((a) => a.type === g)
        return items.length ? <optgroup key={g} label={g[0].toUpperCase() + g.slice(1)}>{items.map((a) => <option key={a.id} value={a.id}>{a.code} · {a.name}</option>)}</optgroup> : null
      })}
    </select>
  )
}
