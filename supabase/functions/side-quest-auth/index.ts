import { createClient } from 'npm:@supabase/supabase-js@2.120.0'

const options = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } }
const url = Deno.env.get('SUPABASE_URL')!
const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, options)
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'apikey, authorization, x-client-info, content-type',
  'Cache-Control': 'no-store',
}
const json = (body: unknown, status: number = 200) => Response.json(body, { status, headers: cors })

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })
  if (request.method !== 'POST') return json({ code: 'method' }, 405)
  try {
    const raw = await request.text()
    if (raw.length > 1500) return json({ code: 'invalid' }, 400)
    const body = JSON.parse(raw)
    const nick = typeof body.nick === 'string' ? body.nick.trim().normalize('NFKC').toLowerCase() : ''
    const password = typeof body.password === 'string' ? body.password : ''
    const signup = body.mode === 'signup'
    if ((!signup && body.mode !== 'login') || !/^[a-z0-9_а-яё]{3,24}$/u.test(nick)
      || password.length < 8 || new TextEncoder().encode(password).length > 72) {
      return json({ code: 'invalid' }, 400)
    }

    const client = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, options)
    const ip = (request.headers.get('x-forwarded-for')?.split(',').at(-1)?.trim() || 'unknown').slice(0, 128)
    const allowed = await admin.rpc('sq_allow_auth', { actor: ip, signup })
    if (allowed.error) return json({ code: 'unavailable' }, 503)
    if (!allowed.data) return json({ code: 'rate_limited' }, 429)

    const login = await admin.rpc('sq_lookup_login', { nick })
    if (login.error) return json({ code: 'unavailable' }, 503)
    let email = login.data as string | null
    if (signup) {
      if (email) return json({ code: 'unavailable_nickname' }, 409)
      email = crypto.randomUUID() + '@sidequest.example'
      const created = await admin.auth.admin.createUser({
        email, password, email_confirm: true, app_metadata: { side_quest_nickname: nick },
      })
      if (created.error) {
        const existing = await admin.rpc('sq_lookup_login', { nick })
        return existing.data ? json({ code: 'unavailable_nickname' }, 409) : json({ code: 'unavailable' }, 503)
      }
    }
    if (!email) return json({ code: 'credentials' }, 401)
    const { data, error } = await client.auth.signInWithPassword({ email, password })
    if (error?.status === 429) return json({ code: 'rate_limited' }, 429)
    if (error || !data.session) return json({ code: 'credentials' }, 401)
    return json({ access_token: data.session.access_token, refresh_token: data.session.refresh_token })
  } catch {
    return json({ code: 'unavailable' }, 503)
  }
})
