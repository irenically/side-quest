import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
export const liveClient =
  url && key
    ? createClient(url, key, { auth: { storageKey: 'side-quest-auth-v1', detectSessionInUrl: false } })
    : undefined

export type AuthCode = 'invalid' | 'credentials' | 'unavailable_nickname' | 'rate_limited' | 'unavailable'

export async function authenticate(
  mode: 'login' | 'signup',
  nick: string,
  password: string,
): Promise<AuthCode | undefined> {
  if (!liveClient) return 'unavailable'
  try {
    const response = await fetch(url + '/functions/v1/side-quest-auth', {
      method: 'POST',
      headers: { apikey: key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode, nick, password }),
    })
    const body = await response.json()
    if (!response.ok) {
      const known = ['invalid', 'credentials', 'unavailable_nickname', 'rate_limited']
      return known.includes(body.code) ? (body.code as AuthCode) : 'unavailable'
    }
    const { error } = await liveClient.auth.setSession({
      access_token: body.access_token,
      refresh_token: body.refresh_token,
    })
    return error ? 'unavailable' : undefined
  } catch {
    return 'unavailable'
  }
}

export async function manageLiveAccount(
  mode: 'recover' | 'recovery-code' | 'change' | 'delete',
  fields: { nick?: string; code?: string; password?: string; newPassword?: string },
): Promise<{ code?: string; error?: AuthCode }> {
  if (!liveClient) return { error: 'unavailable' }
  try {
    const session = mode === 'recover' ? null : (await liveClient.auth.getSession()).data.session
    const headers: Record<string, string> = { apikey: key, 'Content-Type': 'application/json' }
    if (session) headers.Authorization = 'Bearer ' + session.access_token
    const response = await fetch(url + '/functions/v1/side-quest-auth', {
      method: 'POST',
      headers,
      body: JSON.stringify({ mode, ...fields }),
    })
    const body = await response.json()
    if (response.ok) return { code: body.code }
    const errors = ['invalid', 'credentials', 'rate_limited']
    return { error: errors.includes(body.code) ? body.code : 'unavailable' }
  } catch {
    return { error: 'unavailable' }
  }
}
