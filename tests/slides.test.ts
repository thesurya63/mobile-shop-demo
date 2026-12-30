import { existsSync, statSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { catalog } from '../catalog/index.ts'
import { publicCatalog } from '../lib/public.ts'
import { liveSlides, mayLoadClip, MOST_CLIP, MOST_PICTURE } from '../lib/slides.ts'
import type { Catalog } from '../lib/schema.ts'

const TODAY = '2026-12-25'
const ids = (change: (c: Catalog) => void = () => {}, today = TODAY) => {
  const c = structuredClone(catalog)
  change(c)
  return liveSlides(publicCatalog(c, today), today).map((s) => s.slide.id)
}
const all = ['iphone-17-no-interest', 'iphone-17-ways-to-pay', 'galaxy-s26']
const withoutFirst = all.slice(1)
const offer = (c: Catalog) => c.offers.find((o) => o.id === 'bajaj-0-0-24')!

describe('the banner slides', () => {
  it('show in order, with accessories left out until the shop lists some', () => {
    expect(ids()).toEqual(all)
    expect(ids((c) => { c.products.find((p) => p.type === 'accessory')!.sample = false })).toEqual([all[0], all[1], 'what-fits', all[2]])
  })
  it.each<[string, (c: Catalog) => void]>([
    ['is not cleared', (c) => { offer(c).okToTell = false }],
    ['has interest', (c) => { offer(c).yearlyRatePercent = 12 }],
    ['has an interest rate nobody knows', (c) => { offer(c).yearlyRatePercent = null }],
    ['has ended', (c) => { offer(c).end = '2026-12-24' }],
    ['has not started', (c) => { offer(c).start = '2026-12-26' }],
    ['works somewhere else', (c) => { offer(c).where = 'not_known' }],
    ['is for another product', (c) => { offer(c).appliesTo = { by: 'products', ids: ['iphone-17e'] } }],
    ['is gone', (c) => { c.offers = c.offers.filter((o) => o.id !== 'bajaj-0-0-24') }],
    ['has no price to work from', (c) => { for (const v of c.variants) if (v.productId === 'iphone-17') v.shopPrice = v.brandPrice = v.sellerPrice = null }],
  ])('the no interest slide goes when its offer %s', (_, change) => expect(ids(change)).toEqual(withoutFirst))
  it('the offer still shows on its last day', () => expect(ids((c) => { offer(c).end = TODAY })).toEqual(all))
  it('a slide goes with its product, or after its own last day', () => {
    expect(ids((c) => { c.products.find((p) => p.id === 'galaxy-s26')!.active = false })).toEqual(all.slice(0, 2))
    expect(ids((c) => { c.slides.find((s) => s.id === 'galaxy-s26')!.end = '2026-12-24' })).toEqual(all.slice(0, 2))
  })
  it('takes its amounts from lib/emi.ts', () => {
    const [first] = liveSlides(publicCatalog(catalog, TODAY), TODAY)
    expect(first!.emi!.amounts).toMatchObject({ monthly: 4163, months: 24, today: 0, interest: 0, fee: null })
  })
  it('says "no interest" only on a slide linked to an offer', () => {
    for (const s of catalog.slides.filter((s) => s.link.to !== 'offer')) expect(`${s.words.en} ${s.words.te}`).not.toMatch(/interest|వడ్డీ/i)
  })
  it('pictures are under 120 KB and clips under 1.5 MB', () => {
    for (const s of catalog.slides.filter((s) => !s.sample))
      for (const [file, most] of [[s.picture, MOST_PICTURE], [s.clip, MOST_CLIP]] as const) {
        if (!file) continue
        expect(existsSync(`public${file}`), file).toBe(true)
        expect(statSync(`public${file}`).size, file).toBeLessThan(most)
      }
  })
  it('loads a clip only on a connection known to be fast', () => {
    expect(mayLoadClip({ effectiveType: '4g', saveData: false })).toBe(true)
    for (const slow of [undefined, {}, { effectiveType: '3g' }, { effectiveType: 'slow-2g' }, { effectiveType: '4g', saveData: true }]) expect(mayLoadClip(slow)).toBe(false)
  })
})
