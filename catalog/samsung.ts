// Turns data/samsung-india-prices.json into products, variants and offers.
// Every offer here stays switched off until the shop owner confirms it.
import source from '../data/samsung-india-prices.json' with { type: 'json' }
import { productTypeNames } from '../lib/product-types.ts'
import type { Offer, Product, Variant } from '../lib/schema.ts'
import { slug } from '../lib/slug.ts'

/** Galaxy A, M and F phones are kept out of this shop's list. */
export function isLeftOut(model: string): boolean {
  return /^galaxy [amf]\d/i.test(model.trim())
}

const rows = source.variants.filter((v) => !isLeftOut(v.model))
const askReasons = new Map(source.priceNeededFromShop.map((p) => [p.model, p.reason]))

const family = (model: string) => model.replace(/(\+| Ultra| FE)$/, '')

const products: Product[] = [...new Set(rows.map((v) => v.model))].map((model) => ({
  id: slug(model),
  brand: 'Samsung',
  type: 'phone',
  family: family(model),
  name: model,
  photo: null,
  sample: false,
  active: true,
}))

const variants: Variant[] = rows.map((v) => ({
  id: slug(`${v.model} ${v.storage ?? ''}`),
  productId: slug(v.model),
  options: v.storage ? [{ name: 'storage', value: v.storage }] : [],
  shopPrice: v.shopPrice,
  brandPrice:
    v.samsungPrice === null
      ? null
      : { amount: v.samsungPrice, mrp: v.samsungMrp, source: 'Samsung India', readOn: v.dateRead, link: v.link },
  sellerPrice: v.sellerPrice && {
    amount: v.sellerPrice.price,
    mrp: v.sellerPrice.mrp,
    seller: v.sellerPrice.seller,
    condition: v.sellerPrice.condition,
    stock: v.sellerPrice.stock,
    link: v.sellerPrice.link,
    readOn: v.sellerPrice.dateRead,
  },
  stock: 'unknown',
  updatedAt: v.dateRead,
  staffNote: [`Samsung India: ${v.status}.`, askReasons.get(v.model)].filter(Boolean).join(' '),
}))

type SourceOffer = (typeof source.offers)[number]
type Terms = Partial<Pick<Offer, 'kind' | 'lenders' | 'months' | 'eitherOrGroup' | 'label'>>
type Part = { suffix?: string; money?: 'cashback' | 'discount' } & Terms & Pick<Offer, 'kind'>

const s26fe = 's26fe-choose-one'
/** How each offer in the file maps to our kinds. The file's own words stay in the note. */
const parts: Record<string, Part[]> = {
  's26-full-card': [{ kind: 'discount', money: 'discount' }],
  's26-hdfc-emi': [{ kind: 'discount', money: 'discount', lenders: ['HDFC Bank'] }],
  's26-exchange': [{ kind: 'exchange_bonus' }],
  'first-purchase': [{ kind: 'discount', money: 'discount' }],
  's26-low-cost-emi': [{ kind: 'loan' }],
  's26fe-nbfc-emi': [{ kind: 'loan', eitherOrGroup: s26fe }],
  's26fe-bank': [
    { kind: 'full_payment_cashback', money: 'cashback', label: 'Cashback', eitherOrGroup: s26fe },
    { suffix: 'emi', kind: 'card_emi', months: 12, label: 'No cost bank EMI', eitherOrGroup: s26fe },
  ],
  's26fe-upgrade': [{ kind: 'exchange_bonus', eitherOrGroup: s26fe }],
  'axis-card': [{ kind: 'full_payment_cashback', lenders: ['Axis Bank'] }],
  'finance-plus': [{ kind: 'loan', lenders: ['Samsung Finance+'] }],
}

const targets: Record<string, Offer['appliesTo']> = {
  'All Samsung products': { by: 'types', brand: 'Samsung', types: [...productTypeNames] },
  'Galaxy phones': { by: 'types', brand: 'Samsung', types: ['phone'] },
}

function toOffers(o: SourceOffer): Offer[] {
  const mapped = parts[o.id]
  if (!mapped) throw new Error(`Samsung offer "${o.id}" is new. Say what kind it is in catalog/samsung.ts.`)
  const amounts = Object.entries(o.amount ?? {}) as [string, number][]
  const note = [
    `${o.benefit}.`,
    amounts.length ? `Amounts: ${amounts.map(([model, amount]) => `${model} ${amount}`).join(', ')}.` : '',
    `For: ${o.who}.`,
    o.conditions,
    `Where, in the file's words: ${o.where}.`,
    `Read ${o.dateRead}: ${o.link}`,
  ].filter(Boolean).join(' ')

  return mapped.flatMap(({ suffix, money, ...terms }) => {
    // One record holds one amount, so models with different amounts become separate offers.
    const groups = new Map<number | null, string[]>()
    if (money && amounts.length) {
      for (const [model, amount] of amounts) groups.set(amount, [...(groups.get(amount) ?? []), model])
    } else groups.set(null, o.appliesTo)

    return [...groups].map(([amount, models]): Offer => ({
      id: [o.id, suffix, groups.size > 1 ? amount : null].filter(Boolean).join('-'),
      label: o.benefit,
      appliesTo: targets[models[0]!] ?? { by: 'products', ids: models.map(slug) },
      lenders: [],
      downPaymentPercent: null,
      months: null,
      yearlyRatePercent: null,
      fee: null,
      payAtEndPercent: null,
      minPercentOnCard: null,
      cashback: money === 'cashback' ? amount : null,
      cashbackPaidWhen: null,
      discount: money === 'discount' ? amount : null,
      exchangeSteps: [],
      start: o.start,
      end: o.end,
      where: o.where === 'samsung_online_only' ? 'brand_site_only' : 'not_known',
      okToTell: false,
      eitherOrGroup: null,
      note,
      toBeConfirmed: ['Does this offer work at this shop?'],
      sample: false,
      ...terms,
    }))
  })
}

export const samsung = { products, variants, offers: source.offers.flatMap(toOffers) }

/** What Bajaj's website lists. For staff only: it is not an offer at this shop. */
export const bajajListings = source.bajajListings
