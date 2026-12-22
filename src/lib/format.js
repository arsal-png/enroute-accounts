let CUR = 'PKR'
export const setCurrency = (c) => { CUR = c || 'PKR' }
export const money = (n, cur = CUR) => {
  const v = Number(n || 0)
  try { return new Intl.NumberFormat('en-US', { style: 'currency', currency: cur, maximumFractionDigits: 2 }).format(v) }
  catch { return cur + ' ' + v.toLocaleString() }
}
export const num = (n) => Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 2 })
export const isoLocal = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export const today = () => isoLocal(new Date())
export const fmtDate = (s) => (s ? new Date(s + 'T00:00:00').toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '')
// Every entry has its own code: RC = received, PV = paid out, TR = transfer
export const txCode = (t) => `${{ in: 'RC', out: 'PV', transfer: 'TR' }[t.type]}-${String(t.slip_no || 0).padStart(5, '0')}`
export function downloadCSV(name, rows) {
  const csv = rows.map((r) => r.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\n')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
  a.download = name; a.click()
}
