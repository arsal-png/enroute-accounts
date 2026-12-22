import React, { useState } from 'react'
import { DEMO, supabase } from '../lib/db.js'
import { toEmail } from '../lib/username.js'
import { useStore } from '../lib/store.jsx'
import { BRAND } from '../brand.js'
import Logo from '../components/Logo.jsx'

// only on Android phones, and not inside the app itself
const offerApp = /Android/.test(navigator.userAgent) && !matchMedia('(display-mode: standalone)').matches

export default function Login() {
  const { enterDemo } = useStore()
  const [mode, setMode] = useState('in')
  const [f, setF] = useState({ email: '', password: '', name: '' })
  const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })

  async function submit(e) {
    e.preventDefault(); setMsg(''); setBusy(true)
    try {
      if (mode === 'in') {
        const { error } = await supabase.auth.signInWithPassword({ email: toEmail(f.email), password: f.password }); if (error) throw error
      } else if (mode === 'up') {
        const { data, error } = await supabase.auth.signUp({ email: f.email, password: f.password, options: { data: { full_name: f.name } } }); if (error) throw error
        if (!data.session) setMsg('Account created. Check your email to confirm it, then sign in.')
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(f.email, { redirectTo: location.origin + location.pathname }); if (error) throw error
        setMsg('If that email exists, a reset link is on its way.')
      }
    } catch (err) { setMsg(err.message) } finally { setBusy(false) }
  }

  return (
    <div className="login">
      <div className="login-art">
        <div className="logo-box"><Logo full size={64} /></div>
        <h2>Students, attendance and accounts in one place.</h2>
        <ul><li>Student details, documents and follow-ups</li><li>Daily check-in and check-out</li><li>Payments, receipts and slips</li><li>Bank, cash and reports</li></ul>
        <svg className="route" viewBox="0 0 400 120" aria-hidden="true"><path d="M10 100 C120 100 110 30 200 30 S300 90 390 20" fill="none" stroke="#13c4a3" strokeWidth="4" strokeDasharray="8 10" strokeLinecap="round"/><circle cx="10" cy="100" r="8" fill="#fff"/><circle cx="390" cy="20" r="8" fill="#f4b942"/></svg>
      </div>
      <div className="login-form">
        <form className="card" onSubmit={submit}>
          <h3>{mode === 'in' ? 'Sign in' : mode === 'up' ? 'Request access' : 'Reset password'}</h3>
          {DEMO ? (
            <>
              <p className="muted">The online database isn't connected yet, so this is a demo with sample data that lives only in this browser.</p>
              <button type="button" className="btn primary full" onClick={() => enterDemo('admin')}>Enter demo</button>
              <button type="button" className="btn full" onClick={() => enterDemo('counsellor')}>Enter as student team</button>
              <button type="button" className="btn full" onClick={() => enterDemo('staff')}>Enter as attendance only</button>
            </>
          ) : (
            <>
              {mode === 'up' && <label className="field"><span>Full name</span><input value={f.name} onChange={set('name')} required /></label>}
              <label className="field"><span>{mode === 'in' ? 'Email or name' : 'Email'}</span><input type={mode === 'in' ? 'text' : 'email'} value={f.email} onChange={set('email')} required autoComplete={mode === 'in' ? 'username' : 'email'} autoCapitalize={mode === 'in' ? 'words' : 'none'} /></label>
              {mode !== 'reset' && <label className="field"><span>Password</span><input type="password" value={f.password} onChange={set('password')} required minLength={6} autoComplete={mode === 'in' ? 'current-password' : 'new-password'} /></label>}
              {msg && <p className="note">{msg}</p>}
              <button className="btn primary full" disabled={busy}>{busy ? 'Please wait…' : mode === 'in' ? 'Sign in' : mode === 'up' ? 'Create account' : 'Send reset link'}</button>
              <div className="row-links">
                {mode !== 'in' && <button type="button" className="link" onClick={() => setMode('in')}>Back to sign in</button>}
                {mode === 'in' && <button type="button" className="link" onClick={() => setMode('up')}>Request access</button>}
                {mode === 'in' && <button type="button" className="link" onClick={() => setMode('reset')}>Forgot password?</button>}
              </div>
            </>
          )}
        </form>
        {offerApp && <p><a href="./app.html">Get the Android app</a></p>}
        <p className="muted small">© {new Date().getFullYear()} {BRAND.name}</p>
      </div>
    </div>
  )
}
