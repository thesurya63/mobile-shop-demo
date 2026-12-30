import type { Offer, Product, PublicCatalog } from './schema.ts'

type AnyOffer = PublicCatalog['offers'][number]

/** Today's date in the shop's time zone, such as 2026-12-25. */
export function todayInIndia(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(now)
}

/** The last day itself still counts. An offer with no known start is not live. */
export function isInsideDates(item: { start: string | null; end: string | null }, today: string): boolean {
  return item.start !== null && item.start <= today && (item.end === null || today <= item.end)
}

/** The one test for whether customers, or the assistant, may see an offer. */
export function isLive(offer: AnyOffer, today: string): boolean {
  return offer.okToTell && offer.where === 'this_shop' && isInsideDates(offer, today)
}

export function appliesTo(offer: AnyOffer, product: Product, variantId: string): boolean {
  if (offer.sample !== product.sample) return false
  const target = offer.appliesTo
  switch (target.by) {
    case 'variants':
      return target.ids.includes(variantId)
    case 'products':
      return target.ids.includes(product.id)
    case 'family':
      return target.brand === product.brand && target.family === product.family
    case 'types':
      return target.brand === product.brand && target.types.includes(product.type)
  }
}

export function liveOffers(catalog: PublicCatalog, variantId: string, today = todayInIndia()): AnyOffer[] {
  const variant = catalog.variants.find((v) => v.id === variantId)
  const product = catalog.products.find((p) => p.id === variant?.productId)
  if (!product?.active) return []
  return catalog.offers.filter((o) => isLive(o, today) && appliesTo(o, product, variantId))
}

/** The bonus for an old phone: the highest step its value reaches, or null. Steps are never added. */
export function exchangeBonus(offer: Pick<Offer, 'exchangeSteps'>, oldPhoneWorth: number): number | null {
  return offer.exchangeSteps.findLast((s) => oldPhoneWorth >= s.oldPhoneWorthAtLeast)?.bonus ?? null
}

const waysToPay: readonly Offer['kind'][] = ['loan', 'card_emi', 'full_payment_cashback']

/** An exchange bonus joins one loan or card offer. Any other pair is a choice between them. */
export function canCombine(a: AnyOffer, b: AnyOffer): boolean {
  if (a.eitherOrGroup !== null && a.eitherOrGroup === b.eitherOrGroup) return false
  return (
    (a.kind === 'exchange_bonus' && waysToPay.includes(b.kind)) ||
    (b.kind === 'exchange_bonus' && waysToPay.includes(a.kind))
  )
}
