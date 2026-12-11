import { useState } from 'react'
import { players } from './game'

export function Avatar({ id, name, url }: { id: string; name?: string; url?: string }) {
  const [failedUrl, setFailedUrl] = useState<string>()
  return (
    <span className={'avatar avatar-' + id} aria-hidden="true">
      {url && failedUrl !== url ? (
        <img src={url} alt="" decoding="async" onError={() => setFailedUrl(url)} />
      ) : id === 'boss' ? (
        '🐈‍⬛'
      ) : (
        (players.find((p) => p.id === id)?.initial ?? Array.from(name ?? '')[0]?.toLocaleUpperCase())
      )}
    </span>
  )
}
