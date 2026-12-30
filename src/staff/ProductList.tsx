import { Pencil } from 'lucide-react'
import { useDeferredValue, useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { cn } from '@/lib'
import { priceToShow } from '../../lib/price.ts'
import type { Product, Variant } from '../../lib/schema.ts'
import { Notice, SampleMark } from '../components/Bits.tsx'
import { Button, buttonStyle } from '../components/ui/button.tsx'
import { date, rupees } from '../format.ts'
import { useLanguage } from '../language.tsx'
import { Link } from '../router.tsx'
import { useStaff, useWords } from './api.tsx'
import { findProducts } from './ProductDraft.ts'
import type { QuickSave } from './ProductQuickSave.ts'
import { Badge, NumberField, Problem, SearchField, Segments } from './ui.tsx'

const optionText = (v: Variant) => v.options.map((o) => o.value).join(', ')

function PriceBox({ name, variant, quick, close }: { name: string; variant: Variant; quick: QuickSave; close: () => void }) {
  const c = useWords('common')
  const t = useWords('products')
  const [price, setPrice] = useState(variant.shopPrice)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  async function send(shopPrice: number | null) {
    if (busy) return
    if (shopPrice === variant.shopPrice) return close()
    setBusy(true)
    const failed = await quick.send({ kind: 'variants', id: variant.id, part: { shopPrice } })
    if (failed === null) return close()
    setProblem(failed)
    setBusy(false)
  }
  return (
    <form
      noValidate
      className="grid gap-3 rounded-card bg-pale p-3 lg:col-span-full"
      onKeyDown={(e) => e.key === 'Escape' && close()}
      onSubmit={(e) => {
        e.preventDefault()
        if (price) void send(price)
        else setProblem(t.typePrice)
      }}
    >
      <div className="max-w-[420px]"><NumberField label={t.newPrice(name)} hint={price ? rupees(price) : undefined} value={price} onChange={setPrice} maxLength={9} autoFocus onFocus={(e) => e.target.select()} /></div>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" look="strong" disabled={busy}>{busy ? c.saving : c.save}</Button>
        <Button look="outline" disabled={busy} onClick={close}>{c.cancel}</Button>
        <Button look="outline" disabled={busy} onClick={() => send(null)}>{t.noShopPrice}</Button>
      </div>
      <Problem>{problem}</Problem>
    </form>
  )
}

function VariantRow({ product, variant, quick }: { product: Product; variant: Variant; quick: QuickSave }) {
  const { today } = useStaff()
  const { text } = useLanguage()
  const t = useWords('products')
  const [editing, setEditing] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const priceButton = useRef<HTMLButtonElement>(null)
  const opened = useRef(false)
  useEffect(() => {
    if (opened.current && !editing) priceButton.current?.focus()
    opened.current = editing
  }, [editing])

  const options = optionText(variant)
  const name = [product.name, options].filter(Boolean).join(', ')
  const price = priceToShow(variant)
  const shopPrice = variant.shopPrice === null ? t.noShopPrice : rupees(variant.shopPrice)
  const seen = price.from === 'ask' ? text.askPrice : price.from === 'shop' ? null : `${rupees(price.amount)}. ${text.priceFrom(price.source, date(price.readOn, text))}`
  const day = variant.updatedAt.slice(0, 10)
  const send = async (part: Partial<Variant>) => setProblem(await quick.send({ kind: 'variants', id: variant.id, part }))

  return (
    <li className="grid gap-x-5 gap-y-1 border-t border-quiet/30 py-2 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)_180px_340px] lg:items-center">
      {editing ? (
        <PriceBox name={name} variant={variant} quick={quick} close={() => setEditing(false)} />
      ) : (
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 lg:contents">
          <p className="font-medium">{options || t.oneOption}</p>
          <button ref={priceButton} type="button" aria-label={t.changePrice(name, shopPrice)} onClick={() => setEditing(true)} className={cn('press flex min-h-12 items-center lg:order-2 justify-between gap-2 rounded-card border border-quiet bg-white px-3', variant.shopPrice === null ? 'text-quiet' : 'font-semibold')}>
            {shopPrice}
            <Pencil className="size-4 shrink-0" aria-hidden="true" />
          </button>
        </div>
      )}
      <div className="flex min-w-0 items-center justify-between gap-3 lg:order-1">
        <p className="text-small text-quiet">
          {seen && <span className="block">{product.active ? t.customersSee(seen) : seen}</span>}
          {price.from !== 'ask' && <span className="block">{t.priceDate(date(day, text))}</span>}
        </p>
        {price.from !== 'ask' && day !== today && (
          <button type="button" aria-label={t.stillRightFor(name)} onClick={() => send({ updatedAt: today })} className="press min-h-12 shrink-0 rounded-card px-2 text-small font-medium underline underline-offset-4">{t.stillRight}</button>
        )}
      </div>
      <div className={cn('lg:order-3', editing && 'lg:col-start-4')}><Segments label={t.stockOf(name)} value={variant.stock} options={(['in', 'low', 'out', 'unknown'] as const).map((s) => [s, t.stocks[s]] as const)} onChange={(stock) => send({ stock })} /></div>
      {problem && <div className="lg:order-4 lg:col-span-full"><Problem>{problem}</Problem></div>}
    </li>
  )
}

function ProductRows({ product, variants, all, quick, opened }: { product: Product; variants: Variant[]; all: number; quick: QuickSave; opened: RefObject<string | null> }) {
  const c = useWords('common')
  const t = useWords('products')
  const { text } = useLanguage()
  const [problem, setProblem] = useState<string | null>(null)
  const title = `product-${product.id}`
  const edit = `${title}-edit`
  const toggle = product.active ? c.hide : c.show
  // Coming back from its page, staff land on the product they had opened.
  useEffect(() => {
    if (opened.current !== product.id) return
    opened.current = null
    document.getElementById(edit)?.focus()
  }, [opened, product.id, edit])
  return (
    <section aria-labelledby={title} className="rounded-track border border-quiet/30 px-4 pt-2 pb-1">
      <div className="flex items-center justify-between gap-3 pb-1">
        <div className="min-w-0">
          <h2 id={title} className="text-name">{product.name}</h2>
          <p className="flex flex-wrap items-center gap-2 text-small text-quiet">{product.brand}, {text.types[product.type]} {product.sample && <SampleMark />} {!product.active && <Badge strong>{c.hidden}</Badge>}</p>
        </div>
        <div className="flex shrink-0 gap-1">
          <Link id={edit} href={`/staff/products/${product.id}`} aria-label={`${c.edit}: ${product.name}`} onClick={() => { opened.current = product.id }} className={cn(buttonStyle(), 'px-3')}>{c.edit}</Link>
          <Button aria-label={`${toggle}: ${product.name}`} className="px-3" onClick={async () => setProblem(await quick.send({ kind: 'products', id: product.id, part: { active: !product.active } }))}>{toggle}</Button>
        </div>
      </div>
      {problem && <Problem>{problem}</Problem>}
      <ul>{variants.map((v) => <VariantRow key={v.id} product={product} variant={quick.soon(v)} quick={quick} />)}</ul>
      {variants.length < all && <p className="border-t border-quiet/30 py-2 text-small text-quiet">{t.someOptions(variants.length, all)}</p>}
    </section>
  )
}

export function ProductList({ text: typed, setText, most, setMost, opened, quick }: { text: string; setText: (text: string) => void; most: number; setMost: (most: number) => void; opened: RefObject<string | null>; quick: QuickSave }) {
  const { catalog } = useStaff()
  const { text } = useLanguage()
  const c = useWords('common')
  const t = useWords('products')
  const wanted = useDeferredValue(typed)
  const found = useMemo(() => findProducts(catalog, wanted), [catalog, wanted])
  const counts = useMemo(() => catalog.variants.reduce((n, v) => n.set(v.productId, (n.get(v.productId) ?? 0) + 1), new Map<string, number>()), [catalog])
  // Whole products are shown until about this many rows are on the page.
  let rows = 0
  const shown = found.filter((f) => rows < most && (rows += f.variants.length))
  return (
    <div className="grid gap-4">
      <h1>{t.title}</h1>
      <div className="grid gap-3 md:grid-cols-[1fr_auto]">
        <SearchField label={t.search} value={typed} onChange={setText} />
        <Link href="/staff/products/new" className={cn(buttonStyle({ look: 'strong' }), 'min-h-14')}>{t.add}</Link>
      </div>
      <p aria-live="polite" className="text-quiet">{found.length > 0 && text.found(found.length)}</p>
      {found.length === 0 && <Notice title={t.nothing} help={t.nothingHelp} />}
      {shown.map((f) => <ProductRows key={f.product.id} product={quick.soon(f.product)} variants={f.variants} all={counts.get(f.product.id) ?? 0} quick={quick} opened={opened} />)}
      {shown.length < found.length && <Button onClick={() => setMost(most + 30)} className="min-h-14">{c.showMore}</Button>}
    </div>
  )
}
