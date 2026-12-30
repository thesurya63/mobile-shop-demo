import { describe, expect, it } from 'vitest'
import { canCustomise, mostDown, nearestOffer, payInFull, percentOf, readOwn, workOut, workOutEmi } from '../lib/emi.ts'
import { whatsappLink } from '../lib/quote.ts'
import { shopSchema } from '../lib/schema.ts'

const plain = { yearlyRatePercent: 0, downPayment: 0 }

describe('the amounts in the stage 3 brief', () => {
  it('99900, 20% down, 0%, 12 months', () =>
    expect(workOut({ ...plain, price: 99900, downPayment: percentOf(99900, 20), months: 12 })).toMatchObject({ downPayment: 19980, loan: 79920, monthly: 6660, interest: 0, totalEmi: 79920, lastMonthMayDiffer: false }))
  it('99900, 0 down, 0%, 9 months', () => expect(workOut({ ...plain, price: 99900, months: 9 }).monthly).toBe(11100))
  it('46900, 20% down, 0%, 12 months', () =>
    expect(workOut({ ...plain, price: 46900, downPayment: percentOf(46900, 20), months: 12 })).toMatchObject({ downPayment: 9380, loan: 37520, monthly: 3127, totalEmi: 37520, lastMonthMayDiffer: true }))
  it('141999, 0 down, 0%, 12 months', () => expect(workOut({ ...plain, price: 141999, months: 12 }).monthly).toBe(11833))
  it('79999, 0 down, 0%, 24 months', () => expect(workOut({ ...plain, price: 79999, months: 24 }).monthly).toBe(3333))
  it('loan 79920, 15% a year, 12 months', () =>
    expect(workOut({ price: 79920, downPayment: 0, yearlyRatePercent: 15, months: 12 })).toMatchObject({ monthly: 7213, totalEmi: 86556, interest: 6636 }))
  it('down payment equal to the price: no EMI, no error', () =>
    expect(workOut({ ...plain, price: 99900, downPayment: 99900, months: 12 })).toMatchObject({ loan: 0, monthly: 0, months: 0, totalEmi: 0, total: 99900 }))
})

describe('fees, items and things not known', () => {
  it('adds a known fee to the total, and leaves an unknown one out as null', () => {
    const terms = { ...plain, price: 60000, months: 10 }
    expect(workOut({ ...terms, fee: 500 })).toMatchObject({ fee: 500, total: 60500 })
    expect(workOut(terms)).toMatchObject({ fee: null, total: 60000 })
  })
  it('puts items on the loan or in today, never both', () =>
    expect(workOut({ ...plain, price: 60000, months: 10, joinLoan: 5000, paidToday: 2000 })).toMatchObject({ loan: 65000, monthly: 6500, today: 2000, total: 67000 }))
  it('an unknown rate is not interest free', () =>
    expect(workOut({ price: 60000, downPayment: 0, months: 6, yearlyRatePercent: null })).toMatchObject({ monthly: 10000, interest: null }))
  it('cashback never lowers the EMI', () => {
    const offer = { downPaymentPercent: 0, months: 6, yearlyRatePercent: null, fee: null, payAtEndPercent: null }
    expect(workOutEmi(99900, { ...offer, cashback: 5000 }).monthly).toBe(workOutEmi(99900, { ...offer, cashback: null }).monthly)
  })
  it('paying in full', () => expect([payInFull(1000, 200), payInFull(1000, 200, 300)]).toEqual([1200, 900]))
  it('refuses half rupees, minus amounts and no months', () => {
    expect(() => workOut({ ...plain, price: 100.5, months: 6 })).toThrow(RangeError)
    expect(() => workOut({ ...plain, price: 100, downPayment: -1, months: 6 })).toThrow(RangeError)
    expect(() => workOut({ ...plain, price: 100, months: 0 })).toThrow(RangeError)
  })
  it('stays whole and adds up for many prices, rates and months', () => {
    for (const price of [1, 499, 37521, 99900, 299900])
      for (const yearlyRatePercent of [0, 0.5, 12, 15.75, 36])
        for (const months of [1, 3, 9, 24, 60]) {
          const a = workOut({ price, downPayment: percentOf(price, 7), yearlyRatePercent, months })
          for (const n of Object.values(a)) if (typeof n === 'number') expect(Number.isSafeInteger(n) && n >= 0).toBe(true)
          expect(a.totalEmi).toBe(a.loan + a.interest!)
          expect(a.total).toBe(a.today + a.totalEmi)
        }
  })
})

describe('changing an offer', () => {
  const offer = (id: string, downPaymentPercent: number, months: number, more = {}) => ({ id, kind: 'loan' as const, downPaymentPercent, months, yearlyRatePercent: 0, payAtEndPercent: null, ...more })
  const offers = [offer('a', 0, 9), offer('b', 0, 12), offer('c', 20, 12), offer('no-rate', 0, 12, { yearlyRatePercent: null })]
  it('the slider ends at 80% or the step below', () => expect([mostDown(99900), mostDown(100000), mostDown(300)]).toEqual([79500, 80000, 0]))
  it('knows a real offer from a changed one', () => {
    expect(nearestOffer(offers, 99900, 19980, 12)).toMatchObject({ offer: { id: 'c' }, exact: true })
    expect(nearestOffer(offers, 99900, 20000, 12)).toMatchObject({ offer: { id: 'c' }, exact: false })
    expect(nearestOffer(offers, 99900, 20000, 9)).toMatchObject({ offer: { id: 'a' }, exact: false })
    expect(nearestOffer([], 99900, 0, 9)).toBeNull()
  })
  it('with an interest of the customer\'s own, it is not the offer', () => {
    expect(readOwn(offers, 99900, { down: 0, months: 9, rate: 0 })).toMatchObject({ offer: { id: 'a' }, custom: null })
    expect(readOwn(offers, 99900, { down: 0, months: 9 })).toMatchObject({ offer: { id: 'a' }, custom: null })
    expect(readOwn(offers, 99900, { down: 0, months: 9, rate: 14 })).toMatchObject({ offer: { id: 'a' }, custom: { rate: 14 } })
    expect(readOwn([], 99900, { down: 0, months: 9, rate: 14 })).toEqual({ offer: null, custom: { down: 0, months: 9, rate: 14 } })
  })
  it('never works from an offer with no rate', () => expect(offers.filter(canCustomise)).toHaveLength(3))
})

describe('the quote', () => {
  // This number is kept free for films and books, so it belongs to nobody.
  it('makes WhatsApp\'s own link', () =>
    expect(whatsappLink('+44 7700 900123', 'Price: ₹1 & more\nధర')).toBe(`https://wa.me/447700900123?text=${encodeURIComponent('Price: ₹1 & more\nధర')}`))
  it('a WhatsApp number needs its country code', () => {
    const { whatsapp } = shopSchema.shape
    expect(whatsapp.safeParse(null).success).toBe(true)
    expect(whatsapp.safeParse('+44 7700 900123').success).toBe(true)
    for (const wrong of ['7700900123', '07700900123', '+0 7700900123', '']) expect(whatsapp.safeParse(wrong).success).toBe(false)
  })
})
