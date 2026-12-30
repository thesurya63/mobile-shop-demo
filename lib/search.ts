import { ignoredWords, searchWords } from '../text/index.ts'
import type { OptionName, ProductType } from './product-types.ts'
import type { Product, PublicCatalog } from './schema.ts'

export type Query = {
  text?: string
  brand?: Product['brand']
  type?: ProductType
  options?: Partial<Record<OptionName, string>>
}
export type Found = { product: Product; variantIds: string[] }

/** Splits text into words the same way for the list and for what people type. */
export function toWords(text: string): string[] {
  const clean = text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\u200b-\u200d]/g, '')
    .replaceAll('+', ' plus ')
    .replace(/\bi[ -]phone/g, 'iphone')
    .replace(/(\d+)\s*(gb|tb|mm|inch)\b/g, ' $1$2 ')
    .replace(/([a-z]{3,})(\d)/g, '$1 $2')
    .replace(/(\d)(pro|max|plus|ultra|fe)/g, '$1 $2')
    .replace(/(pro)(max)/g, '$1 $2')
    .replace(/\bs (\d\d)\b/g, 's$1')
    .replace(/\b(\d\d) e\b/g, '$1e')
  return clean.match(/[\p{L}\p{M}\p{N}]+/gu) ?? []
}

/** Words that sound alike get the same key, so "ifone" equals "iphone". */
const soundKey = (word: string) => word.replaceAll('ph', 'f').replaceAll('ck', 'k').replace(/([a-z])\1/g, '$1')

/** How many letters must change, counting two swapped letters as one change. */
export function distance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)])
  for (let j = 0; j <= b.length; j++) d[0]![j] = j
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const same = a[i - 1] === b[j - 1] ? 0 : 1
      let best = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + same)
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) best = Math.min(best, d[i - 2]![j - 2]! + 1)
      d[i]![j] = best
    }
  }
  return d[a.length]![b.length]!
}

const synonyms = new Map(Object.entries(searchWords).map(([word, means]) => [toWords(word).join(''), means]))
const ignored = new Set(ignoredWords.flatMap(toWords))

/** Finds the list's word for a typed word. Words with a number must match exactly. */
function resolve(word: string, known: Set<string>): string | null {
  const meaning = synonyms.get(word)
  if (meaning) return meaning
  if (known.has(word)) return word
  if (/\d/.test(word) || word.length < 4) return null

  const key = soundKey(word)
  const allowed = key.length >= 6 ? 2 : 1
  let best: { word: string; off: number } | null = null
  for (const candidate of [...known, ...synonyms.keys()]) {
    if (/\d/.test(candidate) || candidate.length < 4) continue
    const off = distance(key, soundKey(candidate))
    if (off <= allowed && (!best || off < best.off)) best = { word: candidate, off }
  }
  return best && (synonyms.get(best.word) ?? best.word)
}

const sameOption = (a: string, b: string) => toWords(a).join(' ') === toWords(b).join(' ')

/** Every typed word must match. Products whose name matches come first. */
export function search(catalog: PublicCatalog, query: Query): Found[] {
  const rows = catalog.products
    .filter((p) => p.active && (!query.brand || p.brand === query.brand) && (!query.type || p.type === query.type))
    .map((product) => {
      const name = toWords(product.name)
      return {
        product,
        name: new Set(name),
        about: new Set([...name, ...toWords(`${product.family} ${product.brand} ${product.type}`)]),
        variants: catalog.variants
          .filter((v) => v.productId === product.id)
          .filter((v) =>
            Object.entries(query.options ?? {}).every(([key, value]) =>
              v.options.some((o) => o.name === key && sameOption(o.value, value)),
            ),
          )
          .map((v) => ({ id: v.id, words: new Set(v.options.flatMap((o) => toWords(o.value))) })),
      }
    })

  // Spelling is checked against the whole list, so a filter never changes what a word means.
  const known = new Set([
    ...catalog.products.flatMap((p) => toWords(`${p.name} ${p.family} ${p.brand} ${p.type}`)),
    ...catalog.variants.flatMap((v) => v.options.flatMap((o) => toWords(o.value))),
  ])
  // A small word such as "a" counts only when a product's name has it.
  const inNames = new Set(catalog.products.flatMap((p) => toWords(p.name)))
  const wanted = toWords(query.text ?? '')
    .filter((w) => !ignored.has(w) || inNames.has(w))
    .map((w) => resolve(w, known))
  if (wanted.includes(null)) return []
  const words = wanted as string[]

  return rows
    .map((row) => ({
      product: row.product,
      variantIds: row.variants.filter((v) => words.every((w) => row.about.has(w) || v.words.has(w))).map((v) => v.id),
      nameHits: words.filter((w) => row.name.has(w)).length,
      nameLength: row.name.size,
    }))
    .filter((row) => row.variantIds.length > 0)
    .sort((a, b) => b.nameHits - a.nameHits || (words.length ? a.nameLength - b.nameLength : 0))
    .map(({ product, variantIds }) => ({ product, variantIds }))
}
