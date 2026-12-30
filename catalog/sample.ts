// Invented data, marked SAMPLE on screen. No name, price or offer here is real.
import type { OptionName, ProductType } from '../lib/product-types.ts'
import type { Catalog, Offer, Product, Variant } from '../lib/schema.ts'
import { slug } from '../lib/slug.ts'

const UPDATED = '2026-12-25'
type Options = Partial<Record<OptionName, string>>
type Row = [name: string, brand: Product['brand'], type: ProductType, variants: [price: number | null, options: Options, stock?: Variant['stock']][]]

const rows: Row[] = [
  ['Sample Phone A', 'Apple', 'phone', [
    [80000, { storage: '256 GB', memory: '8 GB', colour: 'Black' }],
    [100000, { storage: '512 GB', memory: '8 GB', colour: 'White' }, 'low'],
  ]],
  ['Sample Phone B', 'Apple', 'phone', [[60000, { storage: '128 GB', memory: '8 GB', colour: 'Blue' }]]],
  ['Sample Phone C', 'Apple', 'phone', [[null, { storage: '256 GB', memory: '8 GB', colour: 'Black' }]]],
  ['Sample Phone D', 'Samsung', 'phone', [
    [70000, { storage: '256 GB', memory: '12 GB', colour: 'Grey' }],
    [85000, { storage: '512 GB', memory: '12 GB', colour: 'Grey' }],
  ]],
  ['Sample Phone E', 'Samsung', 'phone', [[50000, { storage: '256 GB', memory: '8 GB', colour: 'Green' }, 'out']]],
  ['Sample Phone F', 'Samsung', 'phone', [[40000, { storage: '128 GB', memory: '8 GB', colour: 'Black' }, 'low']]],

  ['Sample Watch A', 'Apple', 'watch', [
    [40000, { size: '42 mm', strap: 'Sport', connectivity: 'GPS', colour: 'Black' }],
    [50000, { size: '46 mm', strap: 'Sport', connectivity: 'GPS and mobile network', colour: 'Black' }],
  ]],
  ['Sample Watch B', 'Apple', 'watch', [[25000, { size: '40 mm', strap: 'Loop', connectivity: 'GPS', colour: 'White' }]]],
  ['Sample Watch C', 'Samsung', 'watch', [[30000, { size: '44 mm', strap: 'Sport', connectivity: 'Bluetooth', colour: 'Silver' }]]],
  ['Sample Watch D', 'Samsung', 'watch', [[20000, { size: '40 mm', strap: 'Leather', connectivity: 'Bluetooth', colour: 'Brown' }]]],

  ['Sample Tablet A', 'Apple', 'tablet', [[60000, { storage: '128 GB', size: '11 inch', connectivity: 'Wi-Fi', colour: 'Blue' }]]],
  ['Sample Tablet B', 'Apple', 'tablet', [[90000, { storage: '256 GB', size: '13 inch', connectivity: 'Wi-Fi and mobile network', colour: 'Grey' }]]],
  ['Sample Tablet C', 'Samsung', 'tablet', [[45000, { storage: '128 GB', size: '11 inch', connectivity: 'Wi-Fi', colour: 'Silver' }]]],
  ['Sample Tablet D', 'Samsung', 'tablet', [[30000, { storage: '128 GB', size: '10 inch', connectivity: 'Wi-Fi', colour: 'Grey' }]]],

  ['Sample Computer A', 'Apple', 'computer', [
    [100000, { memory: '16 GB', storage: '256 GB', size: '13 inch', colour: 'Silver' }],
    [120000, { memory: '24 GB', storage: '512 GB', size: '13 inch', colour: 'Silver' }],
  ]],
  ['Sample Computer B', 'Apple', 'computer', [[160000, { memory: '16 GB', storage: '512 GB', size: '14 inch', colour: 'Black' }]]],
  ['Sample Computer C', 'Samsung', 'computer', [[90000, { memory: '16 GB', storage: '512 GB', size: '14 inch', colour: 'Grey' }]]],
  ['Sample Computer D', 'Samsung', 'computer', [[110000, { memory: '32 GB', storage: '1 TB', size: '16 inch', colour: 'Grey' }]]],

  ['Sample Earbuds A', 'Apple', 'audio', [[15000, { colour: 'White' }]]],
  ['Sample Earbuds B', 'Apple', 'audio', [[25000, { colour: 'White' }]]],
  ['Sample Earbuds C', 'Samsung', 'audio', [[12000, { colour: 'White' }]]],
  ['Sample Headphones D', 'Samsung', 'audio', [[18000, { colour: 'Black' }]]],

  ['Sample Case A', 'Apple', 'accessory', [[2000, { colour: 'Clear' }]]],
  ['Sample Charger B', 'Apple', 'accessory', [[2500, { colour: 'White' }]]],
  ['Sample Strap C', 'Apple', 'accessory', [[4000, { colour: 'Black', size: '42 mm' }]]],
  ['Sample Case D', 'Samsung', 'accessory', [[1500, { colour: 'Black' }]]],
  ['Sample Charger E', 'Samsung', 'accessory', [[1800, { colour: 'Black' }]]],
  ['Sample Keyboard F', 'Samsung', 'accessory', [[8000, { colour: 'Black', size: '11 inch' }]]],

  ['Sample Plan A', 'Apple', 'protection', [[900, {}]]],
  ['Sample Plan B', 'Apple', 'protection', [[15000, {}]]],
  ['Sample Plan C', 'Samsung', 'protection', [[6000, {}]]],
  ['Sample Plan D', 'Samsung', 'protection', [[4000, {}]]],
]

const products: Product[] = rows.map(([name, brand, type]) => ({
  id: slug(name),
  brand,
  type,
  family: name.replace(/ [A-F]$/, ''),
  name,
  photo: null,
  sample: true,
  active: true,
  // One accessory that may go on the loan, to test it.
  ...(name === 'Sample Charger B' ? { canJoinLoan: true } : {}),
}))

const variants: Variant[] = rows.flatMap(([name, , , list]) =>
  list.map(([price, options, stock = 'in'], i) => ({
    id: `${slug(name)}-${i + 1}`,
    productId: slug(name),
    options: Object.entries(options).map(([key, value]) => ({ name: key as OptionName, value })),
    shopPrice: price,
    brandPrice: null,
    sellerPrice: null,
    stock,
    updatedAt: UPDATED,
    staffNote: null,
  })),
)

const fitList: Record<string, string[]> = {
  'sample-case-a': ['sample-phone-a', 'sample-phone-b'], // fits only two phones
  'sample-charger-b': ['sample-phone-a', 'sample-phone-b', 'sample-phone-c', 'sample-tablet-a', 'sample-tablet-b'],
  'sample-strap-c': ['sample-watch-a'],
  'sample-case-d': ['sample-phone-d', 'sample-phone-e', 'sample-phone-f'],
  'sample-charger-e': ['sample-phone-d', 'sample-phone-e', 'sample-phone-f', 'sample-tablet-c', 'sample-tablet-d'],
  'sample-keyboard-f': ['sample-tablet-c'],
  'sample-plan-a': ['sample-phone-a', 'sample-phone-b', 'sample-phone-c'],
  'sample-plan-b': ['sample-computer-a', 'sample-computer-b'],
  'sample-plan-c': ['sample-phone-d', 'sample-phone-e', 'sample-phone-f'],
  'sample-plan-d': ['sample-watch-c', 'sample-watch-d'],
}

const blank: Omit<Offer, 'id' | 'label' | 'appliesTo' | 'kind'> = {
  lenders: [],
  downPaymentPercent: null,
  months: null,
  yearlyRatePercent: null,
  fee: null,
  payAtEndPercent: null,
  minPercentOnCard: null,
  cashback: null,
  cashbackPaidWhen: null,
  discount: null,
  exchangeSteps: [],
  start: '2026-12-01',
  end: null,
  where: 'this_shop',
  okToTell: false,
  eitherOrGroup: null,
  note: null,
  toBeConfirmed: [],
  sample: true,
}
const loan = { ...blank, kind: 'loan' as const, lenders: ['Sample Lender'], downPaymentPercent: 0, yearlyRatePercent: 0 }

const offers: Offer[] = [
  { ...loan, id: 'sample-loan-live', label: 'Sample EMI, 10 months', months: 10, okToTell: true, appliesTo: { by: 'family', brand: 'Apple', family: 'Sample Phone' } },
  { ...loan, id: 'sample-loan-interest', label: 'Sample EMI with interest, 12 months', months: 12, yearlyRatePercent: 12, fee: 500, okToTell: true, appliesTo: { by: 'types', brand: 'Samsung', types: ['phone', 'tablet'] } },
  { ...loan, id: 'sample-loan-ended', label: 'Sample EMI that has ended', months: 6, start: '2026-11-01', end: '2026-11-30', okToTell: true, appliesTo: { by: 'products', ids: ['sample-phone-a'] } },
  { ...loan, id: 'sample-loan-not-cleared', label: 'Sample EMI not cleared yet', months: 9, appliesTo: { by: 'variants', ids: ['sample-phone-a-1'] } },
]

export const sample = {
  shop: {
    name: 'Sample Shop',
    address: 'Sample Address, Kakinada',
    phone: '00000 00000',
    whatsapp: null,
    timings: 'Sample timings',
    updatedAt: UPDATED,
    sample: true,
  },
  products,
  variants,
  fits: Object.entries(fitList).flatMap(([itemId, ids]) => ids.map((productId) => ({ itemId, productId }))),
  plans: [
    { productId: 'sample-plan-a', billing: 'monthly', monthsCovered: 24, daysAfterPurchase: 60, canJoinLoan: false },
    { productId: 'sample-plan-b', billing: 'once', monthsCovered: 36, daysAfterPurchase: 60, canJoinLoan: false },
    { productId: 'sample-plan-c', billing: 'yearly', monthsCovered: 24, daysAfterPurchase: 30, canJoinLoan: false },
    { productId: 'sample-plan-d', billing: 'once', monthsCovered: 12, daysAfterPurchase: 30, canJoinLoan: false },
  ],
  offers,
  slides: [
    { id: 'sample-slide-1', order: 11, words: { en: 'Sample banner: see the phones', te: 'నమూనా బ్యానర్: ఫోన్లు చూడండి' }, button: { en: 'Open', te: 'తెరవండి' }, toBeChecked: ['te'], drawing: 'phones', picture: null, clip: '/sample-clip.mp4', testing: false, link: { to: 'product', id: 'sample-phone-a' }, start: '2026-12-01', end: null, sample: true, active: true },
    { id: 'sample-slide-2', order: 12, words: { en: 'Sample banner: an EMI offer', te: 'నమూనా బ్యానర్: EMI ఆఫర్' }, button: { en: 'Open', te: 'తెరవండి' }, toBeChecked: ['te'], drawing: 'phone', picture: null, clip: null, testing: false, link: { to: 'offer', id: 'sample-loan-live', productId: 'sample-phone-a' }, start: '2026-12-01', end: null, sample: true, active: true },
  ],
} satisfies Catalog
