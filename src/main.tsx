import '@fontsource-variable/inter'
import '@fontsource/ibm-plex-mono/latin-400.css'
import '@fontsource/ibm-plex-mono/cyrillic-400.css'
import '@fontsource/ibm-plex-mono/latin-700.css'
import '@fontsource/ibm-plex-mono/cyrillic-700.css'
import '@fontsource/barlow-condensed/latin-700.css'
import '@fontsource/barlow-condensed/latin-800-italic.css'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, HashRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { LocalizationProvider, useLocale } from './locale'
import { DemoApp } from './App'
import { LiveApp } from './LiveApp'
import { liveClient } from './liveClient'
import { SideQuestAppearance } from './appearance'
import './style.css'

const base = import.meta.env.BASE_URL
const Router = base === '/' ? BrowserRouter : HashRouter

const demo =
  !liveClient &&
  (import.meta.env.VITE_GAME_MODE === 'demo' || (import.meta.env.DEV && !import.meta.env.VITE_GAME_MODE))
const cache = new QueryClient()

function Setup() {
  const { t } = useLocale()
  return (
    <main className="setup">
      <h1>SIDE QUEST</h1>
      <p>{t('Set VITE_GAME_MODE=demo before building to enable the fictional world.')}</p>
    </main>
  )
}
createRoot(document.getElementById('root')!).render(
  <SideQuestAppearance>
    <LocalizationProvider>
      {demo || liveClient ? (
        <QueryClientProvider client={cache}>
          <Router>{demo ? <DemoApp /> : <LiveApp />}</Router>
        </QueryClientProvider>
      ) : (
        <Setup />
      )}
    </LocalizationProvider>
  </SideQuestAppearance>,
)
if (import.meta.env.PROD && (demo || liveClient) && 'serviceWorker' in navigator)
  void navigator.serviceWorker.register(base + 'sw.js', { updateViaCache: 'none' })
