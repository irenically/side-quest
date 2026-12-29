import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { CacheProvider } from '@emotion/react'
import createCache from '@emotion/cache'

type Surface = {
  container: HTMLDivElement
  cache: ReturnType<typeof createCache>
}

export function EmbeddedAppSurface({ name, css, children }: {
  name: string
  css: string
  children: (container: HTMLDivElement) => ReactNode
}) {
  const hostRef = useRef<HTMLDivElement>(null)
  const [surface, setSurface] = useState<Surface | null>(null)

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    const root = host.shadowRoot ?? host.attachShadow({ mode: 'open' })
    const style = document.createElement('style')
    style.textContent = css
    const container = document.createElement('div')
    container.className = 'embedded-root'
    root.replaceChildren(style, container)
    setSurface({ container, cache: createCache({ key: name, container: root }) })
  }, [name, css])

  return <div ref={hostRef} className="embedded-app-shadow">
    {surface && createPortal(
      <CacheProvider value={surface.cache}>{children(surface.container)}</CacheProvider>,
      surface.container,
    )}
  </div>
}
