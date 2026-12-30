import { optionNames, optionsFor, productTypeNames, type OptionName, type ProductType } from './product-types.ts'
import { change, kinds, rowsOf, type Change } from './records.ts'
import type { Catalog, Product, Variant } from './schema.ts'
import { slug } from './slug.ts'

/** Reads commas, semicolons or tabs, quotes, and line breaks inside quotes. */
export const readCsv = (text: string): string[][] => readLines(text).map((l) => l.cells)

/** The same, with the row number a spreadsheet shows. Empty rows are left out but still counted. */
function readLines(text: string): { line: number; cells: string[] }[] {
  const source = text.replace(/^\ufeff/, '')
  const first = source.split(/\r?\n/, 1)[0]!
  const comma = [',', ';', '\t'].sort((a, b) => first.split(b).length - first.split(a).length)[0]!
  const rows: string[][] = [[]]
  let cell = ''
  let quoted = false
  const endCell = () => { rows.at(-1)!.push(cell); cell = '' }
  for (let i = 0; i < source.length; i++) {
    const c = source[i]!
    if (quoted) {
      if (c !== '"') cell += c
      else if (source[i + 1] === '"') { cell += '"'; i++ }
      else quoted = false
    } else if (c === '"' && cell === '') quoted = true
    else if (c === comma) endCell()
    else if (c === '\n') { endCell(); rows.push([]) }
    else if (c !== '\r') cell += c
  }
  endCell()
  return rows.map((cells, i) => ({ line: i + 1, cells })).filter((r) => r.cells.some((v) => v.trim() !== ''))
}

/** A cell that starts like a formula gets a ' in front, so a spreadsheet never runs it. */
const guard = (v: string) => (/^[=+\-@\t]/.test(v) ? `'${v}` : v)
const unguard = (v: string) => v.trim().replace(/^'(?=[=+\-@\t])/, '')
export const writeCsv = (rows: (string | number | boolean | null | undefined)[][]) =>
  `\ufeff${rows.map((r) => r.map((v) => (typeof v === 'number' ? String(v) : `"${guard(String(v ?? '')).replaceAll('"', '""')}"`)).join(',')).join('\r\n')}\r\n`

export const columns = ['product', 'brand', 'type', 'family', ...optionNames, 'shop_price', 'stock', 'hidden', 'staff_note'] as const
type Column = (typeof columns)[number]
const MUST_HAVE = ['product', 'brand', 'type'] as const
export const MOST_ROWS = 1000

export const refusals = ['noProduct', 'badBrand', 'badType', 'plan', 'badOption', 'badPrice', 'badStock', 'badHidden', 'twice', 'otherKind', 'tooLong'] as const
export type Refusal = (typeof refusals)[number]
export type UploadRow = { line: number; name: string } & (
  | { result: 'added' | 'changed'; notes: { field: string; before: string; after: string }[] }
  | { result: 'same' }
  | { result: 'refused'; why: Refusal; value: string }
)
export type Upload =
  | { ok: true; rows: UploadRow[]; changes: Change[]; ignored: string[] }
  | { ok: false; why: 'empty' | 'columns' | 'tooMany'; value: string }

const optionText = (v: Pick<Variant, 'options'>) => v.options.map((o) => o.value).join(', ')
const optionKey = (options: Variant['options']) => options.map((o) => `${o.name}=${slug(o.value)}`).sort().join('&')
const yes = ['yes', 'y', 'true', '1']
const no = ['no', 'n', 'false', '0']

/** Works out what a file would do. It saves nothing. An empty cell leaves things as they are. */
export function planUpload(text: string, catalog: Catalog, today: string): Upload {
  const [first, ...lines] = readLines(text)
  const head = first?.cells
  if (!head || lines.length === 0) return { ok: false, why: 'empty', value: '' }
  if (lines.length > MOST_ROWS) return { ok: false, why: 'tooMany', value: String(MOST_ROWS) }
  const names = head.map((h) => h.trim().toLowerCase().replaceAll(' ', '_'))
  const missing = MUST_HAVE.filter((c) => !names.includes(c))
  if (missing.length) return { ok: false, why: 'columns', value: missing.join(', ') }

  // Found by its name now, because an id never changes, even when the name does.
  const products = new Map(catalog.products.map((p) => [slug(p.name), p]))
  const ids = new Set(catalog.products.map((p) => p.id))
  const variants = [...catalog.variants]
  const changes = new Map<string, Change>()
  const seen = new Set<string>()
  const put = (c: Change) => changes.set(`${c.kind} ${c.id}`, c)

  const rows = lines.map(({ line, cells }): UploadRow => {
    const get = (c: Column) => unguard(cells[names.indexOf(c)] ?? '')
    const name = get('product')
    const refuse = (why: Refusal, value = ''): UploadRow => ({ line, name, result: 'refused', why, value })
    const wanted = slug(name)
    if (!wanted) return refuse('noProduct', name)
    if (cells.some((c) => c.length > 500)) return refuse('tooLong')
    const brand = (['Apple', 'Samsung'] as const).find((b) => b.toLowerCase() === get('brand').toLowerCase())
    if (!brand) return refuse('badBrand', get('brand'))
    const type = productTypeNames.find((t) => t === get('type').toLowerCase()) as ProductType | undefined
    if (!type) return refuse('badType', get('type'))

    const wrongOption = optionNames.find((o) => get(o) && !optionsFor(type).includes(o))
    if (wrongOption) return refuse('badOption', wrongOption)
    const options = optionsFor(type).filter((o) => get(o)).map((o: OptionName) => ({ name: o, value: get(o) }))

    const typedPrice = get('shop_price').toLowerCase()
    const plain = typedPrice.replace(/^(₹|rs\.?|inr)\s*/, '').replaceAll(',', '').replace(/\.0+$/, '')
    if (typedPrice && typedPrice !== 'none' && !(/^\d{1,9}$/.test(plain) && Number(plain) > 0)) return refuse('badPrice', get('shop_price'))
    const typedStock = get('stock').toLowerCase()
    const stock = (['in', 'low', 'out', 'unknown'] as const).find((s) => s === typedStock)
    if (typedStock && !stock) return refuse('badStock', get('stock'))
    const typedHidden = get('hidden').toLowerCase()
    if (typedHidden && !yes.includes(typedHidden) && !no.includes(typedHidden)) return refuse('badHidden', get('hidden'))

    const key = `${wanted}?${optionKey(options)}`
    if (seen.has(key)) return refuse('twice')
    const oldProduct = products.get(wanted)
    if (oldProduct && (oldProduct.brand !== brand || oldProduct.type !== type)) return refuse('otherKind', `${oldProduct.brand}, ${oldProduct.type}`)
    // A plan also needs its months and days, which are filled in on its own page.
    if (!oldProduct && type === 'protection') return refuse('plan')
    seen.add(key)

    let id = oldProduct?.id ?? wanted
    for (let n = 2; !oldProduct && ids.has(id); n++) id = `${wanted}-${n}`

    const oldVariant = variants.find((v) => v.productId === id && optionKey(v.options) === optionKey(options))
    const product: Product = {
      ...(oldProduct ?? { id, brand, type, family: name, name, photo: null, sample: false, active: true }),
      ...(get('family') ? { family: get('family') } : {}),
      ...(typedHidden ? { active: no.includes(typedHidden) } : {}),
    }
    const variant: Variant = {
      ...(oldVariant ?? { id: newVariantId(id, options, variants), productId: id, options, shopPrice: null, brandPrice: null, sellerPrice: null, stock: 'unknown', updatedAt: today, staffNote: null }),
      ...(typedPrice ? { shopPrice: typedPrice === 'none' ? null : Number(plain) } : {}),
      ...(stock ? { stock } : {}),
      ...(get('staff_note') ? { staffNote: get('staff_note') } : {}),
    }
    const notes = [
      ['family', oldProduct?.family, product.family],
      ['shop_price', oldVariant?.shopPrice ?? '', variant.shopPrice ?? ''],
      ['stock', oldVariant?.stock, variant.stock],
      ['hidden', oldProduct ? String(!oldProduct.active) : 'false', String(!product.active)],
      ['staff_note', oldVariant?.staffNote ?? '', variant.staffNote ?? ''],
    ].map(([field, before, after]) => ({ field: String(field), before: String(before ?? ''), after: String(after) })).filter((n) => n.before !== n.after)
    const full = [product.name, optionText(variant)].filter(Boolean).join(', ')
    if (oldVariant && oldProduct && notes.length === 0) return { line, name: full, result: 'same' }

    if (JSON.stringify(product) !== JSON.stringify(oldProduct)) put(change('products', product))
    put(change('variants', variant))
    products.set(wanted, product)
    ids.add(id)
    if (!oldVariant) variants.push(variant)
    return { line, name: full, result: oldVariant ? 'changed' : 'added', notes }
  })
  return { ok: true, rows, changes: [...changes.values()], ignored: head.filter((_, i) => names[i] && !(columns as readonly string[]).includes(names[i]!)) }
}

/** An id nobody has yet. */
export function newVariantId(productId: string, options: Variant['options'], taken: Pick<Variant, 'id'>[]): string {
  const base = [productId, slug(options.map((o) => o.value).join(' '))].filter(Boolean).join('-')
  let id = base
  for (let n = 2; taken.some((v) => v.id === id); n++) id = `${base}-${n}`
  return id
}

export const sampleCsv = () =>
  writeCsv([
    [...columns],
    ['Sample Phone X', 'Samsung', 'phone', 'Sample Phone', '256 GB', '8 GB', 'Black', '', '', '', 24999, 'in', 'no', 'Example row. Delete it before you upload.'],
    ['Sample Case X', 'Apple', 'accessory', 'Sample Case', '', '', 'Clear', '', '', '', 999, 'low', 'no', ''],
  ])

/** Every part of the data, as files. The products file can be changed and uploaded again. */
export function exportFiles(catalog: Catalog): Record<string, string> {
  const extra = ['brand_price', 'brand_price_from', 'brand_price_read_on', 'brand_price_link', 'seller_price', 'seller', 'seller_price_read_on', 'seller_price_link', 'price_updated'] as const
  const byId = new Map(catalog.products.map((p) => [p.id, p]))
  const files: Record<string, string> = {
    products: writeCsv([
      [...columns, ...extra],
      ...catalog.variants.map((v) => {
        const p = byId.get(v.productId)!
        return [p.name, p.brand, p.type, p.family, ...optionNames.map((o) => v.options.find((x) => x.name === o)?.value), v.shopPrice, v.stock, p.active ? 'no' : 'yes', v.staffNote,
          v.brandPrice?.amount, v.brandPrice?.source, v.brandPrice?.readOn, v.brandPrice?.link, v.sellerPrice?.amount, v.sellerPrice?.seller, v.sellerPrice?.readOn, v.sellerPrice?.link, v.updatedAt]
      }),
    ]),
  }
  for (const kind of kinds.filter((k) => k !== 'products' && k !== 'variants')) {
    const rows = rowsOf(catalog, kind) as Record<string, unknown>[]
    const heads = [...new Set(rows.flatMap((r) => Object.keys(r)))]
    files[kind] = writeCsv([heads, ...rows.map((r) => heads.map((h) => { const v = r[h]; return v !== null && typeof v === 'object' ? JSON.stringify(v) : (v as string) }))])
  }
  return files
}
