// Dashboard periods. Every period ends today, and the chart bars cover exactly the same days as the figures.
import { isoLocal } from './format.js'
export const PERIODS = [['month', 'This month'], ['30d', '30 days'], ['60d', '60 days'], ['90d', '90 days'], ['6m', '6 months'], ['9m', '9 months'], ['12m', '1 year'], ['24m', '2 years']]
export const periodText = (p) => (p === 'month' ? 'this month' : 'last ' + PERIODS.find((x) => x[0] === p)[1])

export function periodRange(p, now = new Date()) {
  const y = now.getFullYear(), m = now.getMonth(), d = now.getDate(), n = parseInt(p)
  let from
  if (p === 'month') from = new Date(y, m, 1)
  else if (p.endsWith('d')) from = new Date(y, m, d - n + 1)
  else { const last = new Date(y, m - n + 1, 0).getDate(); from = new Date(y, m - n, Math.min(d, last) + 1) } // day after the same date n months ago
  return { from: isoLocal(from), to: isoLocal(now) }
}

export function periodSeries(transactions, p, now = new Date()) {
  const { from, to } = periodRange(p, now), end = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const days = { month: 5, '30d': 5, '60d': 10, '90d': 15 }[p], months = p === '24m' ? 3 : 1
  const mon = (d) => d.toLocaleDateString('en-US', { month: 'short' }), yr = (d) => String(d.getFullYear()).slice(2)
  const out = []
  for (let s = new Date(from + 'T00:00:00'); s <= end;) {
    const next = days ? new Date(s.getFullYear(), s.getMonth(), s.getDate() + days) : new Date(s.getFullYear(), Math.floor(s.getMonth() / months) * months + months, 1)
    const last = new Date(next.getFullYear(), next.getMonth(), next.getDate() - 1), e = last > end ? end : last
    const label = days ? `${s.getDate()} ${mon(s)}` : months === 1 || mon(s) === mon(e) ? `${mon(s)} ${yr(s)}` : `${mon(s)}–${mon(e)} ${yr(e)}`
    out.push({ from: isoLocal(s), to: isoLocal(e), label, in: 0, out: 0 })
    s = next
  }
  for (const t of transactions) {
    if (t.type === 'transfer' || t.date < from || t.date > to) continue
    const b = out.find((x) => t.date <= x.to); if (b) b[t.type] += +t.amount
  }
  return out
}
