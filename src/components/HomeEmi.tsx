import { useState } from 'react'
import { cardEmi } from '../../lib/deals.ts'
import { canCustomise, percentOf, readOwn, type Own } from '../../lib/emi.ts'
import { liveOffers, todayInIndia } from '../../lib/offers.ts'
import { lowestPriced, priceToShow } from '../../lib/price.ts'
import { onlyEstimate, workOutQuote, type Choice as QuoteChoice } from '../../lib/quote.ts'
import { cn } from '@/lib'
import { catalog, statementLink, variantsOf } from '../catalog.ts'
import { date, rupees } from '../format.ts'
import { useLanguage } from '../language.tsx'
import { Link } from '../router.tsx'
import { Approx } from './Bits.tsx'
import { Calculator } from './Calculator.tsx'
import { Band } from './HomeParts.tsx'
import { ProductPicture } from './ProductPicture.tsx'
import { buttonStyle } from './ui/button.tsx'

/** Every phone with a price, on its lowest priced option. */
const phones = () => catalog.products.flatMap((product) => {
  const variant = product.active && !product.sample && product.type === 'phone' ? lowestPriced(variantsOf(product.id)) : null
  return variant ? [{ product, variant }] : []
})

/** A short EMI calculator. The amounts come from the same place as the product page's. */
export function HomeEmi() {
  const { text } = useLanguage()
  const [list] = useState(phones)
  const today = todayInIndia()
  const [id, setId] = useState(() => list.map((p) => ({ id: p.product.id, months: cardEmi(catalog, p.variant, today)?.offer.months ?? 0 })).sort((a, b) => b.months - a.months)[0]?.id)
  const [changed, setChanged] = useState<Own | null>(null)
  const chosen = list.find((p) => p.product.id === id)
  if (!chosen) return null

  const { product, variant } = chosen
  const shown = priceToShow(variant)
  if (shown.from === 'ask') return null
  const price = shown.amount
  const offers = liveOffers(catalog, variant.id)
  const estimating = onlyEstimate(product, offers)
  const start = cardEmi(catalog, variant, today)?.offer ?? offers.find((o) => canCustomise(o) || (o.kind === 'card_emi' && o.payAtEndPercent === null))
  const own = changed ?? (estimating ? { down: 0, months: 12, rate: 0 } : null)
  const { offer, custom } = own ? readOwn(offers, price, own) : { offer: start ?? null, custom: null }
  const sliders = custom ?? { down: percentOf(price, offer?.downPaymentPercent ?? 0), months: offer?.months ?? 12 }
  const choice: QuoteChoice = { variant: variant.id, offer: offer?.id ?? null, custom, estimateMonths: null, exchange: false, items: [] }
  const amounts = workOutQuote(catalog, choice)?.amounts
  const row = (name: string, value: string) => <div className="flex justify-between gap-4"><dt className="text-white/80">{name}</dt><dd className="font-semibold">{value}</dd></div>

  return (
    <Band id="emi" title={text.front.workOut}>
      <div className="grid gap-5 lg:grid-cols-[1.15fr_1fr]">
        <div className="grid content-start gap-5">
          <label className="grid gap-2 font-semibold">
            {text.front.choosePhone}
            <select value={id} onChange={(e) => { setId(e.target.value); setChanged(null) }} className="min-h-14 w-full rounded-card border border-quiet bg-white px-4 font-medium">
              {(['Apple', 'Samsung'] as const).map((b) => (
                <optgroup key={b} label={b}>
                  {list.filter((p) => p.product.brand === b).map((p) => <option key={p.product.id} value={p.product.id}>{p.product.name}</option>)}
                </optgroup>
              ))}
            </select>
          </label>
          <Calculator price={price} value={{ ...sliders, rate: sliders.rate ?? offer?.yearlyRatePercent ?? 0 }} onChange={setChanged} />
        </div>
        <div data-home-emi className="relative grid content-start gap-4 overflow-hidden rounded-track bg-ink p-5 text-white md:p-7">
          <div className="flex items-start justify-between gap-4">
            <div role="status">
              <p className="font-semibold">{product.name}</p>
              {amounts && amounts.loan > 0
                ? <p><strong className="text-emi font-bold">{rupees(amounts.monthly)}</strong> <Approx /> <span className="block">{text.eachMonthFor(amounts.months)}</span></p>
                : <p className="text-heading font-bold">{amounts ? text.noEmi : text.askEmi}</p>}
            </div>
            <ProductPicture product={product} className="h-32 w-20 shrink-0" photoClass="drop-shadow-none" />
          </div>
          {amounts && (
            <dl className="grid gap-1.5 border-t border-white/25 pt-4">
              {row(text.price, rupees(price))}
              {row(text.downPayment, rupees(amounts.downPayment))}
              {row(text.interest, amounts.interest === null ? text.askShop : rupees(amounts.interest))}
              {row(text.lenderFee, amounts.fee === null ? text.askShop : rupees(amounts.fee))}
            </dl>
          )}
          <p className="text-small text-white/80">
            {estimating && !custom?.rate ? `${text.notAnOffer} ` : custom ? `${text.ownNumbers} ` : ''}
            {!custom && offer ? `${offer.lenders.join(', ')}. ` : ''}
            {shown.from === 'shop' ? text.shopPrice : text.priceFrom(shown.source, date(shown.readOn, text))}. {text.estimate}
          </p>
          <Link href={statementLink(product, variant, choice)} className={cn(buttonStyle(), 'justify-self-start bg-white font-semibold focus-visible:outline-white')}>{text.front.fullCalculator}</Link>
        </div>
      </div>
    </Band>
  )
}
