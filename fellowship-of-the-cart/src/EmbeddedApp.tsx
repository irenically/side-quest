import { createClient } from '@supabase/supabase-js'
import { SideQuestHousehold } from './features/households/SideQuestHousehold'
import { HouseholdApp } from './features/households/HouseholdApp'
import { sharedConfiguration } from './lib/household'
import { AppTheme } from './styles/theme'

const config = sharedConfiguration()
const client = config && createClient(config.url, config.key, {
  auth: { storageKey: 'side-quest-auth-v1', detectSessionInUrl: false },
})

export function EmbeddedCartApp({ portalContainer, sideQuestUrl, onBack }: { portalContainer: HTMLElement; sideQuestUrl: string; onBack: () => void }) {
  return <AppTheme portalContainer={portalContainer}>
    {client ? <SideQuestHousehold client={client} sideQuestUrl={sideQuestUrl} onBack={onBack} /> : <HouseholdApp />}
  </AppTheme>
}
