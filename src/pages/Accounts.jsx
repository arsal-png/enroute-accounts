import React, { useState } from 'react'
import { useStore } from '../lib/store.jsx'
import { balances, TYPE_LABEL } from '../lib/ledger.js'
import { money } from '../lib/format.js'
import { PageHead } from '../components/ui.jsx'
import AccountForm from '../components/AccountForm.jsx'

export default function Accounts() {
  const { data, canEdit } = useStore()
  const [edit, setEdit] = useState(null); const [arch, setArch] = useState(false)
  const b = balances(data)
  return (
    <>
      <PageHead title="Chart of Accounts" sub="Categories for every rupee: income heads, expense heads, bank/cash, partners.">
        <label className="check"><input type="checkbox" checked={arch} onChange={(e) => setArch(e.target.checked)} /> Show archived</label>
        {canEdit && <button className="btn primary" onClick={() => setEdit({})}>+ New account</button>}
      </PageHead>
      {Object.keys(TYPE_LABEL).map((type) => (
        <div className="card flush" key={type}>
          <div className="card-head pad"><h3>{TYPE_LABEL[type]}</h3></div>
          <table className="table"><tbody>
            {data.accounts.filter((a) => a.type === type && (arch || !a.archived)).sort((x, y) => x.code.localeCompare(y.code)).map((a) => (
              <tr key={a.id} className="click" onClick={() => canEdit && setEdit(a)}>
                <td className="muted" style={{ width: 70 }}>{a.code}</td><td>{a.name}{a.subtype && <span className="tag sm">{a.subtype}</span>}{a.archived && <span className="tag sm">archived</span>}</td>
                <td className="r strong">{money(b[a.id])}</td></tr>))}
          </tbody></table>
        </div>
      ))}
      {edit && <AccountForm account={edit.id ? edit : null} onClose={() => setEdit(null)} />}
    </>
  )
}
