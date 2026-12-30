import { isLive } from './offers.ts'
import type { Catalog, PublicCatalog } from './schema.ts'

/** Leaves out everything customers must not receive, so it never reaches the browser at all.
    Samples are kept only for the tests. */
export function publicCatalog(catalog: Catalog, today: string, withSamples = false): PublicCatalog {
  const wanted = (row: { sample: boolean }) => withSamples || !row.sample
  const products = catalog.products.filter((p) => p.active && wanted(p))
  const productIds = new Set(products.map((p) => p.id))
  // Offers that start later are kept: the browser checks the dates again each day.
  const offers = catalog.offers
    .filter((o) => wanted(o) && o.start !== null && isLive(o, o.start > today ? o.start : today))
    .map(({ toBeConfirmed: _, ...offer }) => offer)
  const offerIds = new Set(offers.map((o) => o.id))
  return {
    shop: catalog.shop,
    products,
    variants: catalog.variants.filter((v) => productIds.has(v.productId)).map(({ staffNote: _, ...variant }) => variant),
    fits: catalog.fits.filter((f) => productIds.has(f.itemId) && productIds.has(f.productId)),
    plans: catalog.plans.filter((p) => productIds.has(p.productId)),
    offers,
    slides: catalog.slides
      .filter(({ active, link, ...s }) => {
        if (!active || !wanted(s)) return false
        if (link.to === 'offer') return offerIds.has(link.id) && productIds.has(link.productId)
        // A slide for a type with nothing listed would lead to an empty page.
        if (link.to === 'type') return products.some((p) => p.type === link.type)
        return productIds.has(link.id)
      })
      .map(({ toBeChecked: _, ...slide }) => slide),
  }
}
