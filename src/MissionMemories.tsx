import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Camera } from 'lucide-react'
import { useLocale } from './locale'
import { encodeMemoryPhoto, type Memory, type MemoryAccess, type MemoryDraft } from './memories'

export function MissionMemories({
  access,
  scope,
  actor,
  mission,
  canWrite = false,
  titles,
  names,
}: {
  access: MemoryAccess
  scope: string
  actor: string
  mission?: string
  canWrite?: boolean
  titles: Map<string, string>
  names: Map<string, string>
}) {
  const { t, locale } = useLocale()
  const cache = useQueryClient()
  const key = ['memories', scope, actor]
  const query = useQuery({
    queryKey: [...key, mission ?? 'recent'],
    queryFn: () => access.loadMemories(mission),
    refetchInterval: scope === 'demo' ? false : 20000,
  })
  const [draft, setDraft] = useState<MemoryDraft>()
  const [previewUrl, setPreviewUrl] = useState<string>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const own = query.data?.find((item) => item.author_id === actor)

  function edit(memory?: Memory) {
    setError('')
    setDraft({ note: memory?.note ?? '', photo: memory?.photo ?? null })
  }

  async function choosePhoto(file: File) {
    const preview = URL.createObjectURL(file)
    setPreviewUrl(preview)
    setBusy(true)
    setError('')
    try {
      const photo = await encodeMemoryPhoto(file)
      setDraft((current) => current && { ...current, photo })
    } catch {
      setError('Could not read this photo. Try a smaller JPG or PNG.')
    } finally {
      URL.revokeObjectURL(preview)
      setPreviewUrl(undefined)
      setBusy(false)
    }
  }

  async function save(value: MemoryDraft | null) {
    if (!mission) return
    setBusy(true)
    setError('')
    try {
      await access.saveMemory(mission, value)
      await cache.invalidateQueries({ queryKey: key })
      setDraft(undefined)
    } catch {
      setError('Could not save this memory.')
    } finally {
      setBusy(false)
    }
  }

  const dates = new Intl.DateTimeFormat(locale, { dateStyle: 'medium' })
  return (
    <section
      className="mission-memories"
      aria-label={t(mission ? 'Quest memories' : 'Recent quest memories')}
    >
      <h2>
        <Camera size={19} /> {t(mission ? 'Quest memories' : 'Recent quest memories')}
      </h2>
      {query.isPending && <p role="status">{t('Loading memories…')}</p>}
      {query.isError && (
        <button className="button" type="button" onClick={() => void query.refetch()}>
          {t('Retry loading memories')}
        </button>
      )}
      {query.data?.length === 0 && <p>{t('No memories here yet.')}</p>}
      {query.data?.map((item) => (
        <article className="memory-entry" key={item.mission_id + ':' + item.author_id}>
          {!mission && titles.has(item.mission_id) && <strong>{titles.get(item.mission_id)}</strong>}
          <div className="date">
            {names.get(item.author_id) ?? t('Crew member')} ·{' '}
            <time dateTime={item.updated_at}>{dates.format(new Date(item.updated_at))}</time>
          </div>
          {item.photo && <img src={item.photo} alt={t('Quest memory photo')} loading="lazy" />}
          {item.note && <p>{item.note}</p>}
        </article>
      ))}
      {canWrite && query.isSuccess && !draft && (
        <button className="button" type="button" onClick={() => edit(own)}>
          {t(own ? 'Edit my memory' : 'Add a memory')}
        </button>
      )}
      {draft && (
        <form
          className="mission-form"
          onSubmit={(event) => {
            event.preventDefault()
            void save({ ...draft, note: draft.note.trim() })
          }}
        >
          <label>
            {t('Memory note')}
            <textarea
              maxLength={600}
              value={draft.note}
              onChange={(event) => setDraft({ ...draft, note: event.target.value })}
            />
          </label>
          <label>
            {t('Memory photo')}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/avif,image/heic,image/heif"
              disabled={busy}
              onChange={(event) => {
                const file = event.target.files?.[0]
                if (file) void choosePhoto(file)
              }}
            />
          </label>
          {(previewUrl || draft.photo) && (
            <>
              <img src={previewUrl || draft.photo || ''} alt={t('Quest memory photo')} />
              <button
                className="button"
                type="button"
                disabled={busy}
                onClick={() => setDraft({ ...draft, photo: null })}
              >
                {t('Remove photo')}
              </button>
            </>
          )}
          <div className="dialog-actions">
            <button
              className="button primary"
              type="submit"
              disabled={busy || (!draft.note.trim() && !draft.photo)}
            >
              {t('Save memory')}
            </button>
            <button
              className="button"
              type="button"
              disabled={busy}
              onClick={() => {
                setDraft(undefined)
                setError('')
              }}
            >
              {t('Cancel')}
            </button>
            {own && (
              <button className="button" type="button" disabled={busy} onClick={() => void save(null)}>
                {t('Delete my memory')}
              </button>
            )}
          </div>
        </form>
      )}
      {error && <p role="alert">{t(error)}</p>}
    </section>
  )
}
