import { Calculator } from 'lucide-react'
import type { ReactNode } from 'react'
import { productTypeNames, type ProductType } from '../../lib/product-types.ts'
import type { Product } from '../../lib/schema.ts'
import { cn } from '@/lib'
import { catalog } from '../catalog.ts'
import { useLanguage } from '../language.tsx'
import { photoOf } from '../photos/index.ts'
import { go, Link, useAddress } from '../router.tsx'
import { Drawing } from './Drawing.tsx'

type Category = { key: string; brand?: Product['brand']; type: ProductType; name: string }

/** Phones by brand, then every other type. Protection plans show only when there are some. */
function useCategories(): Category[] {
  const { text } = useLanguage()
  return [
    { key: 'iphone', brand: 'Apple', type: 'phone', name: text.front.iphones },
    { key: 'samsung', brand: 'Samsung', type: 'phone', name: text.front.samsungPhones },
    ...productTypeNames
      .filter((t) => t !== 'phone' && (t !== 'protection' || catalog.products.some((p) => p.active && p.type === t)))
      .map((type) => ({ key: type, type, name: text.front.many[type] })),
  ]
}
const linkTo = ({ brand, type }: Category) => `/?${brand ? `brand=${brand}&` : ''}type=${type}`

export function showCalculator() {
  const part = document.getElementById('emi')
  part?.focus({ preventScroll: true })
  part?.scrollIntoView({ block: 'start' })
}
function CalculatorLink({ className, children }: { className: string; children: ReactNode }) {
  return (
    <a
      href="/#emi"
      className={className}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
        e.preventDefault()
        go('/')
        setTimeout(showCalculator)
      }}
    >
      {children}
    </a>
  )
}

/** The line of categories under the header. */
export function CategoryRow() {
  const { text } = useLanguage()
  const { path, params } = useAddress()
  const all = useCategories()
  const [brand, type] = [params.get('brand'), params.get('type')]
  const item = 'flex min-h-12 min-w-12 shrink-0 items-center justify-center border-b-2 border-transparent px-1 font-medium whitespace-nowrap underline-offset-4 hover:underline focus-visible:-outline-offset-2'
  const on = 'border-ink font-bold'
  return (
    <nav aria-label={text.front.categories} className="border-b border-ink/10">
      <div className="mx-auto flex max-w-[1160px] gap-5 overflow-x-auto px-5 [scrollbar-width:none] lg:justify-between">
        <Link href="/?all=1" aria-current={path === '/' && params.has('all') && !type && !brand ? 'page' : undefined} className={cn(item, path === '/' && params.has('all') && !type && !brand && on)}>{text.front.all}</Link>
        {all.map((c) => {
          const here = path === '/' && c.type === type && (!c.brand || c.brand === brand)
          return <Link key={c.key} href={linkTo(c)} aria-current={here ? 'page' : undefined} className={cn(item, here && on)}>{c.name}</Link>
        })}
        <CalculatorLink className={item}>{text.front.calculator}</CalculatorLink>
      </div>
    </nav>
  )
}

/** Three phones: one in front and two leaning out behind it. */
const fan = [
  'top-[34%] -translate-x-1/2 group-hover:-translate-y-2',
  'top-[42%] -translate-x-[108%] -rotate-12 group-hover:-rotate-14',
  'top-[42%] translate-x-[8%] rotate-12 group-hover:rotate-14',
]

/** Phones by brand as two large pictures, then the other types without boxes. */
export function CategoryTiles() {
  const { text } = useLanguage()
  const all = useCategories()
  const small = 'group press grid content-start justify-items-center gap-1 rounded-card text-center text-small font-semibold md:text-body'
  return (
    <ul className="grid grid-cols-6 gap-x-3 gap-y-6 md:gap-x-6 md:gap-y-9 lg:grid-cols-12">
      {all.filter((c) => c.brand).map((c) => {
        const few = catalog.products.filter((p) => p.active && !p.sample && p.brand === c.brand && p.type === c.type && photoOf(p)).slice(0, 3)
        return (
          <li key={c.key} className="col-span-3 lg:col-span-6">
            <Link href={linkTo(c)} className="group press relative block h-60 overflow-hidden rounded-[30px] bg-pale p-4 md:h-88 md:p-7">
              <span className="relative z-1 text-name font-bold group-hover:underline underline-offset-4 md:text-title">{c.name}</span>
              {few.length === 0
                ? <Drawing type={c.type} className="absolute inset-x-0 bottom-3 mx-auto h-3/5" />
                : few.map((p, i) => (
                  <img key={p.id} data-photo src={photoOf(p)!} alt="" loading="lazy" decoding="async" draggable={false} style={{ zIndex: i === 0 ? 1 : 0 }} className={cn('absolute left-1/2 h-[92%] max-w-none drop-shadow-[0_14px_20px_rgb(17_17_17/0.26)] motion-safe:transition-transform motion-safe:duration-500 md:h-[96%]', fan[i])} />
                ))}
            </Link>
          </li>
        )
      })}
      {all.filter((c) => !c.brand).map((c) => (
        <li key={c.key} className="col-span-2">
          <Link href={linkTo(c)} className={small}>
            <Drawing type={c.type} className="size-20 motion-safe:transition-transform motion-safe:duration-300 group-hover:-translate-y-1 md:size-28" />
            <span className="group-hover:underline underline-offset-4">{c.name}</span>
          </Link>
        </li>
      ))}
      <li className="col-span-2">
        <CalculatorLink className={small}>
          <span className="grid size-20 place-items-center md:size-28"><span className="grid size-16 place-items-center rounded-card bg-ink text-white md:size-20"><Calculator className="size-8 md:size-10" strokeWidth={1.5} aria-hidden="true" /></span></span>
          <span className="group-hover:underline underline-offset-4">{text.front.calculator}</span>
        </CalculatorLink>
      </li>
    </ul>
  )
}
