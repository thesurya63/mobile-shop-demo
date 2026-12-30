import { add, canCustomise, ESTIMATE_MONTHS, MOST_RATE, payInFull, workOut, workOutEmi, type Amounts, type Own } from './emi.ts'
import { whatFits } from './fits.ts'
import { liveOffers, todayInIndia } from './offers.ts'
import { priceToShow } from './price.ts'
import type { Offer, Product, PublicCatalog, Variant } from './schema.ts'

/** WhatsApp's own click to chat link: https://faq.whatsapp.com/5913398998672934 */
export function whatsappLink(number: string, message: string): string {
  return `https://wa.me/${number.replace(/\D/g, '')}?text=${encodeURIComponent(message)}`
}

// No 0, O, 1, I or L, so a code can be read out on the phone.
const letters = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'
export const goodCode = (code: string) => new RegExp(`^[${letters}]{6}$`).test(code)

/** Six letters by chance: one code says nothing about the next. */
export function newCode(): string {
  let code = ''
  while (code.length < 6) {
    const [n] = crypto.getRandomValues(new Uint8Array(1))
    // The last few numbers are left out, or some letters would come up more often.
    if (n! < 256 - (256 % letters.length)) code += letters[n! % letters.length]
  }
  return code
}
export const showCode = (code: string) => `${code.slice(0, 3)} ${code.slice(3)}`
/** What staff type, in the way codes are saved. The code comes last in the message, so the whole message can be pasted. */
export const readCode = (typed: string) => typed.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(-6)

export type Item = {
  id: string
  name: string
  /** Null when the shop must be asked. */
  price: number | null
  pay: 'today' | 'loan' | 'monthly'
  firstYear: boolean
}

export function toItem(c: PublicCatalog, product: Product, onLoan: boolean): Item & { canJoin: boolean } {
  const plan = c.plans.find((p) => p.productId === product.id)
  const shown = priceToShow(c.variants.find((v) => v.productId === product.id)!)
  const price = shown.from === 'ask' ? null : shown.amount
  const canJoin = price !== null && plan?.billing !== 'monthly' && (plan ? plan.canJoinLoan : product.canJoinLoan === true)
  return {
    id: product.id,
    name: product.name,
    price,
    canJoin,
    pay: plan?.billing === 'monthly' ? 'monthly' : canJoin && onLoan ? 'loan' : 'today',
    firstYear: plan?.billing === 'yearly',
  }
}

/** With a price but no EMI offer, the price is only divided. A plan is not sold on EMI. */
export const onlyEstimate = (product: Product, offers: Pick<Offer, 'kind'>[]) =>
  product.type !== 'protection' && !offers.some((o) => o.kind === 'loan' || o.kind === 'card_emi')

/** What the customer chose. The amounts are always worked out from this, never sent. */
export type Choice = {
  variant: string
  offer: string | null
  /** The customer's own numbers: a change to the offer or, when no offer can be changed, on their own. */
  custom: Own | null
  /** Only when there is no EMI offer, in place of "custom". */
  estimateMonths: number | null
  exchange: boolean
  items: { id: string; onLoan: boolean }[]
}

export type Quote = {
  product: { id: string; name: string }
  options: Variant['options']
  price: number
  /** Null for the shop's own price. */
  priceFrom: { source: string; readOn: string } | null
  items: Item[]
  way: 'estimate' | Exclude<Offer['kind'], 'exchange_bonus'> | null
  offer: { id: string; label: string; lenders: string[]; end: string | null } | null
  custom: boolean
  /** The yearly interest the customer tried. Not in quotes saved before 26 Dec 2026. */
  rate?: number | null
  exchange: boolean
  amounts: Amounts | null
  discount: number
  cashback: { amount: number; paidWhen: string | null } | null
  total: number
}

/** The page and the server both use this, so a saved quote is what the customer saw. Null when it cannot be made today. */
export function workOutQuote(c: PublicCatalog, choice: Choice, today = todayInIndia()): Quote | null {
  const variant = c.variants.find((v) => v.id === choice.variant)
  const product = c.products.find((p) => p.id === variant?.productId)
  if (!variant || !product?.active) return null
  const shown = priceToShow(variant)
  if (shown.from === 'ask') return null
  const price = shown.amount

  const live = liveOffers(c, variant.id, today)
  const estimating = onlyEstimate(product, live)
  const ways = live.flatMap((o) => (o.kind === 'exchange_bonus' ? [] : [{ ...o, kind: o.kind }]))
  const offer = ways.find((o) => o.id === choice.offer) ?? null
  const { custom } = choice
  if (estimating) {
    if (choice.offer !== null || (custom ? choice.estimateMonths !== null : !ESTIMATE_MONTHS.some((m) => m === choice.estimateMonths))) return null
  } else if (offer === null && (choice.offer !== null || (ways.length > 0 && !custom))) return null
  if (custom) {
    if (product.type === 'protection' || (offer ? !canCustomise(offer) : ways.some(canCustomise))) return null
    if (custom.down > price || custom.months < 1 || custom.months > 120 || (custom.rate ?? 0) < 0 || (custom.rate ?? 0) > Math.max(MOST_RATE, offer?.yearlyRatePercent ?? 0)) return null
  }

  const fitting = whatFits(c, product.id)
  const added = choice.items.map((i) => ({ product: fitting.find((p) => p.id === i.id), onLoan: i.onLoan }))
  if (new Set(choice.items.map((i) => i.id)).size !== added.length) return null
  const items: Item[] = []
  for (const a of added) {
    if (!a.product) return null
    const { canJoin: _, ...item } = toItem(c, a.product, offer?.kind === 'loan' && a.onLoan)
    items.push(item)
  }
  const priced = (pay: Item['pay']) => add(items.filter((i) => i.pay === pay).map((i) => i.price ?? 0))
  const extra = { joinLoan: priced('loan'), paidToday: priced('today') }

  let amounts: Amounts | null = null
  // With no offer, 0% is not a promise of no interest: the interest is not known.
  if (custom) amounts = workOut({ price, downPayment: custom.down, months: custom.months, yearlyRatePercent: offer ? (custom.rate ?? offer.yearlyRatePercent) : custom.rate || null, ...extra })
  else if (estimating) amounts = workOut({ price, downPayment: 0, months: choice.estimateMonths!, yearlyRatePercent: null, ...extra })
  else if (offer?.months && (offer.kind === 'loan' || offer.kind === 'card_emi')) amounts = workOutEmi(price, offer, extra)
  const discount = offer?.discount ?? 0
  return {
    product: { id: product.id, name: product.name },
    options: variant.options,
    price,
    priceFrom: shown.from === 'shop' ? null : { source: shown.source, readOn: shown.readOn },
    items,
    way: estimating ? 'estimate' : (offer?.kind ?? null),
    offer: offer && { id: offer.id, label: offer.label, lenders: offer.lenders, end: offer.end },
    custom: custom !== null && !estimating,
    rate: custom?.rate || null,
    exchange: choice.exchange && live.some((o) => o.kind === 'exchange_bonus'),
    amounts,
    discount,
    cashback: offer?.cashback && !custom ? { amount: offer.cashback, paidWhen: offer.cashbackPaidWhen } : null,
    total: amounts?.total ?? payInFull(price, extra.paidToday, discount),
  }
}

export const KEEP_DAYS = 90
export const steps = ['received', 'called', 'bought', 'not_interested'] as const
export type Step = (typeof steps)[number]
type Done = { at: number; by: string } | null
export type SavedQuote = {
  id: number
  code: string
  at: number
  /** The price or offer had changed since the customer opened the page. */
  quote: Quote & { differs: boolean }
  received: Done
  called: Done
  outcome: (Exclude<Done, null> & { what: 'bought' | 'not_interested' }) | null
  note: string
}
export type MonthCount = { month: string; received: number; called: number; bought: number; products: { name: string; count: number }[] }

export const MOST_NOTE = 200
/** A note may not hold an ID, card, bank or phone number. A name cannot be told apart, so the page reminds staff. */
export function noteProblem(note: string): 'long' | 'number' | null {
  if (note.length > MOST_NOTE) return 'long'
  // Telugu and Hindi numbers count too.
  const plain = note.normalize('NFKC').replace(/[\u0966-\u096f\u0c66-\u0c6f]/g, (d) => String((d.codePointAt(0)! - 6) & 15))
  const noDates = plain.replace(/(?<!\d)(0?[1-9]|[12]\d|3[01])[-/. ](0?[1-9]|1[0-2])[-/. ]20\d\d(?!\d)/g, ' date ')
  const longNumber = /\d(?:[\s\-./()]*\d){8,}/.test(noDates)
  const pan = /\b[A-Z]{5}[\s-]?\d{4}[\s-]?[A-Z]\b/.test(plain) || /\b[a-z]{5}\d{4}[a-z]\b/i.test(plain)
  const bank = /\b[a-z]{4}0[a-z0-9]{6}\b/i.test(plain) || plain.includes('@')
  return longNumber || pan || bank ? 'number' : null
}
