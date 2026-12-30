import { useLanguage } from '../language.tsx'

/** A day and time in India, in the chosen language. */
export const useWhen = () => {
  const { text } = useLanguage()
  const format = new Intl.DateTimeFormat(text.locale, { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })
  return (at: number) => format.format(at)
}
