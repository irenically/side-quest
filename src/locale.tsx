import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Mission } from './game'
import { russian } from './ru'

export type Locale = 'en' | 'ru'
const storageKey = 'side-quest-language'

export function translate(locale: Locale, message: string, params: Record<string, string | number> = {}) {
  const localized = locale === 'ru' && Object.hasOwn(russian, message) ? russian[message] : message
  return localized.replace(/\{(\w+)\}/g, (token, key: string) => String(params[key] ?? token))
}

const russianMissions: Record<string, Pick<Mission, 'title' | 'description' | 'location'>> = {
  coffee: {
    title: 'Операция «Кофеин»',
    description: 'Загляни в кафе и прихвати холодный кофе. Мой мозг официально ушёл с работы.',
    location: 'Маленькая Гавана',
  },
  boss: { title: 'Босс проголодался', description: '«Я вижу дно своей миски. Это неприемлемо».' },
  grass: {
    title: 'На свежий воздух',
    description: 'Прогуляйся, подыши свежим воздухом и посмотри, куда тебя заведут улицы района.',
    location: 'Парк Горизонт',
  },
  crime: {
    title: 'Сообщники',
    description: 'Выберите игру, отложите телефоны и проведите вечер вместе.',
    location: 'Неон-Ки',
  },
  mystery: {
    title: 'После заката',
    description: 'Выбери место, где ещё не бывал, и проведи там вечер.',
    location: 'Саут-Пойнт',
  },
  water: { title: 'Время выпить воды', description: 'Сделай паузу и выпей стакан воды.' },
  snacks: { title: 'За вкусняшками', description: 'Выбери что-нибудь, чем можно поделиться вечером.' },
  latenight: {
    title: 'Полуночный экспресс',
    description: 'Найдите немного времени, чтобы отдохнуть вместе.',
  },
}

export function localizeMission(locale: Locale, mission: Mission): Mission {
  if (locale !== 'ru') return mission
  if (mission.surprise)
    return {
      ...mission,
      title: translate(locale, mission.title),
      description: translate(locale, mission.description),
    }
  const id = (mission.template ?? mission.id).replace(/-daily$/, '')
  return Object.hasOwn(russianMissions, id) ? { ...mission, ...russianMissions[id] } : mission
}

function initialLocale(): Locale {
  try {
    const saved = localStorage.getItem(storageKey)
    if (saved === 'en' || saved === 'ru') return saved
  } catch {
    /* Browser language is still available. */
  }
  return navigator.language.toLowerCase().split('-')[0] === 'ru' ? 'ru' : 'en'
}

type Localization = {
  locale: Locale
  setLocale: (locale: Locale) => void
  t: (message: string, params?: Record<string, string | number>) => string
}
const LocaleContext = createContext<Localization>({
  locale: 'en',
  setLocale: () => {},
  t: (message, params) => translate('en', message, params),
})

export function LocalizationProvider({ children }: { children: ReactNode }) {
  const [locale, setLocale] = useState(initialLocale)
  useEffect(() => {
    document.documentElement.lang = locale
    document.title =
      locale === 'ru' ? 'Side Quest — Вместе жить веселее' : 'Side Quest — Life is better in co-op'
  }, [locale])
  const value = useMemo<Localization>(
    () => ({
      locale,
      t: (message, params) => translate(locale, message, params),
      setLocale(next) {
        setLocale(next)
        try {
          localStorage.setItem(storageKey, next)
        } catch {
          /* Keep the in-memory preference. */
        }
      },
    }),
    [locale],
  )
  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>
}

export function useLocale() {
  return useContext(LocaleContext)
}
