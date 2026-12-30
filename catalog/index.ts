// The full list, for staff and the server. Never import this from src/.
import { catalogSchema, type Catalog } from '../lib/schema.ts'
import { iphone } from './iphone.ts'
import { sample } from './sample.ts'
import { samsung } from './samsung.ts'
import { slides } from './slides.ts'

// Samsung accessories will be another source here, with the same three lists.
const sources = [iphone, samsung, sample]

export const catalog: Catalog = catalogSchema.parse({
  ...sample,
  products: sources.flatMap((s) => s.products),
  variants: sources.flatMap((s) => s.variants),
  offers: sources.flatMap((s) => s.offers),
  slides: [...slides, ...sample.slides],
})
