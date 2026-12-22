import React, { createContext, useContext, useEffect, useState, useCallback } from 'react'
import { DEMO, supabase, loadAll } from './db.js'
import { setCurrency } from './format.js'

const Ctx = createContext(null)
export const useStore = () => useContext(Ctx)

export function StoreProvider({ children }) {
  const [session, setSession] = useState(DEMO ? (sessionStorage.getItem('demo-in') ? { demo: true } : null) : undefined)
  const [profile, setProfile] = useState(null)
  const [data, setData] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (DEMO) return
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => sub.subscription.unsubscribe()
  }, [])

  const reload = useCallback(async () => {
    try {
      setError('')
      let staffOnly = false
      if (!DEMO) {
        const { data: p, error } = await supabase.from('profiles').select('*').eq('id', session.user.id).maybeSingle()
        if (error) throw error
        setProfile(p); staffOnly = p?.role === 'staff'
        if (!p || p.role === 'pending' || p.role === 'disabled') { setData(null); return }
      } else setProfile({ id: 'demo', full_name: 'Demo Admin', email: 'demo@inroute', role: sessionStorage.getItem('demo-in') === 'staff' ? 'staff' : 'admin' })
      // team members only get attendance; the database would not give them the books anyway
      if (DEMO ? sessionStorage.getItem('demo-in') === 'staff' : staffOnly) { setData({ staff: true }); return }
      const d = await loadAll()
      setCurrency(d.settings?.currency)
      setData(d)
    } catch (e) { setError(e.message) }
  }, [session])

  useEffect(() => { if (session) reload(); else { setData(null); setProfile(null) } }, [session, reload])

  const signOut = async () => {
    if (DEMO) { sessionStorage.removeItem('demo-in'); setSession(null) }
    else await supabase.auth.signOut()
  }
  const enterDemo = (as) => { sessionStorage.setItem('demo-in', as); setSession({ demo: true }) }
  const role = profile?.role
  const canEdit = role === 'admin' || role === 'accountant'
  const isAdmin = role === 'admin'

  return <Ctx.Provider value={{ session, profile, data, reload, error, signOut, enterDemo, canEdit, isAdmin }}>{children}</Ctx.Provider>
}
