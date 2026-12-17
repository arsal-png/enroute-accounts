// Double-entry engine. Every record is turned into balanced journal lines;
// all balances and reports are computed from these lines.
export const TYPE_LABEL = { asset: 'Asset', liability: 'Liability', equity: 'Equity', income: 'Income', expense: 'Expense' }
export const isMoney = (a) => a && (a.subtype === 'bank' || a.subtype === 'cash')
export const isPartner = (a) => a && (a.subtype === 'partner' || a.subtype === 'loan')
// Where money can be paid FROM: bank, cash, or a partner who paid on the company's behalf
export const canPayFrom = (a) => isMoney(a) || isPartner(a)
const debitNormal = (type) => type === 'asset' || type === 'expense'

export function postings(data) {
  const lines = []
  const push = (date, account_id, debit, credit, src) => account_id && lines.push({ date, account_id, debit: +debit || 0, credit: +credit || 0, ...src })
  const openEq = data.accounts.find((a) => a.subtype === 'equity_open')?.id
  for (const a of data.accounts) {
    const ob = +a.opening_balance || 0
    if (!ob || a.subtype === 'equity_open') continue
    const src = { source: 'opening', ref: a.id, memo: 'Opening balance', date: '0000-00-00' }
    if (debitNormal(a.type)) { push(src.date, a.id, ob, 0, src); push(src.date, openEq, 0, ob, src) }
    else { push(src.date, a.id, 0, ob, src); push(src.date, openEq, ob, 0, src) }
  }
  for (const t of data.transactions) {
    const amt = +t.amount || 0
    const src = { source: 'tx', ref: t.id, memo: t.description, contact_id: t.contact_id }
    if (t.type === 'in') { push(t.date, t.account_id, amt, 0, src); push(t.date, t.category_id, 0, amt, src) }
    else if (t.type === 'out') { push(t.date, t.category_id, amt, 0, src); push(t.date, t.account_id, 0, amt, src) }
    else if (t.type === 'transfer') { push(t.date, t.to_account_id, amt, 0, src); push(t.date, t.account_id, 0, amt, src) }
  }
  for (const j of data.journals) {
    for (const l of j.lines || []) push(j.date, l.account_id, l.debit, l.credit, { source: 'journal', ref: j.id, memo: l.memo || j.description })
  }
  return lines
}

// signed balance in the account's natural direction
export function balances(data, { from = '0000-00-00', to = '9999-12-31' } = {}) {
  const map = {}
  for (const a of data.accounts) map[a.id] = 0
  const byId = Object.fromEntries(data.accounts.map((a) => [a.id, a]))
  for (const l of postings(data)) {
    if (l.date < from || l.date > to) continue
    const a = byId[l.account_id]; if (!a) continue
    map[a.id] += debitNormal(a.type) ? l.debit - l.credit : l.credit - l.debit
  }
  return map
}

export function profitLoss(data, from, to) {
  const b = balances(data, { from, to })
  const inc = data.accounts.filter((a) => a.type === 'income').map((a) => ({ ...a, amount: b[a.id] })).filter((a) => a.amount)
  const exp = data.accounts.filter((a) => a.type === 'expense').map((a) => ({ ...a, amount: b[a.id] })).filter((a) => a.amount)
  const totalIncome = inc.reduce((s, a) => s + a.amount, 0)
  const totalExpense = exp.reduce((s, a) => s + a.amount, 0)
  return { inc, exp, totalIncome, totalExpense, net: totalIncome - totalExpense }
}

export function balanceSheet(data, asOf) {
  const b = balances(data, { to: asOf })
  const group = (type) => data.accounts.filter((a) => a.type === type).map((a) => ({ ...a, amount: b[a.id] })).filter((a) => a.amount)
  const assets = group('asset'), liabilities = group('liability'), equity = group('equity')
  const earnings = data.accounts.filter((a) => a.type === 'income').reduce((s, a) => s + b[a.id], 0)
    - data.accounts.filter((a) => a.type === 'expense').reduce((s, a) => s + b[a.id], 0)
  const sum = (x) => x.reduce((s, a) => s + a.amount, 0)
  return { assets, liabilities, equity, earnings, totalAssets: sum(assets), totalLiab: sum(liabilities), totalEquity: sum(equity) + earnings }
}

export function trialBalance(data, asOf) {
  const rows = {}
  for (const l of postings(data)) {
    if (l.date > asOf) continue
    rows[l.account_id] ??= { debit: 0, credit: 0 }
    rows[l.account_id].debit += l.debit; rows[l.account_id].credit += l.credit
  }
  return data.accounts.filter((a) => rows[a.id]).map((a) => {
    const net = rows[a.id].debit - rows[a.id].credit
    return { ...a, debit: net > 0 ? net : 0, credit: net < 0 ? -net : 0 }
  })
}

// Running statement for one account
export function accountLedger(data, accountId, from = '0000-00-00', to = '9999-12-31') {
  const a = data.accounts.find((x) => x.id === accountId); if (!a) return { rows: [], opening: 0, closing: 0 }
  const sign = debitNormal(a.type) ? 1 : -1
  const all = postings(data).filter((l) => l.account_id === accountId).sort((x, y) => x.date.localeCompare(y.date))
  let opening = 0; const rows = []
  for (const l of all) {
    const delta = sign * (l.debit - l.credit)
    if (l.date < from) { opening += delta; continue }
    if (l.date > to) continue
    rows.push({ ...l, delta })
  }
  let run = opening
  for (const r of rows) { run += r.delta; r.balance = run }
  return { rows, opening, closing: run }
}

// Client summary: deal value, money received, money spent on them
export function clientSummary(data, contact) {
  const tx = data.transactions.filter((t) => t.contact_id === contact.id)
  const received = tx.filter((t) => t.type === 'in').reduce((s, t) => s + +t.amount, 0)
  const spent = tx.filter((t) => t.type === 'out').reduce((s, t) => s + +t.amount, 0)
  const deal = +contact.deal_value || 0
  return { deal, received, remaining: Math.max(deal - received, 0), spent, balance: received - spent, profit: deal - spent, tx }
}

export function monthlySeries(data, months = 6) {
  const out = []
  const now = new Date()
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
    out.push({ key, label: d.toLocaleDateString('en-US', { month: 'short' }), in: 0, out: 0 })
  }
  const idx = Object.fromEntries(out.map((o, i) => [o.key, i]))
  for (const t of data.transactions) {
    const i = idx[(t.date || '').slice(0, 7)]; if (i === undefined) continue
    if (t.type === 'in') out[i].in += +t.amount
    if (t.type === 'out') out[i].out += +t.amount
  }
  return out
}
