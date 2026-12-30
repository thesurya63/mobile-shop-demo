import { describe, expect, it } from 'vitest'
import { catalog } from '../catalog/index.ts'
import { bajajListings, isLeftOut } from '../catalog/samsung.ts'
import iphoneFile from '../data/iphone-offers.json'
import samsungFile from '../data/samsung-india-prices.json'
import { canWorkOutEmi, priceToShow } from '../lib/price.ts'
import { productTypeNames } from '../lib/product-types.ts'
import { publicCatalog } from '../lib/public.ts'
import { catalogSchema, offerSchema, planSchema } from '../lib/schema.ts'
import { en } from '../text/en.ts'
import { te } from '../text/te.ts'
import { date } from '../src/format.ts'

const copy = () => structuredClone(catalog)
const variant = (id: string) => catalog.variants.find((v) => v.id === id)!
const offer = (id: string) => catalog.offers.find((o) => o.id === id)!
const samples = catalog.products.filter((p) => p.sample)

describe('sample data', () => {
  it('has at least 30 products, covering both brands and every type', () => {
    expect(samples.length).toBeGreaterThanOrEqual(30)
    for (const brand of ['Apple', 'Samsung'])
      for (const type of productTypeNames)
        expect(samples.some((p) => p.brand === brand && p.type === type), `${brand} ${type}`).toBe(true)
  })
  it('uses only invented names', () => {
    for (const p of samples) expect(p.name).toMatch(/^Sample /)
  })
  it('has one missing price, one out of stock and an accessory for only two phones', () => {
    const mine = catalog.variants.filter((v) => v.productId.startsWith('sample-'))
    expect(mine.filter((v) => v.shopPrice === null)).toHaveLength(1)
    expect(mine.filter((v) => v.stock === 'out')).toHaveLength(1)
    expect(catalog.fits.filter((f) => f.itemId === 'sample-case-a')).toHaveLength(2)
  })
  it('has an ended offer, an offer not cleared, and a plan billed monthly', () => {
    expect(offer('sample-loan-ended').end! < '2026-12-25').toBe(true)
    expect(offer('sample-loan-not-cleared').okToTell).toBe(false)
    expect(catalog.plans.some((p) => p.billing === 'monthly')).toBe(true)
  })
})

describe('Samsung file', () => {
  const real = catalog.products.filter((p) => p.brand === 'Samsung' && !p.sample)
  it('loads all 32 rows, priced or not', () => {
    const ids = new Set(real.map((p) => p.id))
    expect(catalog.variants.filter((v) => ids.has(v.productId))).toHaveLength(samsungFile.variants.length)
    expect(samsungFile.variants).toHaveLength(32)
  })
  it('shows the same price and seller as the file says', () => {
    const rows = catalog.variants.filter((v) => real.some((p) => p.id === v.productId))
    samsungFile.variants.forEach((row, i) => {
      const shown = priceToShow(rows[i]!)
      if (row.displayPrice === null) return expect(shown).toEqual({ from: 'ask' })
      expect(shown).toMatchObject({ amount: row.displayPrice, from: row.samsungPrice ? 'brand' : 'seller' })
      const label = shown.from === 'ask' || shown.from === 'shop' ? '' : en.priceFrom(shown.source, date(shown.readOn, en))
      expect(label).toBe(row.displayPriceLabel!.replace("India's", 'India'))
    })
  })
  it('keeps every offer switched off, even all those with no stated place', () => {
    const ids = samsungFile.offers.map((o) => o.id)
    const loaded = catalog.offers.filter((o) => ids.some((id) => o.id.startsWith(id)))
    for (const id of ids) expect(loaded.some((o) => o.id.startsWith(id)), id).toBe(true)
    for (const o of loaded) {
      expect(o.okToTell).toBe(false)
      expect(o.where).not.toBe('this_shop')
    }
  })
  it('keeps offers for Samsung\'s own site marked as such', () => {
    for (const row of samsungFile.offers.filter((o) => o.where === 'samsung_online_only'))
      for (const o of catalog.offers.filter((o) => o.id.startsWith(row.id))) expect(o.where).toBe('brand_site_only')
  })
  it('keeps every amount: models with different amounts become separate offers', () => {
    expect(offer('s26-full-card-8000')).toMatchObject({ discount: 8000, appliesTo: { ids: ['galaxy-s26'] } })
    expect(offer('s26-full-card-9000')).toMatchObject({ discount: 9000, appliesTo: { ids: ['galaxy-s26-ultra'] } })
    expect(offer('s26-exchange').note).toContain('8000')
  })
  it('leaves out Galaxy A, M and F phones, but not S phones', () => {
    for (const name of ['Galaxy A55', 'Galaxy M35', 'galaxy f15']) expect(isLeftOut(name)).toBe(true)
    for (const name of ['Galaxy S26', 'Galaxy S25 FE']) expect(isLeftOut(name)).toBe(false)
    expect(catalog.products.some((p) => isLeftOut(p.name))).toBe(false)
  })
})

describe('iPhone file', () => {
  it('loads all 8 phones and says which month Apple India\'s price is from', () => {
    for (const row of iphoneFile.phones) {
      const product = catalog.products.find((p) => p.name === row.model)!
      const v = catalog.variants.find((v) => v.productId === product.id)!
      if (row.applePrice === null) continue
      const shown = priceToShow(v)
      expect(shown).toEqual({ from: 'brand', amount: row.applePrice, source: 'Apple India', readOn: '2026-12' })
    }
    expect(en.priceFrom('Apple India', date('2026-12', en))).toBe('Apple India price, December 2026')
  })
  it('asks the shop for the iPhone 15 price and gives no EMI', () => {
    expect(priceToShow(variant('iphone-15-128-gb'))).toEqual({ from: 'ask' })
    expect(canWorkOutEmi(variant('iphone-15-128-gb'))).toBe(false)
  })
  it('keeps the cleared offers on, with no invented end or fee', () => {
    const cleared = catalog.offers.filter((o) => !o.sample && o.okToTell)
    expect(cleared).toHaveLength(23)
    for (const o of cleared) expect(o).toMatchObject({ end: null, fee: null, where: 'this_shop' })
  })
  it('gives iPhone for Life no rate and never calls it interest free', () => {
    const life = offer('iphone-for-life')
    expect(life).toMatchObject({ yearlyRatePercent: null, payAtEndPercent: 25, months: 24 })
    expect(JSON.stringify(life)).not.toMatch(/interest.free|zero interest|no.cost/i)
    expect(en.payAtEnd(75, 24, 25)).toBe('Pay 75% over 24 months and 25% at the end')
  })
  it('marks the 5000 cashback "to be confirmed" for staff only', () => {
    expect(offer('card-emi-5000').cashback).toBe(5000)
    expect(offer('card-emi-5000').toBeConfirmed.join()).toContain('7000')
    expect(JSON.stringify(publicCatalog(catalog, '2026-12-25'))).not.toMatch(/\b7000\b/)
  })
})

describe('which price is shown', () => {
  it('uses the shop\'s price first, then the brand\'s, then the seller\'s', () => {
    const both = variant('galaxy-s25-ultra-256-gb')
    expect(priceToShow({ ...both, shopPrice: 90000 })).toEqual({ from: 'shop', amount: 90000 })
    expect(priceToShow(both)).toMatchObject({ from: 'brand', amount: 129999 })
    expect(priceToShow({ ...both, brandPrice: null })).toMatchObject({ from: 'seller', source: 'Flipkart', amount: 89325 })
  })
})

describe('checks refuse bad data', () => {
  const refuses = (change: (c: ReturnType<typeof copy>) => void, message: RegExp) => {
    const c = copy()
    change(c)
    const result = catalogSchema.safeParse(c)
    expect(result.success).toBe(false)
    expect(result.error!.message).toMatch(message)
  }
  it('an option the type does not ask for', () =>
    refuses((c) => c.variants[0]!.options.push({ name: 'strap', value: 'Sport' }), /no option/))
  it('a repeated id', () => refuses((c) => c.products.push(c.products[0]!), /repeated/))
  it('a variant with no product', () => refuses((c) => (c.variants[0]!.productId = 'nothing'), /missing product/))
  it('a fit for a missing product', () => refuses((c) => c.fits.push({ itemId: 'sample-case-a', productId: 'nothing' }), /missing product/))
  it('a protection plan with no details', () => refuses((c) => c.plans.pop(), /Plan details missing/))
  it('an offer mixing sample and real products', () =>
    refuses((c) => (c.offers.find((o) => o.id === 'sample-loan-ended')!.appliesTo = { by: 'products', ids: ['iphone-17'] }), /mixes/))
  it('a price of zero', () => refuses((c) => (c.variants[0]!.shopPrice = 0), /shopPrice/))
  it('an offer that ends before it starts', () => refuses((c) => (c.offers[0]!.end = '2020-01-01'), /ends before/))
})

it('okToTell and canJoinLoan start as false', () => {
  const { okToTell: _, ...rest } = offer('sample-loan-live')
  expect(offerSchema.parse(rest).okToTell).toBe(false)
  expect(planSchema.parse({ productId: 'x', billing: 'once', monthsCovered: 12, daysAfterPurchase: 30 }).canJoinLoan).toBe(false)
})

it('customers\' data has no staff notes, Bajaj listings or switched-off offers', () => {
  const sent = JSON.stringify(publicCatalog(catalog, '2026-12-25'))
  for (const secret of ['staffNote', 'toBeConfirmed', 'bajajfinserv.in', 'brand_site_only', 'not_known', 'sample-loan-not-cleared', 'sample-loan-ended'])
    expect(sent).not.toContain(secret)
  expect(bajajListings.phones).toHaveLength(11)
})

it('English and Telugu have the same entries', () => {
  const shape = (o: object): unknown => Object.entries(o).map(([k, v]) => (typeof v === 'object' ? [k, shape(v)] : [k, typeof v]))
  expect(shape(te)).toEqual(shape(en))
  expect(en.stock.unknown).toBe("Ask the shop if it's available")
})
