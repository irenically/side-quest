import '@fontsource/barlow/latin-400.css'
import '@fontsource/barlow/latin-600.css'
import '@fontsource/barlow-condensed/latin-700.css'
import '@fontsource/barlow-condensed/latin-800-italic.css'
import '@fontsource/chakra-petch/latin-600.css'
import '@fontsource/chakra-petch/latin-700.css'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, HashRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { LocalizationProvider, useLocale } from './locale'
import { DemoApp } from './App'
import { LiveApp } from './LiveApp'
import { liveClient } from './liveClient'
import './style.css'

const base = import.meta.env.BASE_URL
const Router = base === '/' ? BrowserRouter : HashRouter

const explicitDemo = new URLSearchParams(window.location.search).get('demo') === '1'
const demo =
  explicitDemo ||
  (!liveClient &&
    (import.meta.env.VITE_GAME_MODE === 'demo' || (import.meta.env.DEV && !import.meta.env.VITE_GAME_MODE)))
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
  <LocalizationProvider>
    {demo || liveClient ? (
      <QueryClientProvider client={cache}>
        <Router>{demo ? <DemoApp /> : <LiveApp demoLink={base + '?demo=1'} />}</Router>
      </QueryClientProvider>
    ) : (
      <Setup />
    )}
  </LocalizationProvider>,
)
if (import.meta.env.PROD && (demo || liveClient) && 'serviceWorker' in navigator)
  void navigator.serviceWorker.register(base + 'sw.js', { updateViaCache: 'none' })
