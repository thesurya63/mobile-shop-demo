// What an offer is, in a few words. The offers list, its form and the banner form all use these.
import { exchangeBonus } from '../../lib/offers.ts'
import type { Catalog, Offer, Product, Variant } from '../../lib/schema.ts'
import type { StaffText, Text } from '../../text/index.ts'
import { rupees } from '../format.ts'

export type OfferWords = StaffText['offers']
export type Row = { product: Product; variant: Variant }

/** The offer added last comes first in the list, so staff can see it is there. */
export const added = { id: '' }

export const isMonthly = (kind: Offer['kind']) => kind === 'loan' || kind === 'card_emi'
export const variantName = ({ product, variant }: Row) => [product.name, ...variant.options.map((o) => o.value)].join(', ')

/** Null when customers can see it today. */
export function whyNotSeen(o: Offer, today: string): keyof OfferWords['why'] | null {
  if (o.where === 'brand_site_only') return 'elsewhere'
  if (o.where === 'not_known') return 'whereUnknown'
  if (!o.okToTell) return 'off'
  if (o.end !== null && o.end < today) return 'ended'
  if (o.start === null) return 'noStart'
  return o.start > today ? 'notStarted' : null
}

export function highestStep(steps: Offer['exchangeSteps']) {
  const worth = steps.at(-1)?.oldPhoneWorthAtLeast
  const bonus = worth === undefined ? null : exchangeBonus({ exchangeSteps: steps }, worth)
  return worth === undefined || bonus === null ? null : { worth, bonus }
}

export function terms(o: Offer, text: Text, t: OfferWords): string {
  const highest = highestStep(o.exchangeSteps)
  return [
    o.months !== null && text.months(o.months),
    o.downPaymentPercent !== null && `${text.downPayment} ${o.downPaymentPercent}%`,
    isMonthly(o.kind) && (o.yearlyRatePercent === null ? t.rateUnknown : `${text.interest} ${o.yearlyRatePercent}%`),
    o.payAtEndPercent !== null && `${text.payLast} ${o.payAtEndPercent}%`,
    o.cashback !== null && text.cashbackTitle(rupees(o.cashback)),
    o.discount !== null && text.discountTitle(rupees(o.discount)),
    highest && t.bonusUpTo(rupees(highest.bonus)),
  ].filter((s) => typeof s === 'string').join(', ')
}

export function targetWords(c: Catalog, target: Offer['appliesTo'], text: Text, t: OfferWords): string {
  if (target.by === 'types') return target.types.length ? t.allOf(target.brand, target.types.map((type) => text.types[type]).join(', ')) : t.noTarget
  if (target.by === 'family') return target.family ? t.family(target.brand, target.family) : t.noTarget
  const names = target.ids.map((id) => {
    if (target.by === 'products') return c.products.find((p) => p.id === id)?.name ?? id
    const variant = c.variants.find((v) => v.id === id)
    const product = c.products.find((p) => p.id === variant?.productId)
    return variant && product ? variantName({ product, variant }) : id
  })
  if (names.length === 0) return t.noTarget
  return names.length > 4 ? t.andMore(names.slice(0, 3).join(', '), names.length - 3) : names.join(', ')
}
