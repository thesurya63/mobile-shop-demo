import { z } from 'zod'
import { optionNames, optionsFor, productTypeNames } from './product-types.ts'

const id = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'Use small letters, numbers and dashes')
const words = z.string().trim().min(1)
const rupees = z.int().positive()
const percent = z.number().min(0).max(100)
const day = z.iso.date()
/** The day a price was read. A month alone is allowed when the exact day is not known. */
const readOn = z.union([day, z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/)])
const updatedAt = z.union([day, z.iso.datetime({ offset: true })])
const link = z.url({ protocol: /^https$/ })
const uniqueIds = z.array(id).min(1).refine((ids) => new Set(ids).size === ids.length, 'An id is repeated')

export const brandSchema = z.enum(['Apple', 'Samsung'])
export const productTypeSchema = z.enum(productTypeNames)

export const productSchema = z.strictObject({
  id,
  brand: brandSchema,
  type: productTypeSchema,
  family: words,
  name: words,
  photo: words.nullable(),
  /** For an accessory: the shop says its price may go on the phone's loan. */
  canJoinLoan: z.boolean().optional(),
  sample: z.boolean(),
  active: z.boolean(),
})

export const variantSchema = z.strictObject({
  id,
  productId: id,
  options: z.array(z.strictObject({ name: z.enum(optionNames), value: words })),
  shopPrice: rupees.nullable(),
  brandPrice: z
    .strictObject({ amount: rupees, mrp: rupees.nullable(), source: words, readOn, link: link.nullable() })
    .nullable(),
  sellerPrice: z
    .strictObject({
      amount: rupees,
      mrp: rupees.nullable(),
      seller: words,
      condition: words,
      stock: words,
      link,
      readOn,
    })
    .nullable(),
  stock: z.enum(['in', 'low', 'out', 'unknown']),
  updatedAt,
  /** For staff only. Never sent to the browser. */
  staffNote: words.nullable(),
})

/** An accessory or protection plan, and one product it works with. */
export const fitSchema = z.strictObject({ itemId: id, productId: id })

export const planSchema = z.strictObject({
  productId: id,
  billing: z.enum(['once', 'monthly', 'yearly']),
  monthsCovered: z.int().positive(),
  daysAfterPurchase: z.int().nonnegative(),
  canJoinLoan: z.boolean().default(false),
})

export const offerSchema = z
  .strictObject({
    id,
    label: words,
    appliesTo: z.discriminatedUnion('by', [
      z.strictObject({ by: z.literal('variants'), ids: uniqueIds }),
      z.strictObject({ by: z.literal('products'), ids: uniqueIds }),
      z.strictObject({ by: z.literal('family'), brand: brandSchema, family: words }),
      z.strictObject({ by: z.literal('types'), brand: brandSchema, types: z.array(productTypeSchema).min(1) }),
    ]),
    kind: z.enum(['loan', 'card_emi', 'full_payment_cashback', 'exchange_bonus', 'discount']),
    /** Lenders or banks. Empty when not named. */
    lenders: z.array(words),
    downPaymentPercent: percent.nullable(),
    months: z.int().positive().nullable(),
    /** Null means nobody has told us the rate. It does not mean interest free. */
    yearlyRatePercent: percent.nullable(),
    fee: z.int().nonnegative().nullable(),
    payAtEndPercent: percent.nullable(),
    minPercentOnCard: percent.nullable(),
    cashback: rupees.nullable(),
    /** Such as "about 90 days after buying". Null: ask the shop. */
    cashbackPaidWhen: words.nullable().default(null),
    discount: rupees.nullable(),
    /** Only the highest step reached applies. Steps are never added together. */
    exchangeSteps: z.array(z.strictObject({ oldPhoneWorthAtLeast: rupees, bonus: rupees })),
    start: day.nullable(),
    end: day.nullable(),
    where: z.enum(['this_shop', 'brand_site_only', 'not_known']),
    okToTell: z.boolean().default(false),
    /** A customer may take only one offer from the same group. */
    eitherOrGroup: id.nullable(),
    note: words.nullable(),
    /** For staff only. Never sent to the browser. */
    toBeConfirmed: z.array(words),
    sample: z.boolean(),
  })
  .refine((o) => !o.start || !o.end || o.start <= o.end, 'The offer ends before it starts')
  .refine((o) => (o.kind === 'exchange_bonus') || o.exchangeSteps.length === 0, 'Only an exchange bonus has steps')
  .refine(
    (o) => o.exchangeSteps.every((s, i, all) => i === 0 || s.oldPhoneWorthAtLeast > all[i - 1]!.oldPhoneWorthAtLeast),
    'Exchange steps must go up',
  )

const inLanguages = z.strictObject({ en: words, te: words, hi: words.optional() })

export const slideSchema = z.strictObject({
  id,
  order: z.int().nonnegative(),
  words: inLanguages,
  button: inLanguages,
  /** Languages a speaker has still to read. For staff only. Never sent to the browser. */
  toBeChecked: z.array(z.enum(['te', 'hi'])),
  /** Used until the shop gives a picture. */
  drawing: z.enum(['phone', 'phones', 'accessories', 'phone-side']),
  /** A compressed picture under 120 KB. */
  picture: words.nullable(),
  /** A silent clip under 1.5 MB. The picture or drawing shows until it plays, or instead of it. */
  clip: words.nullable(),
  /** While the owner tests, the slide has a SAMPLE mark. */
  testing: z.boolean(),
  link: z.discriminatedUnion('to', [
    z.strictObject({ to: z.literal('product'), id }),
    /** Opens the product with this offer chosen, and shows its monthly amount. */
    z.strictObject({ to: z.literal('offer'), id, productId: id }),
    z.strictObject({ to: z.literal('type'), type: productTypeSchema }),
  ]),
  start: day,
  end: day.nullable(),
  sample: z.boolean(),
  active: z.boolean(),
})

export const shopSchema = z.strictObject({
  name: words,
  /** Null when the shop has not told us yet: customers read "Ask the shop". */
  address: words.nullable(),
  phone: words,
  /** With + and the country code, such as +91 for India. */
  whatsapp: z.string().regex(/^\+[1-9][\d ]{7,18}$/, 'Start with + and the country code, such as +91').nullable(),
  timings: words.nullable(),
  updatedAt,
  sample: z.boolean(),
})

const catalogShape = z.strictObject({
  shop: shopSchema,
  products: z.array(productSchema),
  variants: z.array(variantSchema),
  fits: z.array(fitSchema),
  plans: z.array(planSchema),
  offers: z.array(offerSchema),
  slides: z.array(slideSchema),
})

/** Checks each record, then that the records agree with each other. */
export const catalogSchema = catalogShape.superRefine((c, ctx) => {
  const fail = (message: string) => ctx.addIssue({ code: 'custom', message })
  const index = <T extends { id: string }>(what: string, rows: T[]) => {
    const map = new Map<string, T>()
    for (const row of rows) {
      if (map.has(row.id)) fail(`${what} id repeated: ${row.id}`)
      map.set(row.id, row)
    }
    return map
  }
  const products = index('Product', c.products)
  const variants = index('Variant', c.variants)
  const offers = index('Offer', c.offers)
  index('Slide', c.slides)

  const withVariant = new Set(c.variants.map((v) => v.productId))
  for (const p of c.products) if (!withVariant.has(p.id)) fail(`Product has no variant: ${p.id}`)

  for (const v of c.variants) {
    const product = products.get(v.productId)
    if (!product) {
      fail(`Variant ${v.id} points to a missing product: ${v.productId}`)
      continue
    }
    const seen = new Set<string>()
    for (const o of v.options) {
      if (!optionsFor(product.type).includes(o.name)) fail(`${v.id}: a ${product.type} has no option "${o.name}"`)
      if (seen.has(o.name)) fail(`${v.id}: option "${o.name}" is given twice`)
      seen.add(o.name)
    }
  }

  const canFit = (id: string) => ['accessory', 'protection'].includes(products.get(id)?.type ?? '')
  const pairs = new Set<string>()
  for (const f of c.fits) {
    if (!canFit(f.itemId)) fail(`Only an accessory or protection plan can fit something: ${f.itemId}`)
    if (!products.has(f.productId)) fail(`${f.itemId} fits a missing product: ${f.productId}`)
    if (f.itemId === f.productId) fail(`${f.itemId} cannot fit itself`)
    const pair = `${f.itemId}>${f.productId}`
    if (pairs.has(pair)) fail(`Fit repeated: ${pair}`)
    pairs.add(pair)
  }

  const planned = new Set<string>()
  for (const plan of c.plans) {
    if (products.get(plan.productId)?.type !== 'protection') fail(`Plan details need a protection product: ${plan.productId}`)
    if (planned.has(plan.productId)) fail(`Plan details repeated: ${plan.productId}`)
    planned.add(plan.productId)
  }
  for (const p of c.products) if (p.type === 'protection' && !planned.has(p.id)) fail(`Plan details missing: ${p.id}`)

  for (const o of c.offers) {
    if (o.appliesTo.by !== 'products' && o.appliesTo.by !== 'variants') continue
    for (const target of o.appliesTo.ids) {
      const product = products.get(o.appliesTo.by === 'products' ? target : (variants.get(target)?.productId ?? ''))
      if (!product) fail(`Offer ${o.id} points to something missing: ${target}`)
      else if (product.sample !== o.sample) fail(`Offer ${o.id} mixes sample and real data: ${target}`)
    }
  }
  for (const s of c.slides) {
    const { link } = s
    if (link.to === 'type') continue
    if (!products.has(link.to === 'offer' ? link.productId : link.id) || (link.to === 'offer' && !offers.has(link.id))) fail(`Slide ${s.id} links to something missing`)
  }
})

export type Product = z.infer<typeof productSchema>
export type Variant = z.infer<typeof variantSchema>
export type Fit = z.infer<typeof fitSchema>
export type Plan = z.infer<typeof planSchema>
export type Offer = z.infer<typeof offerSchema>
export type Slide = z.infer<typeof slideSchema>
export type Shop = z.infer<typeof shopSchema>
export type Catalog = z.infer<typeof catalogSchema>
/** What may be typed in: fields with a default can be left out. */
export type CatalogInput = z.input<typeof catalogSchema>

/** What customers' browsers receive: the staff-only fields are gone. */
export type PublicCatalog = Omit<Catalog, 'variants' | 'offers' | 'slides'> & {
  variants: Omit<Variant, 'staffNote'>[]
  offers: Omit<Offer, 'toBeConfirmed'>[]
  slides: Omit<Slide, 'toBeChecked'>[]
}
