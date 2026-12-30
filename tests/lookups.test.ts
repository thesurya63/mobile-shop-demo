import { describe, expect, it } from 'vitest'
import { catalog } from '../catalog/index.ts'
import { whatFits, worksWith } from '../lib/fits.ts'
import { canCombine, exchangeBonus, isInsideDates, isLive, liveOffers, todayInIndia } from '../lib/offers.ts'
import { search, type Query } from '../lib/search.ts'

const TODAY = '2026-12-25'
const names = (query: Query) => search(catalog, query).map((f) => f.product.name)
const find = (text: string) => names({ text })
const live = (id: string, day = TODAY) => liveOffers(catalog, id, day).map((o) => o.id)
const offer = (id: string) => catalog.offers.find((o) => o.id === id)!

describe('search', () => {
  it.each([
    ['iphone 17', 'iPhone 17'],
    ['ifone 17', 'iPhone 17'],
    ['iphnoe 17', 'iPhone 17'],
    ['i phone 17', 'iPhone 17'],
    ['iphone17', 'iPhone 17'],
    ['iphone 17 e', 'iPhone 17e'],
    ['iphone 18 promax', 'iPhone 18 Pro Max'],
    ['ఐఫోన్ 17', 'iPhone 17'],
    ['samsng galxy s26 ultra', 'Galaxy S26 Ultra'],
    ['s26+', 'Galaxy S26+'],
    ['s 26 plus', 'Galaxy S26+'],
    ['గెలాక్సీ s26', 'Galaxy S26'],
  ])('"%s" puts %s first', (text, first) => expect(find(text)[0]).toBe(first))

  it.each([
    ['phone', 'phone'], ['fone', 'phone'], ['mobile', 'phone'], ['ఫోన్', 'phone'], ['ఫోన్లు', 'phone'], ['మొబైల్', 'phone'],
    ['watch', 'watch'], ['wach', 'watch'], ['smart watch', 'watch'], ['వాచ్', 'watch'], ['వాచీ', 'watch'], ['గడియారం', 'watch'], ['స్మార్ట్ వాచ్', 'watch'],
  ])('"%s" finds every %s and nothing else', (text, type) => {
    const found = search(catalog, { text })
    expect(found.map((f) => f.product.type)).toEqual(found.map(() => type))
    expect(found).toHaveLength(catalog.products.filter((p) => p.type === type).length)
  })

  it('finds by option, and returns only the matching variants', () => {
    expect(search(catalog, { text: 's26 ultra 512gb' })).toMatchObject([{ variantIds: ['galaxy-s26-ultra-512-gb'] }])
    expect(search(catalog, { text: 'sample phone a', options: { storage: '512GB' } })).toMatchObject([
      { variantIds: ['sample-phone-a-2'] },
    ])
  })
  it('finds by brand and type together', () => {
    const found = search(catalog, { brand: 'Samsung', type: 'watch' })
    expect(found.map((f) => f.product.name)).toEqual(['Sample Watch C', 'Sample Watch D'])
  })
  it('does not swap a model number for another one', () => {
    for (const text of ['galaxy a55', 'iphone 99', 'galaxy s29', 'refrigerator']) expect(find(text), text).toEqual([])
  })
  it('returns everything for an empty search, and leaves out products switched off', () => {
    expect(find('  ')).toHaveLength(catalog.products.length)
    const off = { ...catalog, products: catalog.products.map((p) => (p.name === 'iPhone 17' ? { ...p, active: false } : p)) }
    expect(search(off, { text: 'iphone 17' }).map((f) => f.product.name)).not.toContain('iPhone 17')
  })
})

describe('live offers', () => {
  it('gives each iPhone the offers the file lists for it', () => {
    expect(live('iphone-17-256-gb')).toHaveLength(11 + 2 + 1 + 1)
    expect(live('iphone-duo-256-gb')).toEqual(['card-emi-5000', 'card-emi-5000-full', 'iphone-for-life', 'exchange-bonus-3'])
  })
  it('gives no Galaxy phone an offer on any day', () => {
    const galaxy = catalog.variants.filter((v) => v.productId.startsWith('galaxy-'))
    for (const v of galaxy) for (const day of ['2026-09-20', TODAY, '2027-06-01']) expect(live(v.id, day)).toEqual([])
  })
  it('hides ended offers and offers not cleared', () => {
    expect(live('sample-phone-a-1')).toEqual(['sample-loan-live'])
    expect(live('sample-phone-a-1', '2026-11-30')).toEqual(['sample-loan-ended'])
  })
  it('needs all three: cleared, works at this shop, and inside its dates', () => {
    const good = offer('bajaj-0-0-9')
    expect(isLive(good, TODAY)).toBe(true)
    expect(isLive({ ...good, okToTell: false }, TODAY)).toBe(false)
    expect(isLive({ ...good, where: 'not_known' }, TODAY)).toBe(false)
    expect(isLive({ ...good, where: 'brand_site_only' }, TODAY)).toBe(false)
    expect(isLive(good, '2026-12-19')).toBe(false)
    expect(isLive({ ...good, start: null }, TODAY)).toBe(false)
  })
  it('counts the first and last day, in India time', () => {
    const dates = { start: '2026-12-20', end: '2026-12-31' }
    expect(['2026-12-19', '2026-12-20', '2026-12-31', '2027-01-01'].map((d) => isInsideDates(dates, d))).toEqual([false, true, true, false])
    expect(todayInIndia(new Date('2026-12-31T18:29:00Z'))).toBe('2026-12-31')
    expect(todayInIndia(new Date('2026-12-31T18:30:00Z'))).toBe('2027-01-01')
  })
  it('returns nothing for an unknown variant', () => expect(live('nothing')).toEqual([]))
})

describe('using offers together', () => {
  const [emi, full, bajaj, life] = ['card-emi-5000', 'card-emi-5000-full', 'bajaj-0-0-9', 'iphone-for-life'].map(offer) as [ReturnType<typeof offer>, ReturnType<typeof offer>, ReturnType<typeof offer>, ReturnType<typeof offer>]
  const bonus = offer('exchange-bonus-2')
  it('allows one cashback, never both', () => {
    expect([emi.cashback, full.cashback]).toEqual([5000, 4000])
    expect(canCombine(emi, full)).toBe(false)
    expect(canCombine(bajaj, emi)).toBe(false)
  })
  it('allows an exchange bonus with one card or Bajaj offer', () => {
    for (const o of [emi, full, bajaj, life]) {
      expect(canCombine(bonus, o)).toBe(true)
      expect(canCombine(o, bonus)).toBe(true)
    }
    expect(canCombine(bonus, offer('exchange-bonus-1'))).toBe(false)
  })
  it('gives only the highest step reached', () => {
    const worth = [2999, 3000, 14999, 15000, 24999, 25000, 90000]
    expect(worth.map((w) => exchangeBonus(bonus, w))).toEqual([null, 3000, 3000, 5000, 5000, 8000, 8000])
    expect(exchangeBonus(offer('exchange-bonus-3'), 25000)).toBe(10000)
    expect(exchangeBonus(offer('exchange-bonus-1'), 25000)).toBe(5000)
  })
})

describe('what fits', () => {
  it('works in both directions', () => {
    expect(whatFits(catalog, 'sample-phone-a').map((p) => p.name)).toEqual(['Sample Case A', 'Sample Charger B', 'Sample Plan A'])
    expect(worksWith(catalog, 'sample-case-a').map((p) => p.name)).toEqual(['Sample Phone A', 'Sample Phone B'])
    expect(whatFits(catalog, 'iphone-17')).toEqual([])
  })
})
