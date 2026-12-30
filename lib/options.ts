import { optionsFor, type OptionName, type ProductType } from './product-types.ts'
import type { Variant } from './schema.ts'
import { slug } from './slug.ts'

type HasOptions = Pick<Variant, 'options'>

const valueOf = (v: HasOptions, name: OptionName) => v.options.find((o) => o.name === name)?.value

/** The options to ask for, in the settings file's order, with the values this product really has. */
export function choicesFor(type: ProductType, variants: HasOptions[]): { name: OptionName; values: string[] }[] {
  return optionsFor(type)
    .map((name) => ({ name, values: [...new Set(variants.map((v) => valueOf(v, name)).filter((v) => v !== undefined))] }))
    .filter((choice) => choice.values.length > 0)
}

/** The variant with the new value that keeps the most of what was already chosen. */
export function pickVariant<V extends HasOptions>(variants: V[], current: V, name: OptionName, value: string): V {
  const kept = (v: V) => current.options.filter((o) => o.name !== name && valueOf(v, o.name) === o.value).length
  return variants.filter((v) => valueOf(v, name) === value).reduce((best, v) => (kept(v) > kept(best) ? v : best))
}

/** Options as they appear in a link, such as storage=256-gb. */
export function toLinkOptions(variant: HasOptions): [OptionName, string][] {
  return variant.options.map((o) => [o.name, slug(o.value)])
}

/** The variant that best matches a link. A link with old or wrong options still opens the product. */
export function fromLinkOptions<V extends HasOptions>(variants: V[], params: URLSearchParams): V | undefined {
  const matches = (v: V) => v.options.filter((o) => params.get(o.name) === slug(o.value)).length
  return variants.length ? variants.reduce((best, v) => (matches(v) > matches(best) ? v : best)) : undefined
}
