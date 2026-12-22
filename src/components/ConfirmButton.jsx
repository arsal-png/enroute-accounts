import React, { useEffect, useState } from 'react'
// Deletes on the second click, so one wrong tap never removes anything.
export default function ConfirmButton({ onConfirm, ask = 'Really delete?', small, children = 'Delete' }) {
  const [sure, setSure] = useState(false); const [busy, setBusy] = useState(false)
  useEffect(() => { if (!sure) return; const t = setTimeout(() => setSure(false), 4000); return () => clearTimeout(t) }, [sure])
  const go = async (e) => { e.stopPropagation(); if (!sure) return setSure(true); setBusy(true); try { await onConfirm() } finally { setBusy(false); setSure(false) } }
  return <button type="button" disabled={busy} className={'btn danger' + (small ? ' sm' : '') + (sure ? ' sure' : ' ghost')} onClick={go}>{busy ? 'Deleting…' : sure ? ask : children}</button>
}
