import { appliesTo } from '../../lib/offers.ts'
import { lowestPriced, priceToShow } from '../../lib/price.ts'
import type { Catalog, Offer, Slide } from '../../lib/schema.ts'
import { liveSlides, MOST_PICTURE, type LiveSlide } from '../../lib/slides.ts'
import type { StaffText } from '../../text/index.ts'

export type BannerWords = StaffText['banner']

const productOf = (c: Catalog, { link }: Slide) => (link.to === 'type' ? undefined : c.products.find((p) => p.id === (link.to === 'offer' ? link.productId : link.id)))

/** Null when customers can see it today. */
export function whyNotSeen(c: Catalog, slide: Slide, today: string): keyof BannerWords['why'] | null {
  if (liveSlides({ ...c, slides: [slide] }, today).length) return null
  if (!slide.active) return 'hidden'
  if (slide.end !== null && slide.end < today) return 'ended'
  if (slide.start > today) return 'notStarted'
  if (slide.link.to === 'type') return 'noType'
  const product = productOf(c, slide)
  if (!product?.active) return 'noProduct'
  return lowestPriced(c.variants.filter((v) => v.productId === product.id)) ? 'offer' : 'noPrice'
}

/** The slide as customers would see it, even while it is hidden or its link is not ready. */
export function forPreview(c: Catalog, slide: Slide, today: string): LiveSlide {
  const [live] = liveSlides({ ...c, slides: [{ ...slide, active: true, start: today, end: null }] }, today)
  if (live) return live
  const product = productOf(c, slide)
  if (product) return { slide, product, variant: lowestPriced(c.variants.filter((v) => v.productId === product.id)), emi: null }
  return { slide: { ...slide, link: { to: 'type', type: 'phone' } }, product: null, variant: null, emi: null }
}

/** The products this offer can show an EMI for. A slide always uses the lowest priced model. */
export const productsFor = (c: Catalog, offer: Offer) =>
  c.products.filter((p) => {
    const variant = p.active && lowestPriced(c.variants.filter((v) => v.productId === p.id))
    return variant && priceToShow(variant).from !== 'ask' && appliesTo(offer, p, variant.id)
  })

const toFile = (canvas: HTMLCanvasElement, type: string, quality: number) => new Promise<Blob | null>((done) => canvas.toBlob(done, type, quality))

/** Makes a picture small enough to send. Null when it cannot be read. */
export async function shrinkPicture(file: Blob): Promise<Blob | null> {
  let image: ImageBitmap
  try {
    image = await createImageBitmap(file)
  } catch {
    return null
  }
  const canvas = document.createElement('canvas')
  const pen = canvas.getContext('2d')
  if (!pen) return null
  try {
    for (const most of [1600, 1280, 1000, 760]) {
      const scale = Math.min(1, most / image.width, most / image.height)
      canvas.width = Math.max(1, Math.round(image.width * scale))
      canvas.height = Math.max(1, Math.round(image.height * scale))
      // See-through parts become the banner's own dark colour.
      pen.fillStyle = '#111111'
      pen.fillRect(0, 0, canvas.width, canvas.height)
      pen.drawImage(image, 0, 0, canvas.width, canvas.height)
      for (const quality of [0.85, 0.7, 0.55]) {
        let small = await toFile(canvas, 'image/webp', quality)
        // Some browsers cannot make WebP and give a PNG instead.
        if (small?.type !== 'image/webp') small = await toFile(canvas, 'image/jpeg', quality)
        if (small && small.size < MOST_PICTURE) return small
      }
    }
    return null
  } finally {
    image.close()
  }
}
