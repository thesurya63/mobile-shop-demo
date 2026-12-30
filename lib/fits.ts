import type { Product, PublicCatalog } from './schema.ts'

const pick = (catalog: PublicCatalog, ids: Set<string>): Product[] =>
  catalog.products.filter((p) => p.active && ids.has(p.id))

/** The accessories and protection plans that work with a product. */
export function whatFits(catalog: PublicCatalog, productId: string): Product[] {
  return pick(catalog, new Set(catalog.fits.filter((f) => f.productId === productId).map((f) => f.itemId)))
}

/** The products an accessory or protection plan works with. */
export function worksWith(catalog: PublicCatalog, itemId: string): Product[] {
  return pick(catalog, new Set(catalog.fits.filter((f) => f.itemId === itemId).map((f) => f.productId)))
}
