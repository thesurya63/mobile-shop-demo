import { Check } from 'lucide-react'
import { useEffect, useMemo, type ReactNode } from 'react'
import { productTypeNames } from '../../lib/product-types.ts'
import { cardEmi } from '../../lib/deals.ts'
import { todayInIndia } from '../../lib/offers.ts'
import { lowestPriced } from '../../lib/price.ts'
import { search } from '../../lib/search.ts'
import { cn } from '@/lib'
import { catalog, variantsOf } from '../catalog.ts'
import { Banner } from '../components/Banner.tsx'
import { Notice } from '../components/Bits.tsx'
import { CategoryTiles, showCalculator } from '../components/Categories.tsx'
import { HomeEmi } from '../components/HomeEmi.tsx'
import { Band, Deals, HowEmiWorks, Reviews, WhyUs } from '../components/HomeParts.tsx'
import { ProductCard } from '../components/ProductCard.tsx'
import { Button } from '../components/ui/button.tsx'
import { Glass } from '../components/ui/glass.tsx'
import { useLanguage } from '../language.tsx'
import { go, useAddress, withParams } from '../router.tsx'

const brands = ['Apple', 'Samsung'] as const
/** Phones of each brand on the home page: one large and four small. */
const EACH = 5
const grid = 'grid grid-flow-dense grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4'

function Pick({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <div className="backdrop">
      <button
        type="button"
        aria-pressed={on}
        onClick={onClick}
        className={cn('press min-h-13 w-full rounded-card px-4 font-medium', on ? 'glass-chosen font-bold' : 'border-2 border-transparent bg-pale')}
      >
        {on && <Glass />}
        {children}
        {on && <span className="pop absolute top-1.5 right-1.5 grid size-5 place-items-center rounded-full bg-ink text-white"><Check className="size-3.5" strokeWidth={3} aria-hidden="true" /></span>}
      </button>
    </div>
  )
}

type Props = { typed: string; onType: (typed: string) => void }

/** The home page, or the list when something is typed or a category is chosen. */
export function Home({ typed, onType }: Props) {
  const { params } = useAddress()
  return typed.trim() || ['brand', 'type', 'all'].some((k) => params.get(k)) ? <Results typed={typed} onType={onType} /> : <Front />
}

function Front() {
  const { text } = useLanguage()
  useEffect(() => { if (location.hash === '#emi') showCalculator() }, [])
  const all = useMemo(() => search(catalog, {}), [])
  // Phones with an EMI offer come first, then those with a price.
  const few = useMemo(() => {
    const worth = (id: string) => {
      const variant = lowestPriced(variantsOf(id))
      return variant ? (cardEmi(catalog, variant, todayInIndia()) ? 0 : 1) : 2
    }
    return brands.flatMap((brand) => search(catalog, { brand, type: 'phone' }).sort((a, b) => worth(a.product.id) - worth(b.product.id)).slice(0, EACH))
  }, [])
  return (
    <>
      <h1 className="sr-only">{text.front.title(catalog.shop.name)}</h1>
      <Banner />
      <Band title={text.front.shopBy}><CategoryTiles /></Band>
      <Deals />
      <HowEmiWorks />
      <HomeEmi />
      <section aria-labelledby="products-title" className="mx-auto grid max-w-[1160px] gap-5 px-5 pt-4 pb-12 *:min-w-0">
        <div className="flex items-baseline justify-between gap-4">
          <h2 id="products-title" className="font-bold">{text.front.phones}</h2>
          <p className="text-small text-quiet">{text.found(all.length)}</p>
        </div>
        <ul className={grid}>{few.map((item, i) => <ProductCard key={item.product.id} large={i % EACH === 0} {...item} />)}</ul>
        <p className="text-small text-quiet">{text.estimate}</p>
        <Button look="strong" className="justify-self-center px-8" onClick={() => go('/?all=1')}>{text.showAll(all.length)}</Button>
      </section>
      <WhyUs />
      <Reviews />
    </>
  )
}

function Results({ typed, onType }: Props) {
  const { text } = useLanguage()
  const { params } = useAddress()
  const brand = brands.find((b) => b === params.get('brand'))
  const type = productTypeNames.find((t) => t === params.get('type'))
  const found = useMemo(() => search(catalog, { text: typed, brand, type }), [typed, brand, type])

  const setBrand = (to: string | undefined) => {
    const next = new URLSearchParams(params)
    if (to) next.set('brand', to)
    else next.delete('brand')
    if (typed.trim()) next.set('q', typed.trim())
    // With nothing chosen the list stays open.
    if (!next.size) next.set('all', '1')
    go(withParams('/', next), { replace: true })
  }
  const t = text.front
  const title = type === 'phone' && brand ? (brand === 'Apple' ? t.iphones : t.samsungPhones) : type ? t.many[type] : text.products
  const emptyType = type && !typed.trim() ? type : null

  return (
    <section aria-labelledby="products-title" className="mx-auto grid max-w-[1160px] gap-5 px-5 pt-6 pb-12 *:min-w-0">
      <div className="flex items-baseline justify-between gap-4">
        <h1 id="products-title" className="font-bold">{title}</h1>
        <p role="status" className="text-small text-quiet">{found.length ? text.found(found.length) : text.nothingFound}</p>
      </div>
      <div role="group" aria-label={text.brand} className="grid grid-cols-2 gap-3 md:max-w-md">
        {brands.map((b) => <Pick key={b} on={b === brand} onClick={() => setBrand(b === brand ? undefined : b)}>{b}</Pick>)}
      </div>
      {found.length === 0 ? (
        <Notice title={emptyType ? text.typeEmpty(text.types[emptyType]) : text.nothingFound} help={emptyType ? text.typeEmptyHelp : text.nothingFoundHelp}>
          <Button look="strong" onClick={() => { onType(''); go('/?all=1', { replace: true }) }}>{text.clearChoices}</Button>
        </Notice>
      ) : (
        <>
          <ul className={grid}>{found.map((item) => <ProductCard key={item.product.id} heading="h2" {...item} />)}</ul>
          <p className="text-small text-quiet">{text.estimate}</p>
        </>
      )}
    </section>
  )
}
