import { describe, expect, it } from 'vitest'
import iphone from '../data/iphone-offers.json'
import samsung from '../data/samsung-india-prices.json'

const priceOf = new Map(iphone.phones.map((p) => [p.model, p.applePrice]))
const offers = new Map(iphone.offers.map((o) => [o.id, o]))

describe('amounts in the iPhone file', () => {
  it('has 49 worked examples', () => expect(iphone.workedExamples).toHaveLength(49))
  it.each(iphone.workedExamples.map((w) => [`${w.phone}, ${w.offer}`, w] as const))('%s', (_, w) => {
    const price = priceOf.get(w.phone)!
    const offer = offers.get(w.offer)!
    expect(offer.phones).toContain(w.phone)
    expect(w.months).toBe(offer.months)
    expect(w.total).toBe(price)
    expect(w.downPayment).toBe(Math.round((price * (offer.downPaymentPercent ?? 0)) / 100))
    // iPhone for Life has no loan amount in the file: its monthly part is the price less the end payment.
    const spread = w.loan ?? w.total - w.payAtEnd!
    if (w.loan !== undefined) expect(w.loan).toBe(price - w.downPayment)
    else expect(w.payAtEnd).toBe((price * offer.payAtEndPercent!) / 100)
    expect(w.monthly).toBe(Math.round(spread / w.months))
    expect(w.cashback).toBe(offer.cashbackOnEmi)
  })
})

describe('amounts in the Samsung file', () => {
  it.each(samsung.variants.filter((v) => v.displayPrice !== null).map((v) => [`${v.model} ${v.storage}`, v] as const))('%s', (_, v) => {
    const price = v.displayPrice!
    const down = v.estimateZeroInterest!.twentyPercentDown
    for (const [m, monthly] of Object.entries(v.estimateZeroInterest!.nothingDown)) expect(monthly).toBe(Math.round(price / Number(m)))
    expect(down.downPayment).toBe(Math.round(price * 0.2))
    expect(down.loan).toBe(price - down.downPayment)
    for (const [m, monthly] of Object.entries(down.monthly)) expect(monthly).toBe(Math.round(down.loan / Number(m)))
    const rate = 14 / 1200
    for (const [m, monthly] of Object.entries(v.estimateCreditCard!))
      expect(monthly).toBe(Math.round((price * rate) / (1 - (1 + rate) ** -Number(m))))
  })
})

// These wait for lib/emi.ts in stage 3, then switch themselves on.
// It must export workOutEmi(price, offer) and return the same names as the file's examples.
type WorkOut = (price: number, offer: unknown) => Record<string, number>
const emiFile = Object.values(import.meta.glob<{ workOutEmi: WorkOut }>('../lib/emi.ts', { eager: true }))[0]

describe.skipIf(!emiFile)('lib/emi.ts gives the same amounts as the shop\'s examples', () => {
  it.each(iphone.workedExamples.map((w) => [`${w.phone}, ${w.offer}`, w] as const))('%s', async (_, w) => {
    const { catalog } = await import('../catalog/index.ts')
    const { phone, offer: id, ...amounts } = w
    const offer = catalog.offers.find((o) => o.id === id)!
    expect(emiFile!.workOutEmi(priceOf.get(phone)!, offer)).toMatchObject(amounts)
  })
})
