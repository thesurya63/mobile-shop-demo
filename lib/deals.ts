import { canCustomise, workOutEmi, type Amounts } from './emi.ts'
import { liveOffers } from './offers.ts'
import { lowestPriced, priceToShow } from './price.ts'
import type { Product, PublicCatalog } from './schema.ts'

type Offer = PublicCatalog['offers'][number]
type Variant = PublicCatalog['variants'][number]
export type Deal = { kind: 'noInterest' | 'cashback' | 'bonus'; offer: Offer; product: Product; variant: Variant; size: number }

/** How good an offer is for each deal, or 0 when it is not that kind of deal. */
const measures: [Deal['kind'], (o: Offer) => number][] = [
  ['noInterest', (o) => (canCustomise(o) && o.yearlyRatePercent === 0 && o.downPaymentPercent === 0 ? o.months! : 0)],
  ['cashback', (o) => (o.kind === 'card_emi' || o.kind === 'full_payment_cashback' ? (o.cashback ?? 0) : 0)],
  ['bonus', (o) => (o.kind === 'exchange_bonus' ? (o.exchangeSteps.at(-1)?.bonus ?? 0) : 0)],
]

/** The best real offer of each kind that customers may see today, each on a different product where it can be. */
export function bestDeals(c: PublicCatalog, today: string): Deal[] {
  const rows = c.products.filter((p) => p.active && !p.sample).flatMap((product) => {
    const variant = lowestPriced(c.variants.filter((v) => v.productId === product.id))
    return variant ? liveOffers(c, variant.id, today).map((offer) => ({ product, variant, offer })) : []
  })
  const used = new Set<string>()
  return measures.flatMap(([kind, measure]) => {
    const size = Math.max(0, ...rows.map((r) => measure(r.offer)))
    const best = rows.filter((r) => size > 0 && measure(r.offer) === size)
    const row = best.find((r) => !used.has(r.product.id)) ?? best[0]
    if (!row) return []
    used.add(row.product.id)
    return [{ kind, size, ...row }]
  })
}

/** For a product card: the lender offer with nothing paid first and the lowest monthly amount. Null when there is none. */
export function cardEmi(c: PublicCatalog, variant: Variant, today: string): { offer: Offer; amounts: Amounts } | null {
  const price = priceToShow(variant)
  if (price.from === 'ask') return null
  return liveOffers(c, variant.id, today)
    .filter((o) => canCustomise(o) && o.downPaymentPercent === 0)
    .map((offer) => ({ offer, amounts: workOutEmi(price.amount, offer) }))
    .sort((a, b) => a.amounts.monthly - b.amounts.monthly)[0] ?? null
}
