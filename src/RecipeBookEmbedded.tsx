import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { RecipeBookApp } from '../recipe-book/src/RecipeBookApp'
import recipeCss from '../recipe-book/src/style.css?inline'

const scopedCss = recipeCss
  .replaceAll(":root[data-theme='light']", ":host([data-theme='light'])")
  .replaceAll(":root:not([data-theme='light'])", ":host(:not([data-theme='light']))")
  .replaceAll(':root', ':host')
  .replace(/(^|[},])\s*body(?=\s*\{)/gm, '$1:host')
  + '\n:host .site > header { display: none; }'

export default function RecipeBookEmbedded({ active, access }: { active: boolean; access?: { userId: string; crew: { id: string; name: string } } }) {
  const hostRef = useRef<HTMLDivElement>(null)
  const [shadow, setShadow] = useState<ShadowRoot | null>(null)

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    const root = host.shadowRoot ?? host.attachShadow({ mode: 'open' })
    if (!root.querySelector('style[data-recipe-book]')) {
      const style = document.createElement('style')
      style.dataset.recipeBook = ''
      style.textContent = scopedCss
      root.append(style)
    }
    const syncTheme = () => {
      host.dataset.theme = document.documentElement.getAttribute('data-mui-color-scheme') === 'light' ? 'light' : 'dark'
    }
    syncTheme()
    const observer = new MutationObserver(syncTheme)
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-mui-color-scheme'] })
    setShadow(root)
    return () => observer.disconnect()
  }, [])

  return <div ref={hostRef} className="recipe-book-shadow">
    {shadow && hostRef.current && createPortal(<RecipeBookApp themeElement={hostRef.current} active={active} embeddedAccess={access} />, shadow)}
  </div>
}
