import { priceToShow } from './price.ts'
import type { Catalog, Offer, Product, Variant } from './schema.ts'

export const addDays = (day: string, days: number) => new Date(Date.parse(day.slice(0, 10)) + days * 86_400_000).toISOString().slice(0, 10)
type Row = { product: Product; variant: Variant }

/** The lists staff look through. Hidden products are left out. */
export function staffLists(c: Catalog, today: string) {
  const products = new Map(c.products.filter((p) => p.active).map((p) => [p.id, p]))
  const rows: Row[] = c.variants.flatMap((variant) => {
    const product = products.get(variant.productId)
    return product ? [{ product, variant }] : []
  })
  const byEnd = (a: Offer, b: Offer) => a.end!.localeCompare(b.end!)
  return {
    endingSoon: c.offers.filter((o) => o.end !== null && o.end >= today && o.end <= addDays(today, 7)).sort(byEnd),
    ended: c.offers.filter((o) => o.end !== null && o.end < today).sort(byEnd),
    notUpdated: rows.filter(({ variant: v }) => priceToShow(v).from !== 'ask' && v.updatedAt.slice(0, 10) < addDays(today, -30)),
    // Only where customers see the brand's price. A month with no day counts from its first day.
    oldBrandPrice: rows.filter(({ variant: v }) => priceToShow(v).from === 'brand' && (v.brandPrice!.readOn.length === 7 ? `${v.brandPrice!.readOn}-01` : v.brandPrice!.readOn) < addDays(today, -7)),
    noPrice: rows.filter(({ variant: v }) => priceToShow(v).from === 'ask'),
  }
}
export type ListName = keyof ReturnType<typeof staffLists>
