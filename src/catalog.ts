import { MOST_RATE } from '../lib/emi.ts'
import type { Choice } from '../lib/quote.ts'
import type { Product, PublicCatalog } from '../lib/schema.ts'
import { toLinkOptions } from '../lib/options.ts'
import { withParams } from './router.tsx'

export type PublicVariant = PublicCatalog['variants'][number]
export type PublicOffer = PublicCatalog['offers'][number]

/** Filled by loadCatalog before the customer pages are drawn. The staff pages do not use it. */
export let catalog: PublicCatalog
const byProduct = new Map<string, PublicVariant[]>()

export async function loadCatalog() {
  const answer = await fetch('/api/catalog')
  if (!answer.ok) throw new Error(`The product list answered ${answer.status}`)
  catalog = (await answer.json()) as PublicCatalog
  for (const v of catalog.variants) byProduct.set(v.productId, [...(byProduct.get(v.productId) ?? []), v])
}

export const variantsOf = (productId: string): PublicVariant[] => byProduct.get(productId) ?? []

/** The address of a product with its chosen options and add-ons. */
export function productLink(product: Product, variant?: PublicVariant, fits: string[] = []): string {
  const params = new URLSearchParams(variant ? toLinkOptions(variant) : [])
  if (fits.length) params.set('fits', fits.join('.'))
  return withParams(`/p/${product.id}`, params)
}

/** Opens a product with a way to pay already chosen. The product page reads it back with "linkedPay". */
export function statementLink(product: Product, variant: PublicVariant, choice: Choice | null): string {
  const [path, rest] = productLink(product, variant, choice?.items.map((i) => i.id)).split('?')
  const params = new URLSearchParams(rest)
  if (choice?.offer) params.set('offer', choice.offer)
  if (choice?.custom) params.set('down', String(choice.custom.down))
  if (choice?.custom?.rate !== undefined) params.set('rate', String(choice.custom.rate))
  const months = choice?.custom?.months ?? choice?.estimateMonths
  if (months) params.set('months', String(months))
  return withParams(path!, params)
}
/** Whole numbers, and a rate such as 13.5. Anything else in a link is left out. */
export function linkedPay(params: URLSearchParams): { down: number | null; months: number | null; rate: number | undefined } {
  const read = (name: string, most: number) => {
    const value = params.get(name) ?? ''
    return /^\d{1,8}$/.test(value) && Number(value) <= most ? Number(value) : null
  }
  const rate = params.get('rate') ?? ''
  return { rate: /^\d{1,2}(\.\d{1,2})?$/.test(rate) && Number(rate) <= MOST_RATE ? Number(rate) : undefined, down: read('down', 99_999_999), months: read('months', 120) || null }
}
