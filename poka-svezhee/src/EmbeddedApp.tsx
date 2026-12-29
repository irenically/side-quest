import { useMemo } from 'react'
import { ThemeProvider, createTheme } from '@mui/material/styles'
import { App } from './App'
import { theme } from './theme'

export function EmbeddedSuppliesApp({ portalContainer, onBack, access }: { portalContainer: HTMLElement; onBack: () => void; access?: { userId: string; crew: { id: string; name: string } } }) {
  const activeTheme = useMemo(() => createTheme(theme, {
    components: {
      MuiDialog: { defaultProps: { container: portalContainer } },
      MuiPopover: { defaultProps: { container: portalContainer } },
      MuiMenu: { defaultProps: { container: portalContainer } },
    },
  }), [portalContainer])

  return <ThemeProvider theme={activeTheme}><App onBack={onBack} embeddedAccess={access} /></ThemeProvider>
}
