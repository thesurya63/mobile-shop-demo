import { workOutEmi, type Amounts } from './emi.ts'
import { isInsideDates, liveOffers } from './offers.ts'
import { lowestPriced, priceToShow } from './price.ts'
import type { PublicCatalog } from './schema.ts'

type Row<K extends 'slides' | 'products' | 'variants' | 'offers'> = PublicCatalog[K][number]
export type LiveSlide = {
  slide: Row<'slides'>
  product: Row<'products'> | null
  variant: Row<'variants'> | null
  emi: { offer: Row<'offers'>; price: Exclude<ReturnType<typeof priceToShow>, { from: 'ask' }>; amounts: Amounts } | null
}

/** The slides customers may see today, in order. One whose link is missing or has ended is left out. */
export function liveSlides(catalog: PublicCatalog, today: string): LiveSlide[] {
  return catalog.slides
    .filter((s) => s.active && isInsideDates(s, today))
    .sort((a, b) => a.order - b.order)
    .flatMap((slide): LiveSlide[] => {
      const { link } = slide
      if (link.to === 'type') return catalog.products.some((p) => p.active && p.type === link.type) ? [{ slide, product: null, variant: null, emi: null }] : []

      const product = catalog.products.find((p) => p.active && p.id === (link.to === 'offer' ? link.productId : link.id))
      if (!product) return []
      const variant = lowestPriced(catalog.variants.filter((v) => v.productId === product.id)) ?? null
      if (link.to === 'product') return [{ slide, product, variant, emi: null }]

      // The words say "no interest", so the offer must be live here today, with 0 interest and a known price.
      const offer = variant && liveOffers(catalog, variant.id, today).find((o) => o.id === link.id)
      const price = variant && priceToShow(variant)
      if (!offer?.months || offer.yearlyRatePercent !== 0 || !price || price.from === 'ask') return []
      const amounts = workOutEmi(price.amount, offer)
      return amounts.interest === 0 ? [{ slide, product, variant, emi: { offer, price, amounts } }] : []
    })
}

/** A clip plays only on a connection known to be fast, with no data saver. Not known counts as slow. */
export const mayLoadClip = (connection?: { saveData?: boolean; effectiveType?: string }) =>
  connection !== undefined && !connection.saveData && connection.effectiveType === '4g'

/** The most a slide's files may weigh, in bytes. */
export const MOST_PICTURE = 120_000
export const MOST_CLIP = 1_500_000
