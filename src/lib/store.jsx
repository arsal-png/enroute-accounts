import React, { createContext, useContext, useEffect, useState, useCallback } from 'react'
import { DEMO, supabase, loadAll } from './db.js'
import { loadTeam } from './team.js'
import { att } from './attendance.js'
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
      let role = sessionStorage.getItem('demo-in')
      if (!DEMO) {
        const { data: p, error } = await supabase.from('profiles').select('*').eq('id', session.user.id).maybeSingle()
        if (error) throw error
        setProfile(p); role = p?.role
        if (!p || p.role === 'pending' || p.role === 'disabled') { setData(null); return }
      } else setProfile({ id: 'demo', full_name: role === 'counsellor' ? 'Sana (demo)' : 'Demo Admin', email: 'demo@inroute', role })
      // team members only get attendance; the database would not give them the books anyway
      if (role === 'staff') { setData({ staff: true }); return }
      // names for the counsellor list; the app still opens if this one request fails
      const [d, members] = await Promise.all([role === 'counsellor' ? loadTeam() : loadAll(), att.members().catch(() => [])])
      setCurrency(d.settings?.currency)
      setData({ ...d, team: members.map((m) => m.name) })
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
  const desk = role === 'counsellor' // the student team: students and attendance, no money

  return <Ctx.Provider value={{ session, profile, data, reload, error, signOut, enterDemo, canEdit, isAdmin, desk }}>{children}</Ctx.Provider>
}
