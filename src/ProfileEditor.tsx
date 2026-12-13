import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react'
import { Camera } from 'lucide-react'
import { Avatar } from './Avatar'
import { useLocale } from './locale'
import type { Player, ProfileEdit } from './liveWorld'

const fileTypes = ['image/jpeg', 'image/png', 'image/webp']
const fileLimit = 10 * 1024 * 1024

export function ProfileEditor({
  player,
  save,
  onSaved,
}: {
  player: Player
  save: (edit: ProfileEdit) => Promise<void>
  onSaved: () => void
}) {
  const { t } = useLocale()
  const [name, setName] = useState(player.displayName ?? '')
  const [avatar, setAvatar] = useState<File | null>()
  const [preview, setPreview] = useState<string>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!avatar) {
      setPreview(undefined)
      return
    }
    const url = URL.createObjectURL(avatar)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [avatar])

  function chooseAvatar(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    if (!fileTypes.includes(file.type) || file.size > fileLimit) {
      setError('Choose a JPG, PNG, or WebP image up to 10 MB.')
      return
    }
    setError('')
    setAvatar(file)
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await save({ displayName: name.trim() || null, avatar })
      onSaved()
    } catch {
      setError('Could not save your profile.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="mission-form profile-editor" onSubmit={submit}>
      <div className="profile-portrait">
        <Avatar
          id={player.id}
          name={name.trim() || player.login}
          url={avatar === null ? undefined : preview || player.avatarUrl}
        />
        <div>
          <label className="button avatar-upload">
            <Camera size={17} aria-hidden="true" /> {t('Upload avatar')}
            <input
              className="sr-only"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={chooseAvatar}
              disabled={busy}
            />
          </label>
          {(avatar || (avatar === undefined && player.avatarUrl)) && (
            <button
              className="profile-remove"
              type="button"
              onClick={() => {
                setAvatar(null)
                setError('')
              }}
              disabled={busy}
            >
              {t('Remove avatar')}
            </button>
          )}
        </div>
      </div>
      <label>
        {t('Display nickname')}
        <input
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={32}
          placeholder={player.login}
          autoComplete="nickname"
          disabled={busy}
        />
      </label>
      <p>{t('Your crew sees this name. Your sign-in nickname stays the same.')}</p>
      {error && <p role="alert">{t(error)}</p>}
      <button
        className="button primary"
        type="submit"
        disabled={busy || (name.trim() === (player.displayName ?? '') && avatar === undefined)}
      >
        {t(busy ? 'Please wait…' : 'Save profile')}
      </button>
    </form>
  )
}
