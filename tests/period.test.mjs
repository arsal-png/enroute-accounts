import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PERIODS, periodRange, periodSeries } from '../src/lib/period.js'
const now = new Date(2026, 11, 22, 15)
test('period start dates', () => {
  const want = { month: '2026-12-01', '30d': '2026-11-23', '60d': '2026-10-24', '90d': '2026-09-24', '6m': '2026-06-23', '9m': '2026-03-23', '12m': '2025-12-23', '24m': '2024-12-23' }
  for (const [p] of PERIODS) assert.deepEqual(periodRange(p, now), { from: want[p], to: '2026-12-22' }, p)
  assert.equal(periodRange('6m', new Date(2026, 7, 31)).from, '2026-03-01') // 31 Feb does not exist
})
test('bars join up, cover the period and add up to it', () => {
  const tx = []; for (let i = 0; i < 900; i++) { const d = new Date(2026, 11, 25 - i); tx.push({ type: ['in', 'out', 'transfer'][i % 3], amount: i + 1, date: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }) }
  for (const today of [now, new Date(2026, 2, 31), new Date(2028, 1, 29), new Date(2026, 11, 1)]) for (const [p] of PERIODS) {
    const r = periodRange(p, today), s = periodSeries(tx, p, today)
    assert.equal(s[0].from, r.from, p); assert.equal(s.at(-1).to, r.to, p); assert.ok(s.length <= 13, p + s.length)
    s.slice(1).forEach((b, i) => assert.equal(+new Date(b.from + 'T12:00') - +new Date(s[i].to + 'T12:00') < 90000000, true))
    for (const k of ['in', 'out']) assert.equal(s.reduce((n, b) => n + b[k], 0), tx.filter((t) => t.type === k && t.date >= r.from && t.date <= r.to).reduce((n, t) => n + t.amount, 0), p + k)
  }
})
