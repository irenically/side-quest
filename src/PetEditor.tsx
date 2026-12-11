import { useState, useEffect, type FormEvent } from 'react'
import { PawPrint } from 'lucide-react'
import { useLocale } from './locale'
import type { Pet, PetEdit } from './liveWorld'

const speciesLabels: Record<string, string> = {
  cat: 'Cat',
  dog: 'Dog',
  bird: 'Bird',
  rabbit: 'Rabbit',
  reptile: 'Reptile',
  other: 'Other',
}

export function petSpeciesLabel(species: string, t: (value: string) => string) {
  return Object.hasOwn(speciesLabels, species) ? t(speciesLabels[species]) : species
}

export function PetPortrait({ url }: { url?: string }) {
  const [failedUrl, setFailedUrl] = useState<string>()
  return (
    <span className="avatar pet-avatar" aria-hidden="true">
      {url && url !== failedUrl ? (
        <img src={url} alt="" decoding="async" onError={() => setFailedUrl(url)} />
      ) : (
        <PawPrint size={22} />
      )}
    </span>
  )
}

export function PetEditor({
  pet,
  save,
  remove,
  onSaved,
  onRemoved,
}: {
  pet?: Pet
  save: (edit: PetEdit, current?: Pet) => Promise<void>
  remove: (id: string) => Promise<void>
  onSaved: () => void
  onRemoved: () => void
}) {
  const { t } = useLocale()
  const [species, setSpecies] = useState(
    pet ? (Object.hasOwn(speciesLabels, pet.species) ? pet.species : 'other') : 'cat',
  )
  const [avatar, setAvatar] = useState<File | null>()
  const [preview, setPreview] = useState<string>()
  const [busy, setBusy] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [error, setError] = useState('')
  const hasAvatar = avatar === undefined ? !!pet?.avatarPath : !!avatar

  useEffect(() => {
    if (!avatar) {
      setPreview(undefined)
      return
    }
    const url = URL.createObjectURL(avatar)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [avatar])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || confirm) return
    const fields = new FormData(event.currentTarget)
    const value = (name: string) => String(fields.get(name) ?? '').trim()
    const name = value('name')
    const type = species === 'other' ? value('species') : species
    if (!name || !type) {
      setError('Enter a name and species.')
      return
    }
    setBusy(true)
    setError('')
    try {
      await save(
        {
          name,
          species: type,
          nickname: value('nickname') || null,
          npcRole: value('role') || null,
          description: value('description') || null,
          avatar,
        },
        pet,
      )
      onSaved()
    } catch {
      setError('Could not save the contact.')
    } finally {
      setBusy(false)
    }
  }

  async function deleteContact() {
    if (!pet || busy) return
    setBusy(true)
    setError('')
    try {
      await remove(pet.id)
      onRemoved()
    } catch {
      setError('Could not delete the contact.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="mission-form profile-editor" onSubmit={submit}>
      <PetPortrait url={avatar === null ? undefined : preview || pet?.avatarUrl} />
      <label>
        {t('Upload portrait')}
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          disabled={busy || confirm}
          onChange={(event) => {
            const file = event.currentTarget.files?.[0]
            event.currentTarget.value = ''
            if (!file) return
            if (
              !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) ||
              file.size > 10 * 1024 * 1024
            ) {
              setError('Choose a JPG, PNG, or WebP image up to 10 MB.')
              return
            }
            setError('')
            setAvatar(file)
          }}
        />
      </label>
      {hasAvatar && (
        <button className="button" type="button" disabled={busy || confirm} onClick={() => setAvatar(null)}>
          {t('Remove portrait')}
        </button>
      )}
      <div className="form-row">
        <label>
          {t('Contact name')}
          <input name="name" defaultValue={pet?.name} required maxLength={60} disabled={busy || confirm} />
        </label>
        <label>
          {t('Species')}
          <select
            value={species}
            onChange={(event) => setSpecies(event.target.value)}
            disabled={busy || confirm}
          >
            {Object.entries(speciesLabels).map(([id, label]) => (
              <option value={id} key={id}>
                {t(label)}
              </option>
            ))}
          </select>
        </label>
      </div>
      {species === 'other' && (
        <label>
          {t('Custom species')}
          <input
            name="species"
            defaultValue={pet?.species && !Object.hasOwn(speciesLabels, pet.species) ? pet.species : ''}
            required
            maxLength={48}
            disabled={busy || confirm}
          />
        </label>
      )}
      <div className="form-row">
        <label>
          {t('Callsign')}
          <input
            name="nickname"
            defaultValue={pet?.nickname ?? ''}
            maxLength={48}
            disabled={busy || confirm}
          />
        </label>
        <label>
          {t('Crew role')}
          <input
            name="role"
            defaultValue={pet?.npcRole ?? ''}
            maxLength={60}
            placeholder={species === 'cat' ? t('The Boss') : undefined}
            disabled={busy || confirm}
          />
        </label>
      </div>
      <label>
        {t('Description')}
        <textarea
          name="description"
          rows={3}
          maxLength={300}
          defaultValue={pet?.description ?? ''}
          disabled={busy || confirm}
        />
      </label>
      {error && <p role="alert">{t(error)}</p>}
      {confirm ? (
        <div className="contact-delete" role="group" aria-label={t('Confirm contact deletion')}>
          <p>{t('Delete this contact? Missions and earned XP will stay in the journal.')}</p>
          <div className="form-row">
            <button type="button" className="button" disabled={busy} onClick={() => setConfirm(false)}>
              {t('Cancel')}
            </button>
            <button type="button" className="button danger" disabled={busy} onClick={deleteContact}>
              {t(busy ? 'Please wait…' : 'Delete contact')}
            </button>
          </div>
        </div>
      ) : (
        <div className="form-row">
          <button className="button primary" disabled={busy}>
            {t(busy ? 'Please wait…' : 'Save contact')}
          </button>
          {pet && (
            <button
              type="button"
              className="button danger"
              disabled={busy}
              onClick={() => {
                setError('')
                setConfirm(true)
              }}
            >
              {t('Delete contact')}
            </button>
          )}
        </div>
      )}
    </form>
  )
}
