import { describe, expect, it } from 'vitest'
import { catalog } from '../catalog/index.ts'
import { columns, exportFiles, planUpload, readCsv, sampleCsv, writeCsv } from '../lib/csv.ts'
import { staffLists } from '../lib/lists.ts'
import { goodPin } from '../lib/pin.ts'
import { applyChanges } from '../lib/records.ts'
import { checkChanges } from '../lib/staff-rules.ts'

const TODAY = '2026-12-25'
const plan = (...lines: string[]) => {
  const p = planUpload(['product,brand,type,storage,shop_price,stock,hidden', ...lines].join('\n'), catalog, TODAY)
  if (!p.ok) throw new Error(p.why)
  return p
}

describe('reading a CSV', () => {
  it('knows quotes, line breaks, semicolons, a hidden first mark and empty lines', () => {
    expect(readCsv('\ufeffa,b\r\n"x, ""y""","1\n2"\r\n\r\n,\r\n')).toEqual([['a', 'b'], ['x, "y"', '1\n2']])
    expect(readCsv('a;b\n1,5;2')).toEqual([['a', 'b'], ['1,5', '2']])
  })
  it('never writes a cell a spreadsheet would run', () => expect(writeCsv([['=1+1', '+44 1', 5]])).toBe('\ufeff"\'=1+1","\'+44 1",5\r\n'))
})

describe('an upload', () => {
  it('says row by row what is added, changed, the same or refused', () => {
    const p = plan(
      'iPhone 17,Apple,phone,256 GB,"₹98,500",in,',
      'iPhone 17,Apple,phone,512 GB,"1,18,000",,',
      'Galaxy Z9,samsung,Phone,256GB,50000,low,no',
      'iPhone 17,Apple,phone,256 GB,1,,',
      'iPhone 17e,Apple,phone,256 GB,,,',
      'Pixel 9,Google,phone,,1,,',
      'iPhone 17,Apple,watch,,1,,',
      'iPhone 16,Apple,phone,128 GB,cheap,,',
      'iPhone 16,Apple,phone,128 GB,0,,',
      'iPhone 16,Apple,phone,128 GB,,many,',
      'Plan X,Apple,protection,,900,,',
      'Watch X,Apple,watch,64 GB,900,,',
      ',Apple,phone,,900,,',
    )
    expect(p.rows.map((r) => (r.result === 'refused' ? r.why : r.result))).toEqual(['changed', 'added', 'added', 'twice', 'same', 'badBrand', 'otherKind', 'badPrice', 'badPrice', 'badStock', 'plan', 'badOption', 'noProduct'])
    expect(p.rows[0]).toMatchObject({ line: 2, notes: [{ field: 'shop_price', before: '', after: '98500' }, { field: 'stock', before: 'unknown', after: 'in' }] })
    // Only the good rows would be saved, and the server accepts them.
    expect(p.changes.map((c) => c.id)).toEqual(['iphone-17-256-gb', 'iphone-17-512-gb', 'galaxy-z9', 'galaxy-z9-256gb'])
    expect(checkChanges(catalog, p.changes)).toMatchObject({ ok: true })
  })
  it('an empty cell changes nothing, and "none" takes the shop price away', () => {
    const [first] = plan('iPhone 17,Apple,phone,256 GB,98500,,').changes
    const next = applyChanges(catalog, [first!])
    const again = planUpload('product,brand,type,storage,shop_price\niPhone 17,Apple,phone,256 GB,', next, TODAY)
    expect(again).toMatchObject({ ok: true, changes: [], rows: [{ result: 'same' }] })
    expect(planUpload('product,brand,type,storage,shop_price\niPhone 17,Apple,phone,256 GB,none', next, TODAY)).toMatchObject({ changes: [{ after: { shopPrice: null } }] })
  })
  it('follows a renamed product, and gives its old name to a new one', () => {
    const renamed = { ...catalog, products: catalog.products.map((p) => (p.id === 'iphone-17' ? { ...p, name: 'iPhone 17 (2025)' } : p)) }
    const p = planUpload('product,brand,type,storage,shop_price\niPhone 17 (2025),Apple,phone,256 GB,98500\niPhone 17,Apple,phone,256 GB,99500', renamed, TODAY)
    expect(p.ok && p.changes.map((c) => c.id)).toEqual(['iphone-17-256-gb', 'iphone-17-2', 'iphone-17-2-256-gb'])
  })
  it('counts empty rows, so the row numbers match the spreadsheet', () => {
    expect(plan('', 'iPhone 17,Apple,phone,256 GB,98500,,', ',,,,,,', 'Pixel 9,Google,phone,,1,,').rows.map((r) => r.line)).toEqual([3, 5])
  })
  it('refuses a file that is empty, too long or without the needed columns', () => {
    expect(planUpload('', catalog, TODAY)).toMatchObject({ ok: false, why: 'empty' })
    expect(planUpload('product,price\nx,1', catalog, TODAY)).toMatchObject({ ok: false, why: 'columns', value: 'brand, type' })
    expect(planUpload(`product,brand,type\n${'x,Apple,phone\n'.repeat(1001)}`, catalog, TODAY)).toMatchObject({ ok: false, why: 'tooMany' })
  })
  it('the sample file works, and an exported file uploaded again changes nothing', () => {
    expect(planUpload(sampleCsv(), catalog, TODAY)).toMatchObject({ rows: [{ result: 'added' }, { result: 'added' }] })
    expect(readCsv(sampleCsv())[0]).toEqual([...columns])
    const again = planUpload(exportFiles(catalog).products!, catalog, TODAY)
    expect(again.ok && [...new Set(again.rows.map((r) => r.result))]).toEqual(['same'])
    expect(again.ok && again.ignored).toContain('brand_price')
  })
  it('exports every part of the data', () => {
    const files = exportFiles(catalog)
    expect(Object.keys(files)).toEqual(['products', 'fits', 'plans', 'offers', 'slides', 'shop'])
    expect(readCsv(files.offers!)).toHaveLength(catalog.offers.length + 1)
    expect(readCsv(files.products!)).toHaveLength(catalog.variants.length + 1)
  })
})

describe('the lists', () => {
  const c = structuredClone(catalog)
  const o = c.offers.filter((x) => !x.sample)
  o[0]!.end = '2026-12-25'; o[1]!.end = '2027-01-01'; o[2]!.end = '2027-01-02'; o[3]!.end = '2026-12-24'
  const v = (id: string) => c.variants.find((x) => x.id === id)!
  v('iphone-17-256-gb').updatedAt = '2026-11-24'
  v('iphone-17e-256-gb').updatedAt = '2026-11-25'
  v('iphone-17-256-gb').brandPrice!.readOn = '2026-12-17'
  v('iphone-17e-256-gb').brandPrice!.readOn = '2026-12-18'
  const lists = staffLists(c, TODAY)
  const ids = (rows: { variant: { id: string } }[]) => rows.map((r) => r.variant.id)
  it('offers ending in 7 days, and ended', () => {
    const soon = lists.endingSoon.map((x) => x.id)
    expect(soon).toEqual(expect.arrayContaining([o[0]!.id, o[1]!.id]))
    expect(soon).not.toContain(o[2]!.id)
    expect(soon).not.toContain(o[3]!.id)
    expect(lists.ended.map((x) => x.id)).toContain(o[3]!.id)
    expect(lists.ended.map((x) => x.id)).not.toContain(o[0]!.id)
  })
  it('prices not updated for 30 days, and brand prices older than 7', () => {
    expect(ids(lists.notUpdated)).toContain('iphone-17-256-gb')
    expect(ids(lists.notUpdated)).not.toContain('iphone-17e-256-gb')
    expect(ids(lists.oldBrandPrice)).toContain('iphone-17-256-gb')
    expect(ids(lists.oldBrandPrice)).not.toContain('iphone-17e-256-gb')
  })
  it('products with no price, but not hidden ones', () => {
    expect(ids(lists.noPrice)).toContain('iphone-15-128-gb')
    c.products.find((p) => p.id === 'iphone-15')!.active = false
    expect(ids(staffLists(c, TODAY).noPrice)).not.toContain('iphone-15-128-gb')
  })
})

it('a PIN needs at least 6 digits and must not be too easy', () => {
  for (const bad of ['12345', '48021', 'abcdef', '111111', '123456', '987654', '48 219', '']) expect(goodPin(bad), bad).toBe(false)
  for (const good of ['480219', '4802193']) expect(goodPin(good)).toBe(true)
})
