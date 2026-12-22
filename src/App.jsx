import React, { useState } from 'react'
import { Routes, Route, NavLink, Navigate } from 'react-router-dom'
import { StoreProvider, useStore } from './lib/store.jsx'
import { DEMO, RECOVERY } from './lib/db.js'
import { BRAND } from './brand.js'
import Logo from './components/Logo.jsx'
import Login from './pages/Login.jsx'
import Dashboard from './pages/Dashboard.jsx'
import Transactions from './pages/Transactions.jsx'
import BankCash from './pages/BankCash.jsx'
import Clients from './pages/Clients.jsx'
import Accounts from './pages/Accounts.jsx'
import Journals from './pages/Journals.jsx'
import Reports from './pages/Reports.jsx'
import Users from './pages/Users.jsx'
import { Slip, StudentSheet } from './pages/Print.jsx'
import Settings from './pages/Settings.jsx'
import Attendance, { CheckInReminder } from './pages/Attendance.jsx'
import PasswordForm from './components/PasswordForm.jsx'

const NAV = [
  ['/', 'Dashboard', '◧'],
  ['/attendance', 'Attendance', '◷'],
  ['/transactions', 'Transactions', '⇄'],
  ['/bank-cash', 'Bank & Cash', '▣'],
  ['/clients', 'Students & Clients', '◉'],
  ['/reports', 'Reports', '▤'],
  ['/accounts', 'Chart of Accounts', '☰'],
  ['/journals', 'Journal Entries', '✎'],
]

function Shell() {
  const { session, profile, data, error, signOut, isAdmin, desk } = useStore()
  const [open, setOpen] = useState(false)
  const [pw, setPw] = useState(RECOVERY)
  if (session === undefined) return <div className="center-screen">Loading…</div>
  if (!session) return <Login />
  if (error) return <div className="center-screen"><div className="card narrow"><h3>Something went wrong</h3><p className="muted">{error}</p><button className="btn" onClick={signOut}>Sign out</button></div></div>
  if (profile && (profile.role === 'pending' || profile.role === 'disabled'))
    return <div className="center-screen"><div className="card narrow"><Logo /><h3>Waiting for approval</h3><p className="muted">Your account ({profile.email}) has been created. An administrator at {BRAND.name} needs to approve it before you can use it.</p><button className="btn" onClick={signOut}>Sign out</button></div></div>
  if (!data || !profile) return <div className="center-screen">Loading…</div>

  const staff = !!data.staff
  const nav = desk ? [['/clients', 'Students', '◉'], ['/attendance', 'Attendance', '◷']] : staff ? NAV.filter((n) => n[0] === '/attendance') : [...NAV, ...(isAdmin ? [['/users', 'Users', '☺'], ['/settings', 'Settings', '⚙']] : [])]
  return (
    <div className="app">
      <aside className={'sidebar' + (open ? ' open' : '')}>
        <div className="brand"><Logo /><div><strong>{BRAND.short}</strong><span>{desk ? 'Students & Attendance' : staff ? 'Attendance' : BRAND.tagline}</span></div></div>
        <nav>{nav.map(([to, label, ic]) => <NavLink key={to} to={to} end={to === '/'} onClick={() => setOpen(false)}><i>{ic}</i>{label}</NavLink>)}</nav>
        <div className="me">
          <div className="avatar">{(profile?.full_name || profile?.email || '?')[0].toUpperCase()}</div>
          <div className="me-info"><strong>{profile?.full_name || profile?.email}</strong><span>{desk ? 'Student team' : staff ? 'Team member' : profile?.role}</span></div>
          <div className="me-links"><button className="link" onClick={signOut}>Sign out</button><button className="link" onClick={() => setPw(true)}>Password</button></div>
        </div>
      </aside>
      <main>
        <div className="topbar"><button className="icon-btn menu" onClick={() => setOpen(!open)} aria-label="Menu">☰</button><span className="company">{data.settings?.company_name || BRAND.name}</span>{DEMO && <span className="pill warn">Demo mode · data stays in this browser</span>}</div>
        <CheckInReminder />
        <div className="content">
          {desk ? <Routes>
            <Route path="/clients" element={<Clients />} />
            <Route path="/clients/:id" element={<Clients />} />
            <Route path="/print/student/:id" element={<StudentSheet />} />
            <Route path="/attendance" element={<Attendance />} />
            <Route path="*" element={<Navigate to="/clients" replace />} />
          </Routes> : staff ? <Routes><Route path="/attendance" element={<Attendance />} /><Route path="*" element={<Navigate to="/attendance" replace />} /></Routes> : <Routes>
            <Route path="/attendance" element={<Attendance />} />
            <Route path="/" element={<Dashboard />} />
            <Route path="/transactions" element={<Transactions />} />
            <Route path="/bank-cash" element={<BankCash />} />
            <Route path="/clients" element={<Clients />} />
            <Route path="/clients/:id" element={<Clients />} />
            <Route path="/print/slip/:id" element={<Slip />} />
            <Route path="/print/student/:id" element={<StudentSheet />} />
            <Route path="/reports" element={<Reports />} />
            <Route path="/accounts" element={<Accounts />} />
            <Route path="/journals" element={<Journals />} />
            {isAdmin && <Route path="/users" element={<Users />} />}
            {isAdmin && <Route path="/settings" element={<Settings />} />}
            <Route path="*" element={<Navigate to="/" />} />
          </Routes>}
        </div>
      </main>
      {pw && <PasswordForm onClose={() => setPw(false)} />}
    </div>
  )
}

export default function App() { return <StoreProvider><Shell /></StoreProvider> }
