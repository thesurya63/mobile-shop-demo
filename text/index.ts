import { en, enIgnoredWords, enSearchWords, staffEn } from './en.ts'
import { staffTe, te, teIgnoredWords, teSearchWords } from './te.ts'

/** To add Hindi: write text/hi.ts and add it to these four. */
export const texts = { en, te }
export const staffTexts = { en: staffEn, te: staffTe }
export const searchWords = { ...enSearchWords, ...teSearchWords }
export const ignoredWords = [...enIgnoredWords, ...teIgnoredWords]

export type Language = keyof typeof texts
export type Text = typeof en
export type StaffText = typeof staffEn
