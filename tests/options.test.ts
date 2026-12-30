import { expect, it } from 'vitest'
import { catalog } from '../catalog/index.ts'
import { choicesFor, fromLinkOptions, pickVariant, toLinkOptions } from '../lib/options.ts'
import { lowestPriced } from '../lib/price.ts'

const of = (id: string) => catalog.variants.filter((v) => v.productId === id)
const watch = of('sample-watch-a')
const from = (id: string, query: string) => fromLinkOptions(of(id), new URLSearchParams(query))?.id

it('asks only for options the product has, in the settings order', () => {
  expect(choicesFor('watch', watch).map((c) => c.name)).toEqual(['size', 'strap', 'connectivity', 'colour'])
  expect(choicesFor('phone', of('iphone-17'))).toEqual([{ name: 'storage', values: ['256 GB'] }])
  expect(choicesFor('phone', of('galaxy-s23'))).toEqual([])
  expect(choicesFor('protection', of('sample-plan-a'))).toEqual([])
})
it('choosing one option always lands on a real variant, keeping what it can', () => {
  expect(pickVariant(watch, watch[0]!, 'size', '46 mm').id).toBe('sample-watch-a-2')
  const make = (storage: string, colour: string) => ({ options: [{ name: 'storage' as const, value: storage }, { name: 'colour' as const, value: colour }] })
  const list = [make('1', 'Black'), make('2', 'Black'), make('2', 'Blue'), make('1', 'Blue')]
  expect(pickVariant(list, list[3]!, 'storage', '2')).toBe(list[2])
})
it('every variant survives being shared as a link', () => {
  for (const v of catalog.variants) expect(from(v.productId, new URLSearchParams(toLinkOptions(v)).toString())).toBe(v.id)
})
it('a link with old or wrong options still opens the product', () => {
  expect(from('sample-phone-a', 'storage=9-tb')).toBe('sample-phone-a-1')
  expect(from('sample-phone-a', 'storage=512-gb&colour=pink')).toBe('sample-phone-a-2')
  expect(from('nothing', '')).toBeUndefined()
})
it('finds the lowest shown price, skipping missing ones', () => {
  expect(lowestPriced(of('galaxy-s26-ultra'))?.id).toBe('galaxy-s26-ultra-256-gb')
  expect(lowestPriced(of('iphone-15'))).toBeNull()
})
