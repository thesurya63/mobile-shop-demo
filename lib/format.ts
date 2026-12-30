import type { Text } from '../text/index.ts'

export const rupees = (amount: number) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(amount)

/** "2026-12-25" becomes "25 Dec 2026", and "2026-12" becomes "December 2026". */
export function date(value: string, text: Pick<Text, 'locale'>): string {
  const wholeDay = value.length === 10
  return new Intl.DateTimeFormat(text.locale, {
    timeZone: 'UTC',
    year: 'numeric',
    month: wholeDay ? 'short' : 'long',
    ...(wholeDay ? { day: 'numeric' } : {}),
  }).format(new Date(wholeDay ? value : `${value}-01`))
}
