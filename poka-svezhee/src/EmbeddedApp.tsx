import { useMemo } from 'react'
import { ThemeProvider, createTheme } from '@mui/material/styles'
import { App } from './App'
import { theme } from './theme'

export function EmbeddedSuppliesApp({ portalContainer, onBack }: { portalContainer: HTMLElement; onBack: () => void }) {
  const activeTheme = useMemo(() => createTheme(theme, {
    components: {
      MuiDialog: { defaultProps: { container: portalContainer } },
      MuiPopover: { defaultProps: { container: portalContainer } },
      MuiMenu: { defaultProps: { container: portalContainer } },
    },
  }), [portalContainer])

  return <ThemeProvider theme={activeTheme}><App onBack={onBack} /></ThemeProvider>
}
