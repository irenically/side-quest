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
