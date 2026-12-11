import { useState, type FormEvent } from 'react'
import { useLocale } from './locale'
import type { NewPet } from './liveWorld'

export function CatEditor({ save, onSaved }: { save: (pet: NewPet) => Promise<void>; onSaved: () => void }) {
  const { t } = useLocale()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const fields = new FormData(event.currentTarget)
    const name = String(fields.get('name')).trim()
    if (!name) {
      event.currentTarget.querySelector('input')?.focus()
      return
    }
    setBusy(true)
    setError(false)
    try {
      await save({
        name,
        nickname: String(fields.get('nickname')).trim() || null,
        description: String(fields.get('description')).trim() || null,
      })
    } catch {
      setBusy(false)
      setError(true)
      return
    }
    onSaved()
  }

  return (
    <form className="mission-form" onSubmit={submit}>
      <label>
        {t('Cat name')}
        <input name="name" required maxLength={60} disabled={busy} />
      </label>
      <label>
        {t('Cat nickname (optional)')}
        <input name="nickname" maxLength={48} placeholder={t('The Boss')} disabled={busy} />
      </label>
      <label>
        {t('Description')}
        <textarea name="description" rows={3} maxLength={300} disabled={busy} />
      </label>
      {error && <p role="alert">{t('Could not add the cat.')}</p>}
      <button className="button primary" disabled={busy}>
        {t(busy ? 'Please wait…' : 'Add cat')}
      </button>
    </form>
  )
}
