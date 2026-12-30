// Every amount on the site is worked out here, in whole rupees. Nothing else may work one out.
import type { Offer } from './schema.ts'

export type Terms = {
  price: number
  downPayment: number
  months: number
  /** Null means nobody has told us the rate. It does not mean interest free. */
  yearlyRatePercent: number | null
  /** Null means the fee is not known. */
  fee?: number | null
  payAtEndPercent?: number | null
  /** Accessories and plans put on the loan. */
  joinLoan?: number
  /** Accessories and plans paid today. */
  paidToday?: number
}

export type Amounts = {
  downPayment: number
  loan: number
  months: number
  monthly: number
  /** Null when the rate is not known. */
  interest: number | null
  fee: number | null
  totalEmi: number
  payAtEnd: number
  /** The down payment, and the items paid today. */
  today: number
  /** Everything known. An unknown fee or interest is not in it. */
  total: number
  lastMonthMayDiffer: boolean
}

const whole = (name: string, value: number) => {
  if (!Number.isSafeInteger(value) || value < 0) throw new RangeError(`${name} must be a whole number of rupees, not ${value}`)
  return value
}

export const percentOf = (amount: number, percent: number) => Math.round((amount * percent) / 100)

export function workOut(t: Terms): Amounts {
  const price = whole('price', t.price)
  const joinLoan = whole('joinLoan', t.joinLoan ?? 0)
  const paidToday = whole('paidToday', t.paidToday ?? 0)
  const fee = t.fee == null ? null : whole('fee', t.fee)
  const downPayment = Math.min(whole('downPayment', t.downPayment), price)
  const loan = price - downPayment + joinLoan
  const today = downPayment + paidToday

  // Everything is paid today: there is no EMI, and so no lender's fee.
  if (loan === 0) {
    return { downPayment, loan, months: 0, monthly: 0, interest: 0, fee: 0, totalEmi: 0, payAtEnd: 0, today, total: today, lastMonthMayDiffer: false }
  }
  if (!Number.isSafeInteger(t.months) || t.months < 1) throw new RangeError(`months must be 1 or more, not ${t.months}`)

  const payAtEnd = Math.min(percentOf(price, t.payAtEndPercent ?? 0), loan)
  // No rule is given for interest when part is paid at the end, so it is left as not known.
  const rate = payAtEnd > 0 ? null : t.yearlyRatePercent
  const spread = loan - payAtEnd
  const { months } = t
  let monthly: number
  let totalEmi: number
  if (rate) {
    const r = rate / 1200
    monthly = Math.round((spread * r) / (1 - (1 + r) ** -months))
    // On a tiny loan, rounding down could make the interest less than nothing.
    if (monthly * months < spread) monthly = Math.ceil(spread / months)
    totalEmi = monthly * months
  } else {
    monthly = Math.round(spread / months)
    totalEmi = spread
  }
  return {
    downPayment,
    loan,
    months,
    monthly,
    interest: rate === null ? null : totalEmi - spread,
    fee,
    totalEmi,
    payAtEnd,
    today,
    total: today + totalEmi + payAtEnd + (fee ?? 0),
    lastMonthMayDiffer: !rate && spread % months !== 0,
  }
}

type LoanTerms = Pick<Offer, 'downPaymentPercent' | 'months' | 'yearlyRatePercent' | 'fee' | 'payAtEndPercent' | 'cashback'>

/** An offer exactly as the shop gave it. Cashback is told separately and never taken off. */
export function workOutEmi(price: number, offer: LoanTerms, items: Pick<Terms, 'joinLoan' | 'paidToday'> = {}): Amounts & { cashback: number | null } {
  const amounts = workOut({
    ...items,
    price,
    downPayment: percentOf(price, offer.downPaymentPercent ?? 0),
    months: offer.months ?? 0,
    yearlyRatePercent: offer.yearlyRatePercent,
    fee: offer.fee,
    payAtEndPercent: offer.payAtEndPercent,
  })
  return { ...amounts, cashback: offer.cashback }
}

/** Paying the whole price today. */
export function payInFull(price: number, paidToday = 0, discount = 0): number {
  return Math.max(0, whole('price', price) - whole('discount', discount)) + whole('paidToday', paidToday)
}

export const add = (amounts: number[]) => amounts.reduce((sum, amount) => sum + whole('amount', amount), 0)

/** The down payment slider: from 0 to 80% of the price, in steps of 500. */
export const DOWN_STEP = 500
export const mostDown = (price: number) => Math.floor(percentOf(price, 80) / DOWN_STEP) * DOWN_STEP

/** The other two sliders. The interest is what the customer wants to try, never a rate somebody offered. */
export const MONTHS = { least: 6, most: 24 }
export const MOST_RATE = 30
export const RATE_STEP = 0.5
/** The customer's own numbers. With no rate, the offer's own is used. */
export type Own = { down: number; months: number; rate?: number | undefined }

/** For a product with a price but no cleared offer. */
export const ESTIMATE_MONTHS = [6, 9, 12, 18, 24] as const

type Choosable = Pick<Offer, 'id' | 'kind' | 'months' | 'downPaymentPercent' | 'yearlyRatePercent' | 'payAtEndPercent'>

/** Lender offers with all the numbers a customer needs to change them. */
export const canCustomise = (o: Choosable) =>
  o.kind === 'loan' && o.months !== null && o.downPaymentPercent !== null && o.yearlyRatePercent !== null && o.payAtEndPercent === null

/** The closest number of months first, then the closest down payment, then the closest rate. */
export function nearestOffer<O extends Choosable>(offers: O[], price: number, downPayment: number, months: number, rate?: number): { offer: O; exact: boolean } | null {
  const apart = (o: O) => [Math.abs(o.months! - months), Math.abs(percentOf(price, o.downPaymentPercent!) - downPayment), rate === undefined ? 0 : Math.abs(o.yearlyRatePercent! - rate)] as const
  const [offer] = offers.filter(canCustomise).sort((a, b) => apart(a)[0] - apart(b)[0] || apart(a)[1] - apart(b)[1] || apart(a)[2] - apart(b)[2])
  return offer ? { offer, exact: apart(offer).every((n) => n === 0) } : null
}

/** What the customer's own numbers are: a real offer, a change to the nearest one, or, with nothing to change, only their own. */
export function readOwn<O extends Choosable>(offers: O[], price: number, own: Own): { offer: O | null; custom: Own | null } {
  const near = nearestOffer(offers, price, own.down, own.months, own.rate)
  return near ? { offer: near.offer, custom: near.exact ? null : own } : { offer: null, custom: own }
}
