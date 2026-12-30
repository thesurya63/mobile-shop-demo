import { describe, expect, it } from 'vitest'
import { catalog } from '../catalog/index.ts'
import { shop } from '../catalog/shop.ts'
import { bestDeals, cardEmi } from '../lib/deals.ts'
import { isLive } from '../lib/offers.ts'
import { publicCatalog } from '../lib/public.ts'
import { runTool } from '../lib/tools.ts'

const TODAY = '2026-12-26'
const c = publicCatalog(catalog, TODAY, true)

describe('hot deals', () => {
  it('are the largest live offer of each kind, on different phones', () => {
    const deals = bestDeals(c, TODAY)
    expect(deals.map((d) => [d.kind, d.size])).toEqual([['noInterest', 24], ['cashback', 5000], ['bonus', 10000]])
    expect(new Set(deals.map((d) => d.product.id)).size).toBe(3)
    for (const d of deals) expect(isLive(catalog.offers.find((o) => o.id === d.offer.id)!, TODAY)).toBe(true)
  })
  it('are none before the offers begin', () => expect(bestDeals(c, '2026-12-01')).toEqual([]))
})

it('a card shows the lowest monthly amount with nothing paid first, and none without an offer', () => {
  const of = (id: string) => cardEmi(c, c.variants.find((v) => v.productId === id)!, TODAY)
  expect(of('iphone-17')).toMatchObject({ amounts: { monthly: 4163, downPayment: 0 }, offer: { months: 24 } })
  expect([of('iphone-15'), of('galaxy-s26')]).toEqual([null, null])
})

it('the assistant does not make up an address or times, for a real shop or this sample one', () => {
  expect(runTool({ ...c, shop }, 'shop_details', {}, TODAY).data).toHaveProperty('problem')
  const said = JSON.stringify(runTool({ ...c, shop: { ...shop, sample: false } }, 'shop_details', {}, TODAY).data)
  expect(said).toContain('Not known')
  expect(said).not.toContain('null')
})
