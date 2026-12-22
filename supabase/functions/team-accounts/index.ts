// Lets an admin create team logins (by email, or by name when there is no email), change the email and reset passwords.
// Runs on Supabase, because it needs the secret key that must never be in the website.
import { createClient } from 'npm:@supabase/supabase-js@2'

const DOMAIN = 'team.enrouteconsultants.com' // must match src/lib/username.js
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type' }
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
const slug = (s: string) => s.trim().toLowerCase().replace(/[^a-z0-9]+/g, '.').replace(/^\.|\.$/g, '')

const cleanEmail = (s: unknown) => String(s || '').trim().toLowerCase()
const validEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
    const token = (req.headers.get('Authorization') || '').replace(/^Bearer /, '')
    const { data: caller } = await admin.auth.getUser(token)
    if (!caller?.user) return reply({ error: 'Please sign in again.' }, 401)
    const { data: me } = await admin.from('profiles').select('role').eq('id', caller.user.id).maybeSingle()
    if (me?.role !== 'admin') return reply({ error: 'Only an admin can do this.' }, 403)

    const { action, name, password, id, email } = await req.json()

    // Admins manage team logins only. Another admin's login is never changed from here.
    if (action === 'set_email' || action === 'reset_password') {
      const { data: target } = await admin.from('profiles').select('id, role').eq('id', String(id)).maybeSingle()
      if (!target) return reply({ error: 'This person was not found.' }, 404)
      if (target.role === 'admin') return reply({ error: 'Admins manage their own login.' }, 400)
    }
    if (action === 'set_email') {
      const address = cleanEmail(email)
      if (!validEmail(address)) return reply({ error: 'Enter a valid email address.' }, 400)
      const { error } = await admin.auth.admin.updateUserById(String(id), { email: address, email_confirm: true })
      if (error) return reply({ error: error.message }, 400)
      const { error: profileError } = await admin.from('profiles').update({ email: address }).eq('id', String(id))
      if (profileError) throw profileError
      return reply({ ok: true })
    }
    if (typeof password !== 'string' || password.length < 8) return reply({ error: 'The password needs at least 8 characters.' }, 400)

    if (action === 'create') {
      const full_name = String(name || '').trim().replace(/\s+/g, ' ')
      if (!slug(full_name)) return reply({ error: 'Enter a name using English letters.' }, 400)
      const address = cleanEmail(email) || `${slug(full_name)}@${DOMAIN}`
      if (!validEmail(address)) return reply({ error: 'Enter a valid email address.' }, 400)
      const { data: people, error: listError } = await admin.from('profiles').select('full_name')
      if (listError) throw listError
      if (people.some((p) => slug(p.full_name || '') === slug(full_name))) return reply({ error: `“${full_name}” already has an account.` }, 409)
      const { data, error } = await admin.auth.admin.createUser({ email: address, password, email_confirm: true, user_metadata: { full_name } })
      if (error) return reply({ error: error.message }, 400)
      const { error: roleError } = await admin.from('profiles').update({ role: 'staff', full_name }).eq('id', data.user.id)
      if (roleError) throw roleError
      return reply({ ok: true })
    }
    if (action === 'reset_password') {
      const { error } = await admin.auth.admin.updateUserById(String(id), { password })
      if (error) return reply({ error: error.message }, 400)
      return reply({ ok: true })
    }
    return reply({ error: 'Unknown action.' }, 400)
  } catch (e) {
    console.error(e)
    return reply({ error: 'Something went wrong. Please try again.' }, 500)
  }
})
