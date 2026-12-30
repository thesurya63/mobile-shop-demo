import { createContext, use, useEffect, useState, type ReactNode } from 'react'
import { texts, type Language, type Text } from '../text/index.ts'

const KEY = 'language'
const known = (value: string | null): value is Language => value !== null && Object.hasOwn(texts, value)

export function firstLanguage(): Language {
  const linked = new URLSearchParams(location.search).get('lang')
  if (known(linked)) return linked
  try {
    const saved = localStorage.getItem(KEY)
    if (known(saved)) return saved
  } catch {
    // Storage can be blocked. English is the start.
  }
  return 'en'
}

const LanguageContext = createContext<{ language: Language; text: Text; setLanguage: (l: Language) => void } | null>(null)

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, choose] = useState(firstLanguage)
  useEffect(() => {
    document.documentElement.lang = language
  }, [language])
  const setLanguage = (next: Language) => {
    choose(next)
    try {
      localStorage.setItem(KEY, next)
    } catch {
      // The choice still works until the page is closed.
    }
  }
  return <LanguageContext value={{ language, text: texts[language], setLanguage }}>{children}</LanguageContext>
}

export function useLanguage() {
  const value = use(LanguageContext)
  if (!value) throw new Error('useLanguage needs LanguageProvider')
  return value
}
