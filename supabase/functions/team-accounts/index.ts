// Lets an admin create team logins (name + password) and reset their passwords.
// Runs on Supabase, because it needs the secret key that must never be in the website.
import { createClient } from 'npm:@supabase/supabase-js@2'

const DOMAIN = 'team.enrouteconsultants.com' // must match src/lib/username.js
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type' }
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
const slug = (s: string) => s.trim().toLowerCase().replace(/[^a-z0-9]+/g, '.').replace(/^\.|\.$/g, '')

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
    const token = (req.headers.get('Authorization') || '').replace(/^Bearer /, '')
    const { data: caller } = await admin.auth.getUser(token)
    if (!caller?.user) return reply({ error: 'Please sign in again.' }, 401)
    const { data: me } = await admin.from('profiles').select('role').eq('id', caller.user.id).maybeSingle()
    if (me?.role !== 'admin') return reply({ error: 'Only an admin can do this.' }, 403)

    const { action, name, password, id } = await req.json()
    if (typeof password !== 'string' || password.length < 8) return reply({ error: 'The password needs at least 8 characters.' }, 400)

    if (action === 'create') {
      const full_name = String(name || '').trim().replace(/\s+/g, ' ')
      if (!slug(full_name)) return reply({ error: 'Enter a name using English letters.' }, 400)
      const { data: people, error: listError } = await admin.from('profiles').select('full_name')
      if (listError) throw listError
      if (people.some((p) => slug(p.full_name || '') === slug(full_name))) return reply({ error: `“${full_name}” already has an account.` }, 409)
      const { data, error } = await admin.auth.admin.createUser({ email: `${slug(full_name)}@${DOMAIN}`, password, email_confirm: true, user_metadata: { full_name } })
      if (error) return reply({ error: error.message }, 400)
      const { error: roleError } = await admin.from('profiles').update({ role: 'staff', full_name }).eq('id', data.user.id)
      if (roleError) throw roleError
      return reply({ ok: true })
    }
    if (action === 'reset_password') {
      const { data: target } = await admin.auth.admin.getUserById(String(id))
      if (!target?.user?.email?.endsWith('@' + DOMAIN)) return reply({ error: 'This person resets their own password by email.' }, 400)
      const { error } = await admin.auth.admin.updateUserById(target.user.id, { password })
      if (error) return reply({ error: error.message }, 400)
      return reply({ ok: true })
    }
    return reply({ error: 'Unknown action.' }, 400)
  } catch (e) {
    console.error(e)
    return reply({ error: 'Something went wrong. Please try again.' }, 500)
  }
})
