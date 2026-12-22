// Team members sign in with their name ("Arsal Javed"). Supabase needs an email, so the name is
// turned into one behind the scenes. DOMAIN must match supabase/functions/team-accounts.
const DOMAIN = 'team.enrouteconsultants.com'
export const slug = (s) => s.trim().toLowerCase().replace(/[^a-z0-9]+/g, '.').replace(/^\.|\.$/g, '')
export const toEmail = (login) => (login.includes('@') ? login.trim() : `${slug(login)}@${DOMAIN}`)
export const isTeamLogin = (email) => (email || '').endsWith('@' + DOMAIN)
