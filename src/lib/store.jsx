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
      if (!DEMO) {
        const { data: p, error } = await supabase.from('profiles').select('*').eq('id', session.user.id).maybeSingle()
        if (error) throw error
        setProfile(p)
        if (!p || p.role === 'pending' || p.role === 'disabled') { setData(null); return }
      } else setProfile({ id: 'demo', full_name: 'Demo Admin', email: 'demo@inroute', role: 'admin' })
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
  const enterDemo = () => { sessionStorage.setItem('demo-in', '1'); setSession({ demo: true }) }
  const role = profile?.role
  const canEdit = role === 'admin' || role === 'accountant'
  const isAdmin = role === 'admin'

  return <Ctx.Provider value={{ session, profile, data, reload, error, signOut, enterDemo, canEdit, isAdmin }}>{children}</Ctx.Provider>
}
