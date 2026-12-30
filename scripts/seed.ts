// Puts the first data into the local database. It never touches a database that already has data.
import { catalog } from '../catalog/index.ts'
import { shop } from '../catalog/shop.ts'
import { toRecords } from '../lib/records.ts'
import type { Catalog } from '../lib/schema.ts'
import { load, store, version } from '../worker/store.ts'
import { staffSecret, withDatabase } from './local.ts'

export const real: Catalog = {
  ...catalog,
  shop,
  products: catalog.products.filter((p) => !p.sample),
  variants: catalog.variants.filter((v) => !v.id.startsWith('sample-')),
  fits: catalog.fits.filter((f) => !f.itemId.startsWith('sample-')),
  plans: catalog.plans.filter((p) => !p.productId.startsWith('sample-')),
  offers: catalog.offers.filter((o) => !o.sample),
  slides: catalog.slides.filter((s) => !s.sample),
}

export async function seed(db: D1Database, data: Catalog) {
  if (await version(db)) return false
  return store(db, 0, toRecords(data).map((r) => ({ ...r, before: null })), { who: 'Setup', what: 'start' })
}

if (import.meta.main) {
  staffSecret()
  await withDatabase('.wrangler/state', async (db) => {
    const added = await seed(db, real)
    const { catalog: now } = await load(db)
    console.log(`Local database: ${now.products.length} products, ${now.offers.length} offers, ${now.slides.length} slides${added ? ' (first data added)' : ''}`)
  })
}
