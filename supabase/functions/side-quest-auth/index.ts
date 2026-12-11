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

const passwordValid = (value: unknown): value is string =>
  typeof value === 'string' && value.length >= 8 && new TextEncoder().encode(value).length <= 72
const normalizeNick = (value: unknown) =>
  typeof value === 'string' ? value.trim().normalize('NFKC').toLowerCase() : ''
const digest = async (value: string) =>
  Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('')

async function manageAccount(request: Request, body: Record<string, unknown>, ip: string) {
  const client = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, options)
  const mode = body.mode
  const allowed = await admin.rpc('sq_allow_auth', { actor: ip, signup: false })
  if (allowed.error || !allowed.data)
    return json({ code: allowed.error ? 'unavailable' : 'rate_limited' }, allowed.error ? 503 : 429)

  if (mode === 'recover') {
    const nick = normalizeNick(body.nick)
    const code = typeof body.code === 'string' ? body.code.trim() : ''
    if (
      !passwordValid(body.newPassword) ||
      !/^[a-z0-9_а-яё]{3,24}$/u.test(nick) ||
      !/^[0-9a-f]{64}$/.test(code)
    )
      return json({ code: 'invalid' }, 400)
    const used = await admin.rpc('sq_use_recovery', { login_nick: nick, code_digest: await digest(code) })
    if (used.error) return json({ code: 'unavailable' }, 503)
    if (!used.data) return json({ code: 'credentials' }, 401)
    const updated = await admin.auth.admin.updateUserById(used.data, { password: body.newPassword })
    if (updated.error) {
      return json({ code: 'unavailable' }, 503)
    }
    if (updated.data.user?.email) {
      const login = await client.auth.signInWithPassword({
        email: updated.data.user.email,
        password: body.newPassword,
      })
      if (login.data.session) await admin.auth.admin.signOut(login.data.session.access_token, 'global')
    }
    return json({ ok: true })
  }

  if (!passwordValid(body.password) || (mode === 'change' && !passwordValid(body.newPassword)))
    return json({ code: 'invalid' }, 400)
  const jwt = request.headers.get('authorization')?.match(/^Bearer (.+)$/i)?.[1]
  if (!jwt) return json({ code: 'credentials' }, 401)
  const session = await admin.auth.getUser(jwt)
  const actor = session.data.user
  if (!actor?.email?.endsWith('@sidequest.example') || !actor.app_metadata.side_quest_nickname)
    return json({ code: 'credentials' }, 401)
  const verified = await client.auth.signInWithPassword({ email: actor.email, password: body.password })
  if (verified.data.user?.id !== actor.id || !verified.data.session)
    return json(
      { code: verified.error?.status === 429 ? 'rate_limited' : 'credentials' },
      verified.error?.status === 429 ? 429 : 401,
    )

  // Reauthentication creates a temporary session. Revoke it when the operation keeps the existing sessions.
  const revokeVerification = () => admin.auth.admin.signOut(verified.data.session!.access_token, 'local')
  if (mode === 'recovery-code') {
    const code = Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) =>
      byte.toString(16).padStart(2, '0'),
    ).join('')
    const stored = await admin.rpc('sq_store_recovery', { player: actor.id, code_digest: await digest(code) })
    await revokeVerification()
    return stored.error ? json({ code: 'unavailable' }, 503) : json({ ok: true, code })
  }
  if (mode === 'change') {
    const updated = await admin.auth.admin.updateUserById(actor.id, { password: body.newPassword as string })
    if (updated.error) {
      await revokeVerification()
      return json({ code: 'unavailable' }, 503)
    }
    await admin.auth.admin.signOut(verified.data.session.access_token, 'global')
    return json({ ok: true })
  }

  const bucket = admin.storage.from('side-quest-avatars')
  const photos = await bucket.list(actor.id, { limit: 100 })
  if (photos.error) return json({ code: 'unavailable' }, 503)
  if (photos.data.length) {
    const removed = await bucket.remove(photos.data.map((entry) => actor.id + '/' + entry.name))
    if (removed.error) return json({ code: 'unavailable' }, 503)
  }
  const prepared = await admin.rpc('sq_prepare_account_deletion', { player: actor.id })
  if (prepared.error) return json({ code: 'unavailable' }, 503)
  const deleted = await admin.auth.admin.deleteUser(actor.id)
  return deleted.error ? json({ code: 'unavailable' }, 503) : json({ ok: true })
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })
  if (request.method !== 'POST') return json({ code: 'method' }, 405)
  try {
    const raw = await request.text()
    if (raw.length > 1500) return json({ code: 'invalid' }, 400)
    const body = JSON.parse(raw)
    const ip = (request.headers.get('x-forwarded-for')?.split(',').at(-1)?.trim() || 'unknown').slice(0, 128)
    if (['recover', 'recovery-code', 'change', 'delete'].includes(body.mode))
      return await manageAccount(request, body, ip)
    const nick = normalizeNick(body.nick)
    const password = typeof body.password === 'string' ? body.password : ''
    const signup = body.mode === 'signup'
    if (
      (!signup && body.mode !== 'login') ||
      !/^[a-z0-9_а-яё]{3,24}$/u.test(nick) ||
      password.length < 8 ||
      new TextEncoder().encode(password).length > 72
    ) {
      return json({ code: 'invalid' }, 400)
    }

    const client = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, options)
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
        email,
        password,
        email_confirm: true,
        app_metadata: { side_quest_nickname: nick },
      })
      if (created.error) {
        const existing = await admin.rpc('sq_lookup_login', { nick })
        return existing.data
          ? json({ code: 'unavailable_nickname' }, 409)
          : json({ code: 'unavailable' }, 503)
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
