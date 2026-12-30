// The one place that says which options each type of product asks for.
// To add a type, add a line here and its name in each file in text/.
export const optionNames = ['storage', 'memory', 'colour', 'size', 'strap', 'connectivity'] as const
export type OptionName = (typeof optionNames)[number]

export const productTypes = {
  phone: { options: ['storage', 'memory', 'colour'] },
  watch: { options: ['size', 'strap', 'connectivity', 'colour'] },
  tablet: { options: ['storage', 'size', 'connectivity', 'colour'] },
  computer: { options: ['memory', 'storage', 'size', 'colour'] },
  audio: { options: ['colour'] },
  accessory: { options: ['colour', 'size'] },
  protection: { options: [] },
} as const satisfies Record<string, { options: readonly OptionName[] }>

export type ProductType = keyof typeof productTypes
export const productTypeNames = Object.keys(productTypes) as [ProductType, ...ProductType[]]

export function optionsFor(type: ProductType): readonly OptionName[] {
  return productTypes[type].options
}
