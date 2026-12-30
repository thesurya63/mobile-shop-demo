// The parts of the home page under the banner.
import { ArrowRight, Check, CreditCard, ReceiptText, RefreshCw, Star, Wrench } from 'lucide-react'
import { useId, type ReactNode } from 'react'
import { bestDeals, type Deal } from '../../lib/deals.ts'
import { todayInIndia } from '../../lib/offers.ts'
import { cn } from '@/lib'
import { catalog, productLink } from '../catalog.ts'
import { date, rupees } from '../format.ts'
import { useLanguage } from '../language.tsx'
import { SampleMark } from './Bits.tsx'
import { google } from '../reviews.ts'
import { Link } from '../router.tsx'
import { ProductPicture } from './ProductPicture.tsx'
import { buttonStyle } from './ui/button.tsx'

const looks = { white: '', pale: 'bg-pale', ink: 'bg-ink text-white' }

/** One part of the page, from edge to edge. */
export function Band({ title, look = 'white', id, children }: { title: string; look?: keyof typeof looks; id?: string; children: ReactNode }) {
  const own = useId()
  return (
    <section id={id} tabIndex={id ? -1 : undefined} aria-labelledby={own} className={cn('py-10 outline-none md:py-16', looks[look])}>
      <div className="mx-auto grid max-w-[1160px] gap-5 px-5 *:min-w-0 md:gap-7">
        <h2 id={own} className="font-bold">{title}</h2>
        {children}
      </div>
    </section>
  )
}

function DealCard({ deal: { kind, offer, product, variant, size }, first }: { deal: Deal; first: boolean }) {
  const { text } = useLanguage()
  const t = text.front
  const lenders = offer.lenders.join(', ')
  const [title, help] = {
    noInterest: () => [t.noInterest, t.noInterestHelp(lenders, size)],
    cashback: () => [t.cashback(rupees(size)), t.cashbackHelp(lenders)],
    bonus: () => [t.bonus(rupees(size)), t.bonusHelp(rupees(offer.exchangeSteps.at(-1)!.oldPhoneWorthAtLeast))],
  }[kind]() as [string, string]
  const page = productLink(product, variant)
  const last = offer.end === null ? text.askLastDate : text.lastDate(date(offer.end, text))
  return (
    <li data-deal={kind} className={cn(first && 'lg:row-span-2')}>
      <Link href={`${page}${page.includes('?') ? '&' : '?'}offer=${offer.id}`} className={cn('group press relative flex h-full overflow-hidden rounded-[30px] p-5 md:p-7', first ? 'min-h-[400px] bg-ink text-white lg:min-h-[560px]' : 'min-h-64 bg-white')}>
        <span className={cn('relative z-1 grid content-start gap-2', first ? 'w-[60%] lg:w-[52%]' : 'w-[62%]')}>
          <span className={cn('font-bold text-balance', first ? 'text-title' : 'text-heading')}>{title}</span>
          <span className={first ? '' : 'text-small'}>{help}</span>
          <span className={cn('text-small', first ? 'text-white/80' : 'text-quiet')}>{last}. {kind === 'noInterest' && text.estimate}</span>
          <span className="mt-auto flex items-center gap-2 pt-3 text-small font-semibold">
            <span className={cn('grid size-12 shrink-0 place-items-center rounded-full', first ? 'bg-white text-ink' : 'bg-ink text-white')}><ArrowRight className="size-5 motion-safe:transition-transform group-hover:translate-x-0.5" aria-hidden="true" /></span>
            <span className="group-hover:underline underline-offset-4">{t.seeOn(product.name)}</span>
          </span>
        </span>
        {first && <span aria-hidden="true" className="absolute -right-10 bottom-0 size-80 rounded-full bg-white/15 blur-3xl" />}
        <ProductPicture product={product} className={cn('absolute motion-safe:transition-transform motion-safe:duration-500 group-hover:-translate-y-2', first ? 'top-[14%] -right-[24%] h-full w-[62%] rotate-12 lg:-right-[6%] lg:w-[56%]' : 'top-7 -right-10 h-[125%] w-[48%] rotate-6 lg:-right-4')} />
      </Link>
    </li>
  )
}

export function Deals() {
  const { text } = useLanguage()
  const deals = bestDeals(catalog, todayInIndia())
  if (deals.length === 0) return null
  return (
    <Band title={text.front.deals} look="pale">
      <ul className={cn('grid gap-4', deals.length > 1 && 'lg:grid-cols-[1.15fr_1fr]')}>{deals.map((d, i) => <DealCard key={d.kind} deal={d} first={i === 0} />)}</ul>
    </Band>
  )
}

/** A small picture of each step. On a phone it stands beside the words, and on wider screens above them. */
const stepArt = [
  () => {
    const product = catalog.products.find((p) => p.active && !p.sample && p.type === 'phone')
    return product && <ProductPicture product={product} className="absolute inset-x-0 top-5 mx-auto h-44 w-22 max-md:translate-x-1.5 md:top-6 md:h-56 md:w-28" />
  },
  () => (
    <span className="absolute right-0 left-4 top-1/2 grid -translate-y-1/2 gap-8 md:inset-x-7 md:gap-9">
      {[72, 34].map((at) => (
        <span key={at} className="relative block h-2 rounded-full bg-ink/15">
          <span style={{ width: `${at}%` }} className="absolute inset-y-0 left-0 rounded-full bg-ink" />
          <span style={{ left: `${at}%` }} className="absolute top-1/2 size-7 -translate-1/2 rounded-full border-3 md:size-9 md:border-4 border-white bg-ink shadow-[0_6px_14px_rgb(17_17_17/0.28)]" />
        </span>
      ))}
    </span>
  ),
  () => (
    <span className="absolute right-0 left-4 top-1/2 grid -translate-y-1/2 grid-cols-3 gap-1.5 md:inset-x-7 md:grid-cols-6 md:gap-2">
      {Array.from({ length: 18 }, (_, i) => <span key={i} className={cn('grid aspect-square place-items-center rounded-lg', i < 7 ? 'bg-ink text-white' : 'bg-white', i > 11 && 'max-md:hidden')}>{i < 7 && <Check className="size-4" strokeWidth={3} />}</span>)}
    </span>
  ),
]

export function HowEmiWorks() {
  const { text } = useLanguage()
  return (
    <Band title={text.front.how}>
      <ol className="grid gap-3 md:grid-cols-3 lg:gap-4">
        {text.front.steps.map(([title, help], i) => (
          <li key={title} className="grid grid-cols-[100px_1fr] overflow-hidden rounded-[30px] bg-pale md:block">
            <div aria-hidden="true" className="relative min-h-38 overflow-hidden md:h-52">{stepArt[i]!()}</div>
            <div className="relative grid content-center gap-1 bg-pale px-4 py-5 md:p-6">
              <h3 className="flex items-center gap-2 text-name font-bold md:gap-3"><span aria-hidden="true" className="grid size-7 md:size-8 shrink-0 place-items-center rounded-full bg-ink text-small text-white">{i + 1}</span>{title}</h3>
              <p className="text-quiet">{help}</p>
            </div>
          </li>
        ))}
      </ol>
    </Band>
  )
}

const whyIcons = [ReceiptText, CreditCard, RefreshCw, Wrench]

export function WhyUs() {
  const { text } = useLanguage()
  return (
    <Band title={text.front.why(catalog.shop.name)} look="pale">
      <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {text.front.reasons.map(([title, help], i) => {
          const Icon = whyIcons[i]!
          return (
            <li key={title} className="grid grid-cols-[auto_1fr] items-start gap-x-4 lg:grid-cols-1 lg:gap-y-4">
              <span className="grid size-14 place-items-center rounded-card bg-white"><Icon className="size-7" strokeWidth={1.5} aria-hidden="true" /></span>
              <div className="grid gap-1">
                <h3 className="text-name font-bold">{title}</h3>
                <p className="text-quiet">{help}</p>
              </div>
            </li>
          )
        })}
      </ul>
    </Band>
  )
}

export function Reviews() {
  const { text } = useLanguage()
  const t = text.front
  const { rating, reviews, link } = google
  return (
    <Band title={t.reviews} look="ink">
      <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4">
        {rating
          ? <p><strong className="text-emi font-bold">{rating.stars}</strong> {t.rating(rating.count, date(rating.readOn, text))}</p>
          : <p className="max-w-[46ch]">{t.reviewsHelp}</p>}
        {link
          ? <a href={link} target="_blank" rel="noreferrer" className={cn(buttonStyle(), 'bg-white font-semibold focus-visible:outline-white')}>{t.readReviews}</a>
          : <button type="button" disabled className={cn(buttonStyle(), 'bg-white font-semibold text-ink')}>{t.readReviews} <SampleMark /></button>}
      </div>
      {reviews.length > 0 && (
        <ul tabIndex={0} aria-label={t.reviews} className="-mx-5 flex snap-x gap-4 overflow-x-auto px-5 pb-2 focus-visible:outline-white">
          {reviews.map((r) => (
            <li key={r.name + r.month} className="flex w-[290px] shrink-0 snap-center flex-col gap-3 rounded-track bg-white p-5 text-ink">
              <p role="img" aria-label={t.stars(r.stars)} className="flex">{Array.from({ length: r.stars }, (_, i) => <Star key={i} className="size-5" fill="currentColor" aria-hidden="true" />)}</p>
              <blockquote>{r.words}</blockquote>
              <p className="mt-auto pt-2 text-small text-quiet"><strong className="block text-body font-bold text-ink">{r.name}</strong>{date(r.month, text)}</p>
            </li>
          ))}
        </ul>
      )}
    </Band>
  )
}
