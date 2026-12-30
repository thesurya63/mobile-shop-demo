import { describe, expect, it } from 'vitest'
import { catalog } from '../catalog/index.ts'
import { payInFull, workOut, workOutEmi } from '../lib/emi.ts'
import { liveOffers } from '../lib/offers.ts'
import { publicCatalog } from '../lib/public.ts'
import { goodCode, newCode, noteProblem, onlyEstimate, readCode, showCode, workOutQuote, type Choice } from '../lib/quote.ts'

const today = '2026-12-25'
const shop = publicCatalog(catalog, today, true)
const choice: Choice = { variant: '', offer: null, custom: null, estimateMonths: null, exchange: false, items: [] }

describe('the code', () => {
  const codes = Array.from({ length: 20_000 }, newCode)
  it('is six letters with none that look alike', () => expect(codes.every((c) => goodCode(c) && !/[01OIL]/.test(c))).toBe(true))
  it('comes by chance: every letter as often, in every place, and hardly ever the same code', () => {
    expect(new Set(codes).size).toBeGreaterThan(19_990)
    for (let place = 0; place < 6; place++) {
      const often = new Map<string, number>()
      for (const c of codes) often.set(c[place]!, (often.get(c[place]!) ?? 0) + 1)
      expect(often.size).toBe(31)
      for (const n of often.values()) expect(Math.abs(n - 20_000 / 31)).toBeLessThan(180)
    }
  })
  it('is found however it is typed, and from the whole message', () => {
    expect(showCode('K7M4XP')).toBe('K7M 4XP')
    for (const typed of ['k7m4xp', ' K7M 4XP ', 'k7m-4xp', 'Hello, about this quote. Months: 12 Quote code: K7M 4XP', 'కోట్ కోడ్: K7M 4XP']) expect(readCode(typed)).toBe('K7M4XP')
    expect(readCode('k7')).toBe('K7')
  })
})

describe('the amounts of a quote', () => {
  it('are the ones from lib/emi.ts for every product and offer', () => {
    let checked = 0
    for (const v of shop.variants) {
      const product = shop.products.find((p) => p.id === v.productId)!
      const live = liveOffers(shop, v.id, today)
      const price = v.shopPrice ?? v.brandPrice?.amount ?? v.sellerPrice?.amount
      if (price === undefined) {
        expect(workOutQuote(shop, { ...choice, variant: v.id, estimateMonths: 12 }, today)).toBeNull()
        continue
      }
      if (onlyEstimate(product, live)) {
        const q = workOutQuote(shop, { ...choice, variant: v.id, estimateMonths: 12 }, today)!
        expect(q).toMatchObject({ way: 'estimate', amounts: workOut({ price, downPayment: 0, months: 12, yearlyRatePercent: null }) })
        checked++
      }
      for (const o of live.filter((o) => o.kind !== 'exchange_bonus')) {
        const q = workOutQuote(shop, { ...choice, variant: v.id, offer: o.id }, today)
        if (onlyEstimate(product, live)) { expect(q).toBeNull(); continue }
        const { cashback: _, ...amounts } = o.months && (o.kind === 'loan' || o.kind === 'card_emi') ? workOutEmi(price, o) : { cashback: null, total: payInFull(price, 0, o.discount ?? 0) }
        expect(q!.total).toBe(amounts.total)
        if ('monthly' in amounts) expect(q!.amounts).toMatchObject(amounts)
        expect(q!.cashback?.amount ?? null).toBe(o.cashback)
        checked++
      }
    }
    expect(checked).toBeGreaterThan(100)
  })
  const variant = shop.variants.find((v) => v.productId === 'iphone-17')!.id
  const loan = liveOffers(shop, variant, today).find((o) => o.kind === 'loan')!
  it('refuses what the page could not have shown', () => {
    for (const wrong of [
      { variant: 'nothing' }, { offer: 'nothing' }, { offer: null }, { estimateMonths: 12, offer: null },
      { custom: { down: 10_000_000, months: 12 } }, { custom: { down: 0, months: 12, rate: 31 } }, { custom: { down: 0, months: 12, rate: -1 } }, { offer: null, custom: { down: 0, months: 12, rate: 14 } }, { items: [{ id: 'iphone-17', onLoan: false }] },
    ]) expect(workOutQuote(shop, { ...choice, variant, offer: loan.id, ...wrong }, today), JSON.stringify(wrong)).toBeNull()
  })
  it('uses the interest the customer tries, and never says 0% is known when there is no offer', () => {
    const mine = (id: string, offer: string | null, rate: number) => workOutQuote(shop, { ...choice, variant: id, offer, custom: { down: 0, months: 12, rate } }, today)!
    // Worked out by hand: 99,900 at 1% a month for 12 months.
    expect(mine(variant, loan.id, 12)).toMatchObject({ custom: true, rate: 12, amounts: { monthly: 8876, interest: 6612, totalEmi: 106512 } })
    const plain = shop.variants.find((v) => v.productId === 'galaxy-s26')!.id
    expect(mine(plain, null, 0)).toMatchObject({ way: 'estimate', rate: null, amounts: { interest: null } })
    expect(mine(plain, null, 15).amounts!.interest).toBeGreaterThan(0)
    // The iPhone Duo has card offers but none that can be changed.
    expect(mine('iphone-duo-256-gb', null, 14)).toMatchObject({ custom: true, offer: null, way: null })
  })
  it('knows a hidden or ended offer nowhere', () => {
    const hidden = catalog.offers.find((o) => !o.okToTell)!
    expect(workOutQuote(shop, { ...choice, variant, offer: hidden.id }, today)).toBeNull()
  })
})

describe('the note', () => {
  it('takes ordinary words, prices and dates', () => {
    for (const note of ['', 'Wants blue. Call after 5 pm.', 'Will pay ₹20,000 first, price 1,09,900', 'Comes on 28/12/2026 at 10:30', 'Coming 28-12-2026 or 02/01/2027', 'నీలం రంగు కావాలి, రేపు వస్తారు']) expect(noteProblem(note), note).toBeNull()
  })
  it('refuses ID, card, bank and phone numbers, also in Telugu and Hindi numbers', () => {
    for (const note of ['2345 6789 0123', '4111-1111-1111-1111', 'a/c 123456789', '98480 12345', 'pan abcde1234f', 'ABCDE 1234 F', 'IFSC SBIN0001234', 'name@upi', '౨౩౪౫ ౬౭౮౯ ౦౧౨౩', '२३४५ ६७८९ ०१२३', '234567890123']) expect(noteProblem(note), note).toBe('number')
    expect(noteProblem('a'.repeat(201))).toBe('long')
  })
})
