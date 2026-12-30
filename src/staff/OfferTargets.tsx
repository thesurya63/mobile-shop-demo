import { useId, useMemo, useState } from 'react'
import { cn } from '@/lib'
import { productTypeNames } from '../../lib/product-types.ts'
import { search } from '../../lib/search.ts'
import { brandSchema, type Offer } from '../../lib/schema.ts'
import { Button } from '../components/ui/button.tsx'
import { useLanguage } from '../language.tsx'
import { useStaff, useWords } from './api.tsx'
import { variantName } from './OfferFacts.ts'
import { SearchField, Segments, SelectField } from './ui.tsx'

type Target = Offer['appliesTo']
type Row = { id: string; name: string }
const SHOWN = 8
const brands = brandSchema.options.map((b) => [b, b] as const)
const flip = <T,>(list: T[], item: T) => (list.includes(item) ? list.filter((i) => i !== item) : [...list, item])

function Ticks({ label, rows, chosen, one = false, onPick }: { label: string; rows: Row[]; chosen: string[]; one?: boolean; onPick: (id: string) => void }) {
  const name = useId()
  return (
    <div role="group" aria-label={label} className="grid gap-1 sm:grid-cols-2">
      {rows.map((r) => (
        <label key={r.id} className={cn('flex min-h-12 cursor-pointer items-center gap-3 rounded-card border px-4 py-2', chosen.includes(r.id) ? 'border-ink font-semibold' : 'border-quiet/30')}>
          <input type={one ? 'radio' : 'checkbox'} name={name} checked={chosen.includes(r.id)} onChange={() => onPick(r.id)} className="size-5 shrink-0 accent-ink" />
          {r.name}
        </label>
      ))}
    </div>
  )
}

/** The rows chosen when the form opened come first, and stay there while staff tick. */
function Finder({ target, sample, onChange }: { target: Exclude<Target, { by: 'types' }>; sample: boolean; onChange: (target: Target) => void }) {
  const { catalog } = useStaff()
  const t = useWords('offers')
  const c = useWords('common')
  const [typed, setTyped] = useState('')
  const [most, setMost] = useState(SHOWN)
  const chosen = target.by === 'family' ? (target.family ? [`${target.brand} ${target.family}`] : []) : target.ids
  const [first] = useState(chosen)

  const { all, rows } = useMemo(() => {
    const products = catalog.products.filter((p) => p.sample === sample)
    const name = (p: (typeof products)[number], own = p.name) => (p.active ? own : `${own} (${c.hidden})`)
    const all: (Row & { productId: string })[] =
      target.by === 'products' ? products.map((p) => ({ id: p.id, name: name(p), productId: p.id }))
      : target.by === 'family' ? [...new Map(products.map((p) => [`${p.brand} ${p.family}`, { id: `${p.brand} ${p.family}`, name: `${p.brand}: ${p.family}`, productId: p.id }])).values()]
      : products.flatMap((product) => catalog.variants.filter((v) => v.productId === product.id).map((variant) => ({ id: variant.id, name: name(product, variantName({ product, variant })), productId: product.id })))
    if (!typed.trim()) return { all, rows: [...all.filter((r) => first.includes(r.id)), ...all.filter((r) => !first.includes(r.id))] }
    // Hidden products are looked through too.
    const found = search({ ...catalog, products: products.map((p) => ({ ...p, active: true })) }, { text: typed })
    const ids = new Set(found.flatMap((f) => (target.by === 'variants' ? f.variantIds : target.by === 'products' ? [f.product.id] : [`${f.product.brand} ${f.product.family}`])))
    return { all, rows: all.filter((r) => ids.has(r.id)) }
  }, [catalog, sample, target.by, typed, first, c.hidden])

  return (
    <div className="grid gap-3">
      <SearchField label={t.findProduct} value={typed} onChange={(v) => { setTyped(v); setMost(SHOWN) }} />
      <p role="status" className="font-medium">{rows.length === 0 ? t.noProduct : t.chosen(chosen.length)}</p>
      <Ticks
        label={t.targets}
        rows={rows.slice(0, most)}
        chosen={chosen}
        one={target.by === 'family'}
        onPick={(id) => {
          if (target.by !== 'family') return onChange({ by: target.by, ids: flip(target.ids, id) })
          const product = catalog.products.find((p) => p.id === all.find((r) => r.id === id)!.productId)!
          onChange({ by: 'family', brand: product.brand, family: product.family })
        }}
      />
      {rows.length > most && <Button className="justify-self-start" onClick={() => setMost(most + 30)}>{c.showMore}</Button>}
    </div>
  )
}

export function OfferTargets({ target, sample, onChange }: { target: Target; sample: boolean; onChange: (target: Target) => void }) {
  const t = useWords('offers')
  const { text } = useLanguage()
  const start = (by: Target['by']): Target =>
    by === 'types' ? { by, brand: 'Apple', types: [] } : by === 'family' ? { by, brand: 'Apple', family: '' } : { by, ids: [] }
  return (
    <div className="grid gap-4">
      <SelectField label={t.by} value={target.by} onChange={(by) => onChange(start(by as Target['by']))} options={(['products', 'variants', 'family', 'types'] as const).map((by) => [by, t.bys[by]])} />
      {target.by === 'types' ? (
        <>
          <Segments label={t.brand} value={target.brand} options={brands} onChange={(brand) => onChange({ ...target, brand })} />
          <Ticks label={t.bys.types} rows={productTypeNames.map((id) => ({ id, name: text.types[id] }))} chosen={target.types} onPick={(id) => onChange({ ...target, types: flip(target.types, productTypeNames.find((n) => n === id)!) })} />
        </>
      ) : <Finder key={target.by} target={target} sample={sample} onChange={onChange} />}
    </div>
  )
}
