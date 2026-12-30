// Turns data/iphone-offers.json into products, variants and offers.
// okToTell comes from the file: only offers cleared for customers are shown.
import source from '../data/iphone-offers.json' with { type: 'json' }
import type { Offer, Product, Variant } from '../lib/schema.ts'
import { slug } from '../lib/slug.ts'

/** The file says only "December 2026", so no exact day is claimed. */
const PRICE_READ = '2026-12'
const FILE_DATE = '2026-12-25'

const family = (model: string) => model.replace(/ Max$/, '').replace(/(\d)e$/, '$1')

const products: Product[] = source.phones.map((p) => ({
  id: slug(p.model),
  brand: 'Apple',
  type: 'phone',
  family: family(p.model),
  name: p.model,
  photo: null,
  sample: false,
  active: true,
}))

const variants: Variant[] = source.phones.map((p) => ({
  id: slug(`${p.model} ${p.storage}`),
  productId: slug(p.model),
  options: [{ name: 'storage', value: p.storage }],
  shopPrice: p.shopPrice,
  brandPrice:
    p.applePrice === null
      ? null
      : { amount: p.applePrice, mrp: null, source: 'Apple India', readOn: PRICE_READ, link: null },
  sellerPrice: null,
  stock: 'unknown',
  updatedAt: FILE_DATE,
  staffNote: p.applePrice === null ? 'Ask the owner for the price.' : null,
}))

type SourceOffer = (typeof source.offers)[number]

function toOffers(o: SourceOffer): Offer[] {
  const base: Offer = {
    id: o.id,
    label: o.label,
    appliesTo: { by: 'products', ids: (o.phones ?? []).map(slug) },
    kind: 'loan',
    lenders: [],
    downPaymentPercent: null,
    months: o.months ?? null,
    yearlyRatePercent: null,
    fee: null,
    payAtEndPercent: null,
    minPercentOnCard: null,
    cashback: null,
    cashbackPaidWhen: null,
    discount: null,
    exchangeSteps: [],
    start: o.start,
    end: o.end,
    where: o.where === 'this_shop' ? 'this_shop' : 'not_known',
    okToTell: o.okToTell,
    eitherOrGroup: null,
    note: o.note ?? null,
    toBeConfirmed: ['Last date of the offer'],
    sample: false,
  }

  if (o.type === 'bajaj') {
    return [
      {
        ...base,
        lenders: ['Bajaj Finserv'],
        downPaymentPercent: o.downPaymentPercent!,
        yearlyRatePercent: o.yearlyInterestPercent!,
        fee: o.processingFee ?? null,
        toBeConfirmed: [...base.toBeConfirmed, 'Bajaj processing fee'],
      },
    ]
  }

  if (o.type === 'exchange') {
    return o.tiers!.map((tier, i) => ({
      ...base,
      id: `${o.id}-${i + 1}`,
      kind: 'exchange_bonus' as const,
      appliesTo: { by: 'products' as const, ids: tier.phones.map(slug) },
      exchangeSteps: tier.steps,
    }))
  }

  if (o.type !== 'credit_card') throw new Error(`iPhone offer "${o.id}" has a new type: ${o.type}`)

  const card: Offer = { ...base, kind: 'card_emi', lenders: o.cards!, downPaymentPercent: 0, fee: o.bankFee ?? null }
  if (o.payAtEndPercent !== undefined) {
    return [
      {
        ...card,
        payAtEndPercent: o.payAtEndPercent,
        toBeConfirmed: [...base.toBeConfirmed, 'Is there interest or a fee? The offer gives no rate.'],
      },
    ]
  }

  // One card offer gives cashback either on EMI or on full payment, so it becomes two linked offers.
  const emi: Offer = {
    ...card,
    minPercentOnCard: o.minimumPercentOnCard!,
    cashback: o.cashbackOnEmi!,
    eitherOrGroup: o.id,
    toBeConfirmed: [
      ...base.toBeConfirmed,
      ...(o.id === 'card-emi-5000'
        ? ["Cashback on iPhone 18 Pro, 18 Pro Max and Duo: the shop's list says 5000, ICICI Bank's page said 7000"]
        : []),
    ],
  }
  return [
    emi,
    {
      ...emi,
      id: `${o.id}-full`,
      label: 'Cashback on full card payment',
      kind: 'full_payment_cashback',
      downPaymentPercent: null,
      months: null,
      cashback: o.cashbackOnFullCardPayment!,
      note: null,
      toBeConfirmed: base.toBeConfirmed,
    },
  ]
}

export const iphone = { products, variants, offers: source.offers.flatMap(toOffers) }
