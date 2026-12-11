import { liveClient } from './liveClient'

export type PushPreferences = {
  requests: boolean
  scheduled: boolean
  birthdays: boolean
  occasions: boolean
  quiet_from: string
  quiet_to: string
}
export const defaultPushPreferences: PushPreferences = {
  requests: true,
  scheduled: true,
  birthdays: true,
  occasions: false,
  quiet_from: '23:00',
  quiet_to: '07:00',
}
export type PushDevice = PushPreferences & { endpoint: string }

export async function loadPushDevice() {
  const registration = await navigator.serviceWorker?.getRegistration()
  if (!registration?.active || !registration.pushManager || !liveClient) return null
  const subscription = await registration.pushManager.getSubscription()
  const [config, device] = await Promise.all([
    liveClient.rpc('sq_push_public_key'),
    subscription
      ? liveClient
          .from('sq_push_devices')
          .select('endpoint,requests,scheduled,birthdays,occasions,quiet_from,quiet_to')
          .eq('endpoint', subscription.endpoint)
          .maybeSingle<PushDevice>()
      : Promise.resolve({ data: null, error: null }),
  ])
  if (config.error || device.error) throw config.error ?? device.error
  return { registration, publicKey: config.data as string | null, device: device.data }
}

export async function enablePush(
  registration: ServiceWorkerRegistration,
  publicKey: string,
  locale: 'en' | 'ru',
  preferences: PushPreferences,
) {
  const client = liveClient
  if (!client || (await Notification.requestPermission()) !== 'granted') return false
  const existing = await registration.pushManager.getSubscription()
  const subscription =
    existing ??
    (await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: Uint8Array.from(
        atob(publicKey.replace(/-/g, '+').replace(/_/g, '/')),
        (character) => character.charCodeAt(0),
      ),
    }))
  try {
    const keys = subscription.toJSON().keys
    const { error } = await client
      .from('sq_push_devices')
      .upsert(
        {
          ...preferences,
          endpoint: subscription.endpoint,
          p256dh: keys?.p256dh,
          auth: keys?.auth,
          locale,
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        },
        { onConflict: 'endpoint' },
      )
    if (error) throw error
    return true
  } catch (error) {
    if (!existing) await subscription.unsubscribe().catch(() => false)
    throw error
  }
}

export async function savePushPreferences(device: PushDevice, locale: 'en' | 'ru') {
  const { endpoint, ...changes } = device
  const result = await liveClient
    ?.from('sq_push_devices')
    .update({ ...changes, locale, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone })
    .eq('endpoint', endpoint)
  if (result?.error) throw result.error
}

export async function disablePush() {
  const registration = await navigator.serviceWorker?.getRegistration()
  const subscription = await registration?.pushManager?.getSubscription()
  if (!subscription) return
  try {
    const result = await liveClient?.from('sq_push_devices').delete().eq('endpoint', subscription.endpoint)
    if (result?.error) throw result.error
  } finally {
    await subscription.unsubscribe()
  }
}
