import { newVariantId } from '../../lib/csv.ts'
import { optionsFor, type OptionName, type ProductType } from '../../lib/product-types.ts'
import { change, type Change } from '../../lib/records.ts'
import { variantSchema, type Catalog, type Plan, type Product, type Variant } from '../../lib/schema.ts'
import { search } from '../../lib/search.ts'
import { slug } from '../../lib/slug.ts'

/** What is typed on the product page. Unlike the saved rows, any part may still be empty. */
export type PriceDraft = { amount: number | null; mrp: number | null; who: string; condition: string; stock: string; readOn: string | null; link: string }
export type VariantDraft = {
  id: string
  options: Partial<Record<OptionName, string>>
  shopPrice: number | null
  stock: Variant['stock']
  staffNote: string
  brandPrice: PriceDraft | null
  sellerPrice: PriceDraft | null
}
export type PlanDraft = { billing: Plan['billing'] | ''; monthsCovered: number | null; daysAfterPurchase: number | null; canJoinLoan: boolean }
export type Draft = {
  name: string
  brand: Product['brand'] | ''
  type: ProductType | ''
  family: string
  active: boolean
  canJoinLoan: boolean
  plan: PlanDraft
  variants: VariantDraft[]
  fits: string[]
}

export const canFit = (type: ProductType | '') => type === 'accessory' || type === 'protection'
export const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

export const emptyPrice = (): PriceDraft => ({ amount: null, mrp: null, who: '', condition: '', stock: '', readOn: null, link: '' })
let made = 0
/** A new row's id has a # until it is saved, so it can never be a real one. */
export const emptyVariant = (): VariantDraft => ({ id: `#${++made}`, options: {}, shopPrice: null, stock: 'unknown', staffNote: '', brandPrice: null, sellerPrice: null })
export const emptyDraft = (): Draft => ({
  name: '', brand: '', type: '', family: '', active: true, canJoinLoan: false,
  plan: { billing: '', monthsCovered: null, daysAfterPurchase: null, canJoinLoan: false },
  variants: [emptyVariant()], fits: [],
})

export function toDraft(c: Catalog, p: Product): Draft {
  const plan = c.plans.find((x) => x.productId === p.id)
  return {
    name: p.name, brand: p.brand, type: p.type, family: p.family, active: p.active, canJoinLoan: p.canJoinLoan ?? false,
    plan: plan ? { billing: plan.billing, monthsCovered: plan.monthsCovered, daysAfterPurchase: plan.daysAfterPurchase, canJoinLoan: plan.canJoinLoan } : emptyDraft().plan,
    variants: c.variants.filter((v) => v.productId === p.id).map((v) => ({
      id: v.id,
      options: Object.fromEntries(v.options.map((o) => [o.name, o.value])),
      shopPrice: v.shopPrice,
      stock: v.stock,
      staffNote: v.staffNote ?? '',
      brandPrice: v.brandPrice && { ...emptyPrice(), amount: v.brandPrice.amount, mrp: v.brandPrice.mrp, who: v.brandPrice.source, readOn: v.brandPrice.readOn, link: v.brandPrice.link ?? '' },
      sellerPrice: v.sellerPrice && { amount: v.sellerPrice.amount, mrp: v.sellerPrice.mrp, who: v.sellerPrice.seller, condition: v.sellerPrice.condition, stock: v.sellerPrice.stock, readOn: v.sellerPrice.readOn, link: v.sellerPrice.link },
    })),
    fits: c.fits.filter((f) => f.itemId === p.id).map((f) => f.productId).sort(),
  }
}

/** The newest data, with only what this person changed put on top. */
export function rebaseFields<T extends object>(base: T, typed: T, now: T): T {
  return Object.fromEntries(Object.entries(now).map(([key, value]) => {
    const k = key as keyof T
    return [key, same(base[k], typed[k]) ? value : typed[k]]
  })) as T
}
export function rebase(base: Draft, typed: Draft, now: Draft): Draft {
  const find = (d: Draft, id: string) => d.variants.find((v) => v.id === id)
  return {
    ...rebaseFields(base, typed, now),
    plan: rebaseFields(base.plan, typed.plan, now.plan),
    variants: [
      ...now.variants.flatMap((v) => {
        const [old, mine] = [find(base, v.id), find(typed, v.id)]
        return !old ? [v] : mine ? [rebaseFields(old, mine, v)] : []
      }),
      ...typed.variants.filter((v) => !find(base, v.id) && !find(now, v.id)),
    ],
    fits: [...now.fits.filter((id) => !base.fits.includes(id) || typed.fits.includes(id)), ...typed.fits.filter((id) => !base.fits.includes(id) && !now.fits.includes(id))].sort(),
  }
}

export type Fault = { variant?: string } & (
  | { why: 'name' | 'letters' | 'taken' | 'brand' | 'type' | 'family' | 'sameOptions' | 'shopPrice' | 'billing' | 'months' | 'days' }
  | { why: 'amount' | 'mrp' | 'who' | 'condition' | 'sellerStock' | 'readOn' | 'link'; block: 'brandPrice' | 'sellerPrice' }
  | { why: 'onlyOffer'; offer: string }
)
export type Built = { faults: Fault[] } | { id: string; draft: Draft; changes: Change[] }

function checkPrice(block: 'brandPrice' | 'sellerPrice', p: PriceDraft, today: string): Fault[] {
  const whys: Extract<Fault, { block: string }>['why'][] = []
  if (!p.amount) whys.push('amount')
  if (p.mrp === 0) whys.push('mrp')
  if (!p.who.trim()) whys.push('who')
  if (!p.readOn || p.readOn > today) whys.push('readOn')
  const link = p.link.trim()
  if ((link || block === 'sellerPrice') && !variantSchema.shape.sellerPrice.unwrap().shape.link.safeParse(link).success) whys.push('link')
  if (block === 'sellerPrice' && !p.condition.trim()) whys.push('condition')
  if (block === 'sellerPrice' && !p.stock.trim()) whys.push('sellerStock')
  return whys.map((why) => ({ why, block }))
}

/** Turns the page into rows to save: only those that differ. Gives what is still wrong when it cannot. */
export function build(c: Catalog, productId: string | null, typed: Draft, today: string): Built {
  const faults: Fault[] = []
  const name = typed.name.trim()
  const id = productId ?? slug(name)
  const { brand, type } = typed
  if (!name) faults.push({ why: 'name' })
  else if (!id || (!productId && id === 'new')) faults.push({ why: 'letters' })
  else if (!productId && c.products.some((p) => p.id === id)) faults.push({ why: 'taken' })
  if (!brand) faults.push({ why: 'brand' })
  if (!type) faults.push({ why: 'type' })
  if (productId && !typed.family.trim()) faults.push({ why: 'family' })
  if (!brand || !type || faults.length) return { faults }

  const allowed = optionsFor(type)
  const seen = new Set<string>()
  const taken: Pick<Variant, 'id'>[] = [...c.variants]
  const variants = typed.variants.map((v): Variant => {
    const old = c.variants.find((x) => x.id === v.id)
    const names = [...(old?.options.map((o) => o.name) ?? []), ...allowed].filter((n, i, all) => all.indexOf(n) === i && allowed.includes(n))
    const options = names.flatMap((n) => { const value = v.options[n]?.trim(); return value ? [{ name: n, value }] : [] })
    const key = options.map((o) => `${o.name}=${slug(o.value) || o.value}`).sort().join('&')
    if (seen.has(key)) faults.push({ variant: v.id, why: 'sameOptions' })
    seen.add(key)
    if (v.shopPrice === 0) faults.push({ variant: v.id, why: 'shopPrice' })
    for (const block of ['brandPrice', 'sellerPrice'] as const) if (v[block]) faults.push(...checkPrice(block, v[block], today).map((f) => ({ ...f, variant: v.id })))
    const b = v.brandPrice
    const s = v.sellerPrice
    const row: Variant = {
      ...(old ?? { id: newVariantId(id, options, taken), productId: id, updatedAt: today }),
      options,
      shopPrice: v.shopPrice,
      brandPrice: b && { amount: b.amount!, mrp: b.mrp, source: b.who.trim(), readOn: b.readOn!, link: b.link.trim() || null },
      sellerPrice: s && { amount: s.amount!, mrp: s.mrp, seller: s.who.trim(), condition: s.condition.trim(), stock: s.stock.trim(), link: s.link.trim(), readOn: s.readOn! },
      stock: v.stock,
      staffNote: v.staffNote.trim() || null,
    }
    if (!old) taken.push(row)
    return row
  })

  const gone = productId ? c.variants.filter((v) => v.productId === productId && !variants.some((x) => x.id === v.id)).map((v) => v.id) : []
  const offers = c.offers.flatMap((o) => {
    if (o.appliesTo.by !== 'variants' || !o.appliesTo.ids.some((x) => gone.includes(x))) return []
    const ids = o.appliesTo.ids.filter((x) => !gone.includes(x))
    if (ids.length === 0) faults.push({ why: 'onlyOffer', offer: o.label })
    return [{ ...o, appliesTo: { ...o.appliesTo, ids } }]
  })

  const { plan } = typed
  if (type === 'protection') {
    if (!plan.billing) faults.push({ why: 'billing' })
    if (!plan.monthsCovered) faults.push({ why: 'months' })
    if (plan.daysAfterPurchase === null) faults.push({ why: 'days' })
  }
  if (faults.length) return { faults }

  const oldProduct = c.products.find((p) => p.id === id)
  const canJoinLoan = type === 'accessory' && typed.canJoinLoan
  const product: Product = {
    ...(oldProduct ?? { id, brand, type, photo: null, sample: false }),
    name,
    family: typed.family.trim() || name,
    active: typed.active,
    ...(canJoinLoan || oldProduct?.canJoinLoan !== undefined ? { canJoinLoan } : {}),
  }
  const changes: Change[] = []
  if (!oldProduct || Object.entries(product).some(([k, v]) => v !== oldProduct[k as keyof Product])) changes.push(change('products', product))
  for (const v of variants) {
    const old = c.variants.find((x) => x.id === v.id)
    if (!old || Object.entries(v).some(([k, value]) => !same(value, old[k as keyof Variant]))) changes.push(change('variants', v))
  }
  for (const variant of gone) changes.push({ kind: 'variants', id: variant, after: null })
  for (const o of offers) changes.push(change('offers', o))
  if (type === 'protection') {
    const row: Plan = { productId: id, billing: plan.billing as Plan['billing'], monthsCovered: plan.monthsCovered!, daysAfterPurchase: plan.daysAfterPurchase!, canJoinLoan: plan.billing !== 'monthly' && plan.canJoinLoan }
    const old = c.plans.find((p) => p.productId === id)
    if (!old || Object.entries(row).some(([k, v]) => v !== old[k as keyof Plan])) changes.push(change('plans', row))
  }
  if (canFit(type)) {
    const old = c.fits.filter((f) => f.itemId === id).map((f) => f.productId)
    for (const productId of old.filter((x) => !typed.fits.includes(x))) changes.push({ kind: 'fits', id: `${id}>${productId}`, after: null })
    for (const productId of typed.fits.filter((x) => !old.includes(x))) changes.push(change('fits', { itemId: id, productId }))
  }
  return { id, changes, draft: { ...typed, variants: typed.variants.map((v, i) => ({ ...v, id: variants[i]!.id })) } }
}

/** The customers' search, for staff: hidden products are found too. */
export function findProducts(c: Catalog, text: string): { product: Product; variants: Variant[] }[] {
  const products = new Map(c.products.map((p) => [p.id, p]))
  const variants = new Map(c.variants.map((v) => [v.id, v]))
  return search({ ...c, products: c.products.map((p) => ({ ...p, active: true })) }, { text })
    .map((f) => ({ product: products.get(f.product.id)!, variants: f.variantIds.map((id) => variants.get(id)!) }))
}
