import { useEffect, type CSSProperties, type ReactNode } from 'react'
import { CssBaseline, ToggleButton, ToggleButtonGroup } from '@mui/material'
import { ThemeProvider, useColorScheme } from '@mui/material/styles'
import { createDesignTheme, tokens, type Brand } from '@irenically/design-system'
import { Monitor, Moon, Sun } from 'lucide-react'
import { useLocale } from './locale'
import type { Category } from './game'

const sideQuestBrand: Brand = {
  name: 'Side Quest',
  fontFamily: '"Inter Variable", system-ui, sans-serif',
  headingFontFamily: '"Barlow Condensed", "Inter Variable", sans-serif',
  colors: {
    light: {
      canvas: '#f9f0f7', surface: '#fffaff', text: '#27182c', muted: '#684c6a',
      divider: '#e5cfe3', outline: '#89698b', primary: '#9e215b', secondary: '#62369a',
      success: '#006752', warning: '#80500b', error: '#ac2850', info: '#35568e',
    },
    dark: {
      canvas: '#131018', surface: '#1e1828', text: '#fff1fa', muted: '#cebad4',
      divider: '#47354f', outline: '#98799b', primary: '#ff84b6', secondary: '#d3b1ff',
      success: '#70dfc3', warning: '#ffc080', error: '#ffa7be', info: '#a4c7ff',
    },
  },
}

export function categoryTone(category: Category) {
  return `var(--sq-${category})`
}

const theme = createDesignTheme(sideQuestBrand)
const designValues = {
  '--sq-control-radius': tokens.radius.control + 'px',
  '--sq-panel-radius': tokens.radius.panel + 'px',
  '--sq-dialog-radius': tokens.radius.dialog + 'px',
  '--sq-touch-target': tokens.touchTarget + 'px',
}

function BrowserChromeTheme() {
  const { mode, systemMode } = useColorScheme()
  const scheme = (mode === 'system' ? systemMode : mode) ?? 'dark'
  useEffect(() => {
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', sideQuestBrand.colors[scheme].canvas)
  }, [scheme])
  return null
}

export function SideQuestAppearance({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider theme={theme} defaultMode="dark" modeStorageKey="side-quest-theme" disableTransitionOnChange>
      <CssBaseline />
      <BrowserChromeTheme />
      <div className="sq-appearance" style={designValues as CSSProperties}>{children}</div>
    </ThemeProvider>
  )
}

const appearances = [
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'system', label: 'System', icon: Monitor },
] as const

export function AppearanceSetting() {
  const { t } = useLocale()
  const { mode, setMode } = useColorScheme()
  return (
    <div className="appearance-setting">
      <span>{t('Appearance')}</span>
      <ToggleButtonGroup exclusive size="small" value={mode ?? 'dark'} aria-label={t('Appearance')}
        onChange={(_, value: typeof appearances[number]['value'] | null) => { if (value) setMode(value) }}>
        {appearances.map(({ value, label, icon: Icon }) => (
          <ToggleButton value={value} key={value} sx={{ minHeight: tokens.touchTarget, gap: 1.5, flex: 1 }}>
            <Icon size={16} aria-hidden="true" />{t(label)}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>
    </div>
  )
}
