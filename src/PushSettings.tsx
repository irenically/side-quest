import { BellRing, EllipsisVertical, PlusSquare, Share, Smartphone } from 'lucide-react'
import { GuideSteps } from './GuideSteps'
import { useEffect, useState, type FormEvent } from 'react'
import { useLocale } from './locale'
import {
  defaultPushPreferences,
  disablePush,
  enablePush,
  loadPushDevice,
  savePushPreferences,
  type PushPreferences,
} from './push'

export function InstallGuide() {
  const { t } = useLocale()
  return (
    <details className="install-guide device-guide">
      <summary>
        <Smartphone size={17} aria-hidden="true" /> {t('Add Side Quest to your home screen')}
      </summary>
      <h3>iPhone / iPad</h3>
      <GuideSteps
        steps={[
          { icon: Share, color: 'pink', text: t('Open Side Quest in Safari and tap Share.') },
          {
            icon: PlusSquare,
            color: 'peach',
            text: t('Tap Add to Home Screen. If Open as Web App appears, leave it enabled, then tap Add.'),
          },
          {
            icon: BellRing,
            color: 'violet',
            text: t(
              'Open Side Quest using the new icon. On iOS or iPadOS 16.4 or newer, enable push notifications in Settings.',
            ),
          },
        ]}
      />
      <h3>Android</h3>
      <GuideSteps
        steps={[
          {
            icon: EllipsisVertical,
            color: 'cyan',
            text: t('Open Side Quest in Chrome and tap the three-dot menu.'),
          },
          {
            icon: PlusSquare,
            color: 'peach',
            text: t('Tap Add to Home screen, then Install if shown. Confirm and open the new icon.'),
          },
        ]}
      />
    </details>
  )
}

export function PushSettings() {
  const { locale, t } = useLocale()
  const [state, setState] = useState<Awaited<ReturnType<typeof loadPushDevice>>>()
  const [preferences, setPreferences] = useState<PushPreferences>(defaultPushPreferences)
  const [loadError, setLoadError] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    let active = true
    loadPushDevice()
      .then((next) => {
        if (!active) return
        setState(next)
        if (next?.device) {
          const { requests, scheduled, birthdays, occasions, quiet_from, quiet_to } = next.device
          setPreferences({
            requests,
            scheduled,
            birthdays,
            occasions,
            quiet_from: quiet_from.slice(0, 5),
            quiet_to: quiet_to.slice(0, 5),
          })
        }
      })
      .catch(() => {
        if (active) {
          setLoadError(true)
          setState(null)
        }
      })
    return () => {
      active = false
    }
  }, [attempt])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!state?.publicKey || busy) return
    setBusy(true)
    setMessage('')
    try {
      if (state.device) {
        await savePushPreferences({ ...preferences, endpoint: state.device.endpoint }, locale)
        setMessage('Push preferences saved.')
      } else if (await enablePush(state.registration, state.publicKey, locale, preferences)) {
        setState(await loadPushDevice())
        setMessage('Push notifications enabled on this device.')
      } else setMessage('Allow notifications in your browser or device settings.')
    } catch {
      setMessage('Could not update push notifications.')
    } finally {
      setBusy(false)
    }
  }

  async function turnOff() {
    if (busy) return
    setBusy(true)
    setMessage('')
    try {
      await disablePush()
      setState(await loadPushDevice())
      setMessage('Push notifications disabled on this device.')
    } catch {
      setMessage('Could not update push notifications.')
    } finally {
      setBusy(false)
    }
  }

  const ios =
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  const standalone =
    matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone
  const permission = typeof Notification === 'undefined' ? undefined : Notification.permission
  return (
    <section className="push-settings">
      {ios && !standalone ? (
        <p>{t('Add Side Quest to your home screen and open it there to enable push notifications.')}</p>
      ) : state === undefined ? (
        <p role="status">{t('Checking notification support…')}</p>
      ) : loadError ? (
        <div>
          <p role="status">{t('Could not load notification settings.')}</p>
          <button
            type="button"
            className="button"
            onClick={() => {
              setLoadError(false)
              setState(undefined)
              setAttempt((value) => value + 1)
            }}
          >
            {t('Try again')}
          </button>
        </div>
      ) : permission === 'denied' ? (
        <p role="status">{t('Allow notifications in your browser or device settings.')}</p>
      ) : !state?.publicKey || !permission ? (
        <p>{t('Push notifications are unavailable in this browser.')}</p>
      ) : (
        <form className="mission-form" onSubmit={submit}>
          <div className="push-device-status" data-enabled={!!state.device && permission === 'granted'}>
            <strong>
              {t(
                state.device && permission === 'granted'
                  ? 'Pushes enabled on this device'
                  : 'Pushes off on this device',
              )}
            </strong>
            <div className="dialog-actions">
              <button className="button primary" disabled={busy}>
                {t(state.device ? 'Save push preferences' : 'Enable push on this device')}
              </button>
              {state.device && (
                <button type="button" className="button" disabled={busy} onClick={turnOff}>
                  {t('Disable push on this device')}
                </button>
              )}
            </div>
            {message && <p role="status">{t(message)}</p>}
          </div>
          <div className="push-preferences">
            <label className="objective">
              <input
                type="checkbox"
                checked={preferences.requests}
                disabled={busy}
                onChange={(e) => setPreferences({ ...preferences, requests: e.target.checked })}
              />
              {t('Incoming side quests')}
            </label>
            <label className="objective">
              <input
                type="checkbox"
                checked={preferences.scheduled}
                disabled={busy}
                onChange={(e) => setPreferences({ ...preferences, scheduled: e.target.checked })}
              />
              {t('Scheduled missions with announcements')}
            </label>
            <label className="objective">
              <input
                type="checkbox"
                checked={preferences.birthdays}
                disabled={busy}
                onChange={(e) => setPreferences({ ...preferences, birthdays: e.target.checked })}
              />
              {t('Birthday reminders')}
            </label>
            <label className="objective">
              <input
                type="checkbox"
                checked={preferences.occasions}
                disabled={busy}
                onChange={(e) => setPreferences({ ...preferences, occasions: e.target.checked })}
              />
              {t('Anniversary and holiday reminders')}
            </label>

            <div className="form-row">
              <label>
                {t('Quiet hours start')}
                <input
                  required
                  type="time"
                  value={preferences.quiet_from}
                  disabled={busy}
                  onChange={(e) => setPreferences({ ...preferences, quiet_from: e.target.value })}
                />
              </label>
              <label>
                {t('Quiet hours end')}
                <input
                  required
                  type="time"
                  value={preferences.quiet_to}
                  disabled={busy}
                  onChange={(e) => setPreferences({ ...preferences, quiet_to: e.target.value })}
                />
              </label>
            </div>
            <small>{t('Set both times equal to turn off quiet hours on this device.')}</small>
          </div>
        </form>
      )}
    </section>
  )
}
