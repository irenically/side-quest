import { useState, type FormEvent } from 'react'
import { useLocale } from './locale'
import { manageLiveAccount } from './liveClient'

const options = [
  ['change', 'Change password'],
  ['recovery-code', 'Create recovery code'],
  ['delete', 'Delete account'],
] as const

export function AccountSettings({
  onSignOut,
  onLeave,
  inline = false,
}: {
  onSignOut: () => Promise<void>
  onLeave?: () => Promise<void>
  inline?: boolean
}) {
  const { t } = useLocale()
  const [mode, setMode] = useState<(typeof options)[number][0]>()
  const [code, setCode] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!mode || busy) return
    const form = new FormData(event.currentTarget)
    const password = String(form.get('current'))
    const newPassword = String(form.get('next') ?? '')
    if (mode === 'change' && newPassword !== form.get('repeat')) {
      setMessage('The new passwords do not match.')
      return
    }
    setBusy(true)
    setMessage('')
    setCode('')
    try {
      const result = await manageLiveAccount(mode, { password, newPassword })
      if (result.error === 'credentials') setMessage('The current password is incorrect.')
      else if (result.error === 'rate_limited') setMessage('Too many attempts. Try again later.')
      else if (result.error) setMessage('Could not update your account.')
      else if (mode === 'recovery-code') {
        setCode(result.code ?? '')
        setMode(undefined)
      } else await onSignOut()
    } catch {
      setMessage('Could not update your account.')
    } finally {
      setBusy(false)
    }
  }

  async function leave() {
    if (
      !onLeave ||
      busy ||
      !window.confirm(
        t('Leave this crew? If you are its last member, the crew and its world will be deleted.'),
      )
    )
      return
    setBusy(true)
    setMessage('')
    try {
      await onLeave()
    } catch {
      setMessage('Could not leave the crew.')
    } finally {
      setBusy(false)
    }
  }

  const controls = (
    <>
      <div className="dialog-actions">
        {options.map(([value, title]) => (
          <button
            type="button"
            key={value}
            className={'button ' + (value === 'delete' ? 'danger' : '')}
            disabled={busy}
            onClick={() => {
              setMode(value)
              setCode('')
              setMessage('')
            }}
          >
            {t(title)}
          </button>
        ))}
        {onLeave && (
          <button type="button" className="button" disabled={busy} onClick={leave}>
            {t('Leave crew')}
          </button>
        )}
      </div>
      {mode && (
        <form key={mode} className="mission-form" onSubmit={submit}>
          {mode === 'recovery-code' && (
            <p>{t('Save the new code privately. It works once and replaces the previous code.')}</p>
          )}
          {mode === 'delete' && (
            <p>
              {t(
                'Deleting your account is permanent. Your profile and personal progress will be removed. A crew with other members can keep playing.',
              )}
            </p>
          )}
          <label>
            {t('Current password')}
            <input
              name="current"
              type="password"
              autoComplete="current-password"
              required
              minLength={8}
              maxLength={72}
              disabled={busy}
            />
          </label>
          {mode === 'change' && (
            <>
              <label>
                {t('New password')}
                <input
                  name="next"
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={8}
                  maxLength={72}
                  disabled={busy}
                />
              </label>
              <label>
                {t('Confirm new password')}
                <input
                  name="repeat"
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={8}
                  maxLength={72}
                  disabled={busy}
                />
              </label>
            </>
          )}
          <button
            type="submit"
            className={'button ' + (mode === 'delete' ? 'danger' : 'primary')}
            disabled={busy}
          >
            {t(
              mode === 'delete'
                ? 'Permanently delete account'
                : mode === 'change'
                  ? 'Save new password'
                  : 'Generate recovery code',
            )}
          </button>
        </form>
      )}
      {code && (
        <label className="recovery-code">
          {t('Save this one-time recovery code now.')}
          <input readOnly value={code} onFocus={(event) => event.currentTarget.select()} />
        </label>
      )}
      {message && <p role="alert">{t(message)}</p>}
    </>
  )
  if (inline) return <div className="account-management account-management-inline">{controls}</div>
  return (
    <details
      className="account-management"
      onToggle={(event) => {
        if (!event.currentTarget.open) {
          setCode('')
          setMode(undefined)
          setMessage('')
        }
      }}
    >
      <summary>{t('Manage account')}</summary>
      {controls}
    </details>
  )
}
