import { useState, type ReactNode } from 'react'
import { payInFull, workOutEmi } from '../../lib/emi.ts'
import { appliesTo } from '../../lib/offers.ts'
import { lowestPriced, priceToShow } from '../../lib/price.ts'
import type { Offer } from '../../lib/schema.ts'
import { Price } from '../components/Bits.tsx'
import { Statement } from '../components/Statement.tsx'
import { rupees } from '../format.ts'
import { useLanguage } from '../language.tsx'
import { useStaff, useWords } from './api.tsx'
import { highestStep, isMonthly, variantName, type OfferWords, type Row } from './OfferFacts.ts'
import { SelectField } from './ui.tsx'

function missing(o: Offer): keyof OfferWords['need'] | null {
  if ([o.downPaymentPercent, o.payAtEndPercent].some((p) => p !== null && p > 100)) return 'percent'
  if (isMonthly(o.kind)) return o.months ? null : 'months'
  if (o.kind === 'exchange_bonus') return o.exchangeSteps.length ? null : 'steps'
  if (o.kind === 'discount') return o.discount ? null : 'discount'
  return o.cashback ? null : 'cashback'
}

/** One real product with this offer, worked out the same way as on the product page. */
export function OfferExample({ offer }: { offer: Offer }) {
  const { catalog } = useStaff()
  const { text } = useLanguage()
  const t = useWords('offers')
  const [wanted, setWanted] = useState('')

  const products = new Map(catalog.products.filter((p) => p.active).map((p) => [p.id, p]))
  const rows = catalog.variants.flatMap((variant): Row[] => {
    const product = products.get(variant.productId)
    return product && appliesTo(offer, product, variant.id) ? [{ product, variant }] : []
  })
  const priced = rows.filter((r) => priceToShow(r.variant).from !== 'ask')
  const row = priced.find((r) => r.variant.id === wanted) ?? priced.find((r) => r.variant === lowestPriced(priced.map((p) => p.variant)))
  const shown = row && priceToShow(row.variant)
  const need = rows.length === 0 ? 'target' : !shown || shown.from === 'ask' ? 'price' : missing(offer)

  let result: ReactNode = need && <p className="rounded-card bg-pale p-4 font-medium">{t.need[need]}</p>
  if (!need && row && shown && shown.from !== 'ask') {
    const price = shown.amount
    const heading = (
      <div className="grid gap-1">
        <p className="font-semibold">{variantName(row)}</p>
        <Price variant={row.variant} />
      </div>
    )
    const best = highestStep(offer.exchangeSteps)
    if (offer.kind === 'exchange_bonus' && best) {
      result = (
        <div data-exchange className="grid gap-4 rounded-[30px] border border-quiet/40 p-5">
          {heading}
          <p className="rounded-card bg-pale p-4">
            <span className="block font-semibold">{t.highest(rupees(best.bonus), rupees(best.worth))}</span>
            <span className="block text-small text-quiet">{t.highestHint} {text.oneBonus}</span>
          </p>
          <p className="text-small text-quiet">{text.estimate}</p>
        </div>
      )
    } else {
      const amounts = isMonthly(offer.kind) ? workOutEmi(price, offer) : null
      const discount = offer.discount ?? 0
      result = (
        <Statement
          price={price}
          amounts={amounts}
          discount={discount}
          total={amounts?.total ?? payInFull(price, 0, discount)}
          items={[]}
          cashback={offer.cashback ? { amount: offer.cashback, paidWhen: offer.cashbackPaidWhen } : null}
          heading={heading}
        />
      )
    }
  }

  return (
    <section aria-label={t.example} data-example className="grid gap-3 *:min-w-0">
      <div>
        <h2>{t.example}</h2>
        <p className="text-small text-quiet">{t.exampleHint}</p>
      </div>
      {priced.length > 1 && <SelectField label={t.exampleOn} value={row!.variant.id} onChange={setWanted} options={priced.map((r) => [r.variant.id, variantName(r)])} />}
      <div className="grid *:min-w-0">{result}</div>
      {!need && offer.payAtEndPercent !== null && offer.payAtEndPercent > 0 && offer.yearlyRatePercent !== null && <p className="text-small text-quiet">{t.endInterest}</p>}
    </section>
  )
}
