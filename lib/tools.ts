// The assistant's five tools. They are its only source of facts, and they use the same functions as the pages.
import { z } from 'zod'
import { en } from '../text/en.ts'
import { canCustomise, ESTIMATE_MONTHS, nearestOffer, percentOf } from './emi.ts'
import { whatFits, worksWith } from './fits.ts'
import { date, rupees } from './format.ts'
import { liveOffers } from './offers.ts'
import { priceToShow } from './price.ts'
import { productTypeNames, type ProductType } from './product-types.ts'
import { onlyEstimate, workOutQuote, type Choice } from './quote.ts'
import type { Product, PublicCatalog } from './schema.ts'
import { search } from './search.ts'

/** What the card under an answer opens. The browser works its amounts out again with the same file. */
export type Card = { variant: string; choice: Choice | null }
type Result = { data: Record<string, unknown>; cards: Card[] }
type AnyVariant = PublicCatalog['variants'][number]
type AnyOffer = PublicCatalog['offers'][number]

const MOST_FOUND = 8
const ASK = 'ask the shop'
const problem = (text: string): Result => ({ data: { problem: text }, cards: [] })

const inputs = {
  find_product: z.strictObject({ words: z.string().max(100), brand: z.enum(['Apple', 'Samsung', 'any']), type: z.enum([...productTypeNames, 'any']) }),
  live_offers: z.strictObject({ variant_id: z.string().max(120) }),
  work_out_emi: z.strictObject({
    variant_id: z.string().max(120),
    offer_id: z.string().max(120).nullable(),
    months: z.int().min(1).max(120).nullable(),
    down_payment: z.int().min(0).nullable(),
    add_item_ids: z.array(z.string().max(120)).max(10),
  }),
  what_fits: z.strictObject({ product_id: z.string().max(120) }),
  shop_details: z.strictObject({}),
}
export type ToolName = keyof typeof inputs

const text = (description: string) => ({ type: 'string', description })
const orNull = (type: string, description: string) => ({ type: [type, 'null'], description })
const tool = (name: ToolName, description: string, properties: Record<string, unknown>) => ({
  name,
  description,
  strict: true,
  input_schema: { type: 'object' as const, properties, required: Object.keys(properties), additionalProperties: false },
})

/** In a fixed order, because the start of each request is kept ready at Claude and must not change. */
export const tools = [
  tool('find_product', 'Finds products this shop lists, with their options, prices and stock. Call it first whenever a product is named or asked about, and to see what the shop has of one type or brand. Gives the ids the other tools need.', {
    words: text('The model name and options in English letters, such as "iPhone 17 256 GB" or "Galaxy S25". Write Telugu names in English letters. Empty when only the brand or type matters.'),
    brand: { type: 'string', enum: ['Apple', 'Samsung', 'any'] },
    type: { type: 'string', enum: [...productTypeNames, 'any'], description: 'audio is earphones and headphones. accessory is cases, chargers and straps. protection is protection plans, insurance and extra warranty.' },
  }),
  tool('live_offers', 'The offers that work today at this shop for one product option: monthly plans, card offers, cashback and extra money for an old phone. Call it for any question about offers, discounts, cashback, exchange or interest.', {
    variant_id: text('From find_product'),
  }),
  tool('work_out_emi', "Works out the monthly amount, interest, fee and total. Call it for every question about EMI, monthly amounts, down payment or total cost. Never work these out yourself.", {
    variant_id: text('From find_product'),
    offer_id: orNull('string', 'From live_offers, when the customer wants that offer. Otherwise null, and the best match is used.'),
    months: orNull('integer', 'How many months the customer asked for, or null'),
    down_payment: orNull('integer', 'Rupees the customer wants to pay first, or null'),
    add_item_ids: { type: 'array', items: { type: 'string' }, description: 'Ids from what_fits that the customer wants with it. Usually empty.' },
  }),
  tool('what_fits', 'The accessories and protection plans that fit a product, or the products an accessory or plan works with, with prices and plan details.', {
    product_id: text('The product id from find_product, not the variant id'),
  }),
  tool('shop_details', "The shop's name, address and opening times. Call it for any question about the shop itself.", {}),
]

const optionsOf = (v: AnyVariant) => v.options.map((o) => o.value).join(', ')
/** Never calls another seller's price the shop's. */
function priceOf(v: AnyVariant) {
  const shown = priceToShow(v)
  if (shown.from === 'ask') return { price: ASK }
  if (shown.from === 'shop') return { price: rupees(shown.amount), price_is: "the shop's own price" }
  return { price: rupees(shown.amount), price_is: `${shown.source} price read ${shown.readOn.length === 10 ? 'on' : 'in'} ${date(shown.readOn, en)}, not the shop's price. Ask the shop for its price.` }
}
/** A plan's price is said with how often it is paid, or a monthly price would sound like the whole one. */
function planPrice(c: PublicCatalog, v: AnyVariant) {
  const said = priceOf(v)
  const billing = c.plans.find((p) => p.productId === v.productId)?.billing
  return billing && said.price !== ASK ? { ...said, price: `${said.price} ${{ monthly: 'each month', yearly: 'each year', once: 'once' }[billing]}` } : said
}
const sample = (p: Pick<Product, 'sample'>) => (p.sample ? { sample: 'This is sample data, not a real product' } : {})

const rateOf = (percent: number) => (percent === 0 ? '0% a year, zero interest' : `${percent}% a year`)

function describe(o: AnyOffer) {
  const loan = o.kind === 'loan' || o.kind === 'card_emi'
  return {
    offer_id: o.id,
    name: o.label,
    way: { loan: 'monthly, with a lender', card_emi: 'monthly, on a credit card', full_payment_cashback: 'pay in full by card', discount: 'discount', exchange_bonus: 'extra money for an old phone' }[o.kind],
    ...(o.lenders.length ? { with: o.lenders.join(', ') } : {}),
    ...(o.downPaymentPercent !== null ? { down_payment: `${o.downPaymentPercent}% of the price` } : {}),
    ...(o.months !== null ? { months: `${o.months} months` } : {}),
    ...(o.payAtEndPercent !== null ? { pay_at_end: `${o.payAtEndPercent}% of the price` } : {}),
    ...(loan ? { interest: o.yearlyRatePercent === null ? `Not known, ${ASK}. Never say it is free.` : rateOf(o.yearlyRatePercent), fee: o.fee === null ? `A fee may apply, ${ASK}` : rupees(o.fee) } : {}),
    ...(o.minPercentOnCard !== null ? { on_the_card: `At least ${o.minPercentOnCard}% of the price` } : {}),
    ...(o.cashback !== null ? { cashback: `${rupees(o.cashback)}, paid separately ${o.cashbackPaidWhen ?? `(${ASK} when)`}. It does not lower the price or the EMI.` } : {}),
    ...(o.discount !== null ? { discount: rupees(o.discount) } : {}),
    ...(o.exchangeSteps.length ? { steps: o.exchangeSteps.map((s) => `Old phone worth ${rupees(s.oldPhoneWorthAtLeast)} or more: ${rupees(s.bonus)} extra`), only: 'One bonus applies, the highest step reached' } : {}),
    ...(o.eitherOrGroup !== null && o.cashback !== null ? { either_or: 'Only one cashback applies: on EMI or on full payment, not both' } : {}),
    last_date: o.end === null ? 'Ask the shop for the last date' : date(o.end, en),
  }
}

function findProduct(c: PublicCatalog, input: z.infer<typeof inputs.find_product>): Result {
  const query = { ...(input.brand === 'any' ? {} : { brand: input.brand }), ...(input.type === 'any' ? {} : { type: input.type as ProductType }) }
  // "512" alone is a storage size.
  const words = input.words.replace(/\b(64|128|256|512)\b(?!\s*(?:gb|tb|mm))/gi, '$1 GB')
  let found = search(c, { text: words, ...query })
  const noSize = words.replace(/\d+\s*(?:gb|tb|mm)\b/gi, '')
  const otherSize = found.length === 0 && noSize !== words && noSize.trim() !== ''
  if (otherSize) found = search(c, { text: noSize, ...query })
  if (found.length === 0) return { data: { found: 'nothing', note: 'The shop does not list this. Try once more with only the model name if you used other words. Otherwise say you don\'t have it and to ask the shop, or ask which product they mean.' }, cards: [] }
  return {
    data: {
      ...(otherSize ? { size: 'The size asked for is not listed. These are the ones listed.' } : {}),
      products: found.slice(0, MOST_FOUND).map(({ product: p, variantIds }) => ({
        product_id: p.id,
        name: p.name,
        brand: p.brand,
        type: p.type,
        ...sample(p),
        options: variantIds.map((id) => {
          const v = c.variants.find((x) => x.id === id)!
          return { variant_id: id, ...(v.options.length ? { option: optionsOf(v) } : {}), ...planPrice(c, v), stock: v.stock === 'unknown' ? ASK : en.stock[v.stock] }
        }),
      })),
      ...(found.length > MOST_FOUND ? { more: 'There are more. Ask which model they want.' } : {}),
    },
    cards: found.slice(0, MOST_FOUND).map((f) => ({ variant: f.variantIds[0]!, choice: null })),
  }
}

function workOutEmi(c: PublicCatalog, input: z.infer<typeof inputs.work_out_emi>, today: string): Result {
  const variant = c.variants.find((v) => v.id === input.variant_id)
  const product = c.products.find((p) => p.id === variant?.productId)
  if (!variant || !product) return problem('No such variant_id. Call find_product first.')
  const card: Card = { variant: variant.id, choice: null }
  const shown = priceToShow(variant)
  if (shown.from === 'ask') return { data: { product: product.name, price: ASK, problem: 'There is no price, so no EMI can be worked out. Ask the shop.' }, cards: [card] }
  const price = shown.amount
  if (input.down_payment !== null && input.down_payment > price) return problem('The down payment is more than the price.')

  const live = liveOffers(c, variant.id, today)
  const items = input.add_item_ids.map((id) => ({ id, onLoan: false }))
  const base = { variant: variant.id, exchange: false, items, custom: null, estimateMonths: null, offer: null }
  let choice: Choice
  const notes: string[] = []
  if (product.type === 'protection') {
    choice = base
    notes.push('There is no EMI on a protection plan.')
  } else if (onlyEstimate(product, live)) {
    const months = input.months ?? 12
    if (!ESTIMATE_MONTHS.some((m) => m === months)) return problem(`No offer is listed for this product. An estimate can be made only for ${ESTIMATE_MONTHS.map((m) => `${m} months`).join(', ')}. Ask which one.`)
    choice = { ...base, estimateMonths: months }
    notes.push('Only a simple estimate: the price divided by the months, before interest and fees. It is not an offer. Ask the shop which EMI is possible.')
    if (input.down_payment) notes.push('The down payment is not used in this estimate.')
  } else {
    const order = ['loan', 'card_emi', 'full_payment_cashback', 'discount']
    const place = (o: AnyOffer) => order.indexOf(o.kind) + (o.payAtEndPercent === null ? 0 : 0.5)
    const ways = live.filter((o) => o.kind !== 'exchange_bonus').sort((a, b) => place(a) - place(b))
    // The same first choice as on the product page: the lowest down payment, then the fewest months.
    const loans = ways
      .filter((o) => o.kind === 'loan' && o.months !== null)
      .sort((a, b) => (a.downPaymentPercent ?? 0) - (b.downPaymentPercent ?? 0) || a.months! - b.months!)
    const changeable = loans.filter(canCustomise)
    let offer: AnyOffer | undefined
    let custom: Choice['custom'] = null
    if (input.offer_id !== null) {
      offer = ways.find((o) => o.id === input.offer_id)
      if (!offer) return problem('This offer is not live for this product. Call live_offers.')
    } else if (input.down_payment === null) {
      offer = input.months === null ? (loans[0] ?? ways[0]) : ways.find((o) => o.payAtEndPercent === null && o.months === input.months && o.kind !== 'loan' && loans.length === 0) ?? loans.find((o) => o.months === input.months)
    }
    const other = offer !== undefined && canCustomise(offer) && ((input.months ?? offer.months) !== offer.months || (input.down_payment ?? percentOf(price, offer.downPaymentPercent!)) !== percentOf(price, offer.downPaymentPercent!))
    if (!offer || other) {
      const down = input.down_payment ?? (offer ? percentOf(price, offer.downPaymentPercent!) : 0)
      const months = input.months ?? offer?.months ?? loans[0]?.months ?? 12
      const near = nearestOffer(changeable, price, down, months)
      if (!near) return problem(`Only these are possible: ${ways.filter((o) => o.months !== null).map((o) => `${o.label}, ${o.months} months (offer_id ${o.id})`).join('; ') || ASK}`)
      offer = near.offer
      if (!near.exact) custom = { down, months }
    } else if ((input.months !== null && input.months !== offer.months) || input.down_payment) {
      notes.push('This offer cannot be changed, so it is shown exactly as it is.')
    }
    if (custom) notes.push(`A custom estimate, not an offer. The nearest real offer: ${offer.months} months, ${offer.downPaymentPercent}% down payment, offer_id ${offer.id}.`)
    choice = { ...base, offer: offer.id, custom }
  }

  const quote = workOutQuote(c, choice, today)
  if (!quote) return problem('This cannot be worked out. Check the ids: an added item must be in what_fits.')
  const { amounts: a } = quote
  const offer = live.find((o) => o.id === choice.offer)
  const chosen = offer && !choice.custom ? describe(offer) : null
  return {
    data: {
      product: [product.name, optionsOf(variant)].filter(Boolean).join(', '),
      ...sample(product),
      ...planPrice(c, variant),
      ...(a
        ? {
            down_payment: rupees(a.downPayment),
            ...(a.loan > 0 ? { monthly_emi: `${rupees(a.monthly)} approx.`, months: `${a.months} months` } : { monthly_emi: 'None, all is paid today' }),
            ...(a.payAtEnd > 0 ? { pay_at_end: rupees(a.payAtEnd) } : {}),
            interest: a.interest === null ? `Not known, ${ASK}. Never say it is free.` : a.interest === 0 ? `${rupees(0)}, zero interest` : rupees(a.interest),
            fee: a.fee === null ? `A fee may apply, ${ASK}` : rupees(a.fee),
          }
        : {}),
      ...(quote.discount ? { discount: rupees(quote.discount) } : {}),
      total: `${rupees(quote.total)}${a && (a.interest === null || a.fee === null) ? ', plus any interest and fee' : ''}`,
      ...(quote.items.length ? { with_items: quote.items.map((i) => `${i.name}: ${i.price === null ? ASK : rupees(i.price)}${i.pay === 'monthly' ? ' each month' : ', paid today'}`) } : {}),
      ...(quote.cashback ? { cashback: `${rupees(quote.cashback.amount)}, paid separately. It does not lower the EMI.` } : {}),
      ...(chosen ? { offer: chosen.name, ...('with' in chosen ? { with: chosen.with } : {}), last_date: chosen.last_date } : {}),
      ...(notes.length ? { notes } : {}),
      always: en.estimate,
    },
    cards: [{ variant: variant.id, choice }],
  }
}

function fits(c: PublicCatalog, id: string): Result {
  const product = c.products.find((p) => p.id === id)
  if (!product) return problem('No such product_id. Call find_product first.')
  const variantOf = (p: Product) => c.variants.find((v) => v.productId === p.id)!
  const planOf = (p: Product) => {
    const plan = c.plans.find((x) => x.productId === p.id)
    return plan ? { plan: `${en.billing[plan.billing]}. ${en.covers(plan.monthsCovered)}. ${en.buyWithin(plan.daysAfterPurchase)}.` } : {}
  }
  const row = (p: Product) => ({ product_id: p.id, name: p.name, type: p.type, ...sample(p), ...planPrice(c, variantOf(p)), ...planOf(p) })
  const fitting = whatFits(c, id)
  const works = worksWith(c, id)
  return {
    data: {
      product: product.name,
      ...(product.type === 'protection' ? planPrice(c, variantOf(product)) : {}),
      ...planOf(product),
      ...(works.length ? { works_with: works.map((p) => p.name) } : { fitting: fitting.length ? fitting.map(row) : `Nothing is listed for it, ${ASK}` }),
    },
    cards: [{ variant: variantOf(product).id, choice: null }],
  }
}

function shopDetails(c: PublicCatalog): Result {
  const { shop } = c
  // Sample details are not true, so the assistant never gets them.
  if (shop.sample) return problem("The shop's real address and times are not filled in yet. Say you don't have that and to call the shop.")
  return { data: { name: shop.name, address: shop.address ?? `Not known, ${ASK}`, opening_times: shop.timings ?? `Not known, ${ASK}`, phone: 'The button to call the shop is under your answer. Do not write a phone number.' }, cards: [] }
}

export const isTool = (name: string): name is ToolName => Object.hasOwn(inputs, name)

/** Runs one tool. A wrong input gives a problem the assistant can read, never an error. */
export function runTool(c: PublicCatalog, name: string, input: unknown, today: string): Result {
  if (!isTool(name)) return problem('There is no such tool.')
  const parsed = inputs[name].safeParse(input)
  if (!parsed.success) return problem('The input is wrong. Check the types and ids.')
  switch (name) {
    case 'find_product':
      return findProduct(c, parsed.data as z.infer<typeof inputs.find_product>)
    case 'live_offers': {
      const id = (parsed.data as z.infer<typeof inputs.live_offers>).variant_id
      const variant = c.variants.find((v) => v.id === id)
      if (!variant) return problem('No such variant_id. Call find_product first.')
      const offers = liveOffers(c, id, today)
      return {
        data: { product: c.products.find((p) => p.id === variant.productId)?.name, offers: offers.length ? offers.map((o) => describe(o)) : `No offer is listed today, ${ASK}` },
        cards: [{ variant: id, choice: null }],
      }
    }
    case 'work_out_emi':
      return workOutEmi(c, parsed.data as z.infer<typeof inputs.work_out_emi>, today)
    case 'what_fits':
      return fits(c, (parsed.data as z.infer<typeof inputs.what_fits>).product_id)
    case 'shop_details':
      return shopDetails(c)
  }
}

