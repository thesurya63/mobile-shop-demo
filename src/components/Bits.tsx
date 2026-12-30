import { useId, type ReactNode } from 'react'
import { cn } from '@/lib'
import { priceToShow } from '../../lib/price.ts'
import type { PublicVariant } from '../catalog.ts'
import { date, rupees } from '../format.ts'
import { useLanguage } from '../language.tsx'

export function SampleMark() {
  const { text } = useLanguage()
  return <span data-sample className="inline-block rounded-md border border-ink px-1.5 text-small font-semibold">{text.sample}</span>
}

/** Beside every monthly amount. The owner asked for it. */
export function Approx() {
  const { text } = useLanguage()
  return <span data-approx className="text-small font-normal whitespace-nowrap">{text.approx}</span>
}

/** The price, and always where it came from. */
export function Price({ variant, from = false, size }: { variant: PublicVariant; from?: boolean; size?: 'text-name' | 'text-title' }) {
  const strong = cn('block', size ? `font-bold ${size}` : 'font-semibold')
  const { text } = useLanguage()
  const price = priceToShow(variant)
  if (price.from === 'ask') return <span className={strong}>{text.askPrice}</span>
  return (
    <span className="block">
      <span className={strong}>
        {from && <span className="text-small font-normal text-quiet">{text.from} </span>}
        {rupees(price.amount)}
      </span>
      <span className="block text-small text-quiet">
        {price.from === 'shop'
          ? text.shopPrice
          : `${text.priceFrom(price.source, date(price.readOn, text))}. ${text.askShopPrice}.`}
      </span>
    </span>
  )
}

/** A clear message when something is missing, with a way forward. */
export function Notice({ title, help, children }: { title: string; help: string; children?: ReactNode }) {
  return (
    <div className="rounded-track border border-quiet p-5">
      <p className="font-semibold">{title}</p>
      <p className="text-quiet">{help}</p>
      {children && <div className="mt-4">{children}</div>}
    </div>
  )
}

export function Section({ title, aside, children }: { title: string; aside?: string; children: ReactNode }) {
  const id = useId()
  return (
    <section aria-labelledby={id} className="grid gap-3 *:min-w-0">
      <div className="flex items-baseline justify-between gap-4">
        <h2 id={id}>{title}</h2>
        {aside && <span className="text-small text-quiet">{aside}</span>}
      </div>
      {children}
    </section>
  )
}
