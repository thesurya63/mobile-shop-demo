import type { Changed, Row } from '../../lib/records.ts'
import type { Catalog, Offer, Product, Shop, Slide, Variant } from '../../lib/schema.ts'
import { date, rupees } from '../format.ts'
import type { StaffText, Language, Text } from '../../text/index.ts'
import { nameWithOptions } from './ListRows.tsx'

type Words = StaffText['history']
export type Difference = { field: string; before: string; after: string }

const money = new Set(['shopPrice', 'brandPrice.amount', 'brandPrice.mrp', 'sellerPrice.amount', 'sellerPrice.mrp', 'fee', 'cashback', 'discount'])
const days = new Set(['updatedAt', 'brandPrice.readOn', 'sellerPrice.readOn', 'start', 'end'])
const pictures = new Set(['photo', 'picture', 'clip'])
const ids = new Set(['appliesTo.ids', 'link.id', 'link.productId'])

/** One level of nested parts becomes names like "brandPrice.amount". Empty parts are left out. */
function flatten(row: Row, prefix = ''): Map<string, unknown> {
  const flat = new Map<string, unknown>()
  for (const [key, value] of Object.entries(row)) {
    if (value === null || value === undefined || (Array.isArray(value) && value.length === 0)) continue
    if (typeof value === 'object' && !Array.isArray(value)) for (const [k, v] of flatten(value as Row, `${key}.`)) flat.set(k, v)
    else flat.set(prefix + key, value)
  }
  return flat
}

/** Turns what history keeps into words staff know. */
export function historyWords(t: Words, text: Text, language: Language, catalog: Catalog, changes: Changed[]) {
  // A thing removed since then can still be named from the entry itself.
  const rows = <T extends Row>(kind: Changed['kind'], now: T[]) =>
    new Map([...changes.filter((c) => c.kind === kind).map((c) => (c.after ?? c.before) as T), ...now].map((r) => [(r as { id: string }).id, r]))
  const products = rows<Product>('products', catalog.products)
  const variants = rows<Variant>('variants', catalog.variants)
  const offers = rows<Offer>('offers', catalog.offers)
  const nameOf = (id: string): string => {
    const variant = variants.get(id)
    return offers.get(id)?.label ?? products.get(id)?.name ?? (variant ? nameWithOptions({ name: products.get(variant.productId)?.name ?? variant.productId }, variant) : id)
  }

  const show = (field: string, value: unknown): string => {
    if (value === undefined) return t.empty
    if (typeof value === 'boolean') return value ? t.yes : t.no
    if (field === 'options') return (value as Variant['options']).map((o) => o.value).join(', ')
    if (field === 'exchangeSteps') return (value as Offer['exchangeSteps']).map((s) => text.exchangeStep(rupees(s.oldPhoneWorthAtLeast), rupees(s.bonus))).join('. ')
    if (Array.isArray(value)) return value.map((v) => show(field, v)).join(', ')
    if (money.has(field)) return rupees(value as number)
    if (days.has(field)) return date(String(value).slice(0, 10), text)
    if (field.endsWith('Percent') || field === 'minPercentOnCard') return `${value as number}%`
    if (pictures.has(field)) return t.aPicture
    if (ids.has(field)) return nameOf(String(value))
    if (field === 'stock' && value === 'unknown') return t.stockUnknown
    const names: Record<string, Record<string, string>> = {
      stock: text.stock, type: text.types, 'appliesTo.types': text.types, 'link.type': text.types, billing: text.billing,
      kind: t.kinds, where: t.where, 'appliesTo.by': t.by, 'link.to': t.to, drawing: t.drawings, toBeChecked: t.languages,
    }
    return names[field]?.[String(value)] ?? String(value)
  }

  return {
    name({ kind, before, after }: Changed): string {
      const row = after ?? before!
      switch (kind) {
        case 'products': return (row as Product).name
        case 'variants': return nameWithOptions({ name: nameOf((row as Variant).productId) }, row as Variant)
        case 'fits': { const { itemId, productId } = row as Catalog['fits'][number]; return t.fits(nameOf(itemId), nameOf(productId)) }
        case 'plans': return t.plan(nameOf((row as Catalog['plans'][number]).productId))
        case 'offers': return t.offer((row as Offer).label)
        case 'slides': return t.slide((row as Slide).words[language as 'en' | 'te'])
        case 'shop': return t.shop + ((row as Shop).name ? `: ${(row as Shop).name}` : '')
      }
    },
    differences({ before, after }: Changed): Difference[] {
      if (!before || !after) return []
      const [old, now] = [flatten(before), flatten(after)]
      return [...new Set([...old.keys(), ...now.keys()])]
        .filter((k) => JSON.stringify(old.get(k)) !== JSON.stringify(now.get(k)))
        .map((k) => ({ field: t.fields[k] ?? k, before: show(k, old.get(k)), after: pictures.has(k) && old.has(k) && now.has(k) ? t.newPicture : show(k, now.get(k)) }))
    },
  }
}
