import type { Variant } from './schema.ts'

export type ShownPrice =
  | { from: 'shop'; amount: number }
  | { from: 'brand' | 'seller'; amount: number; source: string; readOn: string }
  | { from: 'ask' }

/** The shop's price first, then the brand's, then a named seller's. Never mixed up. */
export function priceToShow(v: Pick<Variant, 'shopPrice' | 'brandPrice' | 'sellerPrice'>): ShownPrice {
  if (v.shopPrice !== null) return { from: 'shop', amount: v.shopPrice }
  if (v.brandPrice) {
    const { amount, source, readOn } = v.brandPrice
    return { from: 'brand', amount, source, readOn }
  }
  if (v.sellerPrice) {
    const { amount, seller, readOn } = v.sellerPrice
    return { from: 'seller', amount, source: seller.replace(/ \(marketplace\)$/, ''), readOn }
  }
  return { from: 'ask' }
}

/** With no price there is nothing to work an EMI out from. */
export function canWorkOutEmi(v: Pick<Variant, 'shopPrice' | 'brandPrice' | 'sellerPrice'>): boolean {
  return priceToShow(v).from !== 'ask'
}

/** The variant with the lowest shown price, or null when none has a price. */
export function lowestPriced<V extends Pick<Variant, 'shopPrice' | 'brandPrice' | 'sellerPrice'>>(variants: V[]): V | null {
  const amount = (v: V) => {
    const price = priceToShow(v)
    return price.from === 'ask' ? Infinity : price.amount
  }
  return variants.filter(canWorkOutEmi).sort((a, b) => amount(a) - amount(b))[0] ?? null
}
