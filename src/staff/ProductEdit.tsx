import { useEffect, useMemo, useRef, useState } from 'react'
import { brandSchema, type Product } from '../../lib/schema.ts'
import { optionsFor, productTypeNames } from '../../lib/product-types.ts'
import { SampleMark, Section } from '../components/Bits.tsx'
import { Button, buttonStyle } from '../components/ui/button.tsx'
import { useLanguage } from '../language.tsx'
import { go, Link } from '../router.tsx'
import { useStaff, useWords } from './api.tsx'
import { build, canFit, emptyDraft, emptyVariant, findProducts, rebase, same, toDraft, type Draft, type Fault, type PlanDraft, type VariantDraft } from './ProductDraft.ts'
import { SaveBar } from './ProductSaveBar.tsx'
import { SuggestField, VariantForm } from './ProductVariant.tsx'
import { Badge, NumberField, SearchField, SelectField, Switch, TextField } from './ui.tsx'

function PlanFields({ value, onChange }: { value: PlanDraft; onChange: (value: PlanDraft) => void }) {
  const { text } = useLanguage()
  const c = useWords('common')
  const t = useWords('products')
  const set = (part: Partial<PlanDraft>) => onChange({ ...value, ...part })
  const monthly = value.billing === 'monthly'
  return (
    <Section title={t.plan}>
      <div className="grid gap-4 md:grid-cols-3">
        <SelectField label={t.billing} value={value.billing} onChange={(billing) => set({ billing: billing as PlanDraft['billing'] })} options={[['', t.choose], ...Object.entries(text.billing)]} />
        <NumberField label={t.months} value={value.monthsCovered} onChange={(monthsCovered) => set({ monthsCovered })} maxLength={3} />
        <NumberField label={t.days} hint={t.daysHint} value={value.daysAfterPurchase} onChange={(daysAfterPurchase) => set({ daysAfterPurchase })} maxLength={4} />
      </div>
      <Switch label={t.joinLoan} hint={monthly ? t.joinLoanMonthly : t.joinLoanHint} disabled={monthly} on={value.canJoinLoan && !monthly} onChange={(canJoinLoan) => set({ canJoinLoan })} words={{ on: c.on, off: c.off }} />
    </Section>
  )
}

function FitsFields({ own, value, onChange }: { own: string | null; value: string[]; onChange: (value: string[]) => void }) {
  const { catalog } = useStaff()
  const c = useWords('common')
  const t = useWords('products')
  const [text, setText] = useState('')
  const [most, setMost] = useState(12)
  // The ones chosen when the page opened come first. Ticking a box never moves it.
  const [first] = useState(value)
  const found = useMemo(() => {
    const all = findProducts(catalog, text).map((f) => f.product).filter((p) => p.id !== own && (!canFit(p.type) || first.includes(p.id)))
    return [...all.filter((p) => first.includes(p.id)), ...all.filter((p) => !first.includes(p.id))]
  }, [catalog, text, own, first])
  return (
    <Section title={t.fits} aside={t.chosen(value.length)}>
      <p className="text-quiet">{t.fitsHint}</p>
      <div onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()}><SearchField label={t.fitsSearch} value={text} onChange={(next) => { setText(next); setMost(12) }} /></div>
      {found.length === 0 && <p>{t.nothing}</p>}
      <ul className="grid gap-x-4 md:grid-cols-2 lg:grid-cols-3">
        {found.slice(0, most).map((p) => (
          <li key={p.id}>
            <label className="flex min-h-12 cursor-pointer items-center gap-3">
              <input type="checkbox" checked={value.includes(p.id)} onChange={(e) => onChange(e.target.checked ? [...value, p.id].sort() : value.filter((id) => id !== p.id))} className="size-6 shrink-0 accent-ink" />
              <span>{p.name} {!p.active && <Badge strong>{c.hidden}</Badge>}</span>
            </label>
          </li>
        ))}
      </ul>
      {found.length > most && <Button onClick={() => setMost(most + 30)}>{c.showMore}</Button>}
    </Section>
  )
}

/** Adds a product when there is none yet, or changes one. */
export function ProductEdit({ product }: { product: Product | null }) {
  const { catalog, today, save } = useStaff()
  const { text } = useLanguage()
  const c = useWords('common')
  const t = useWords('products')
  const [{ base, typed }, setState] = useState(() => {
    const start = product ? toDraft(catalog, product) : emptyDraft()
    return { base: start, typed: start }
  })
  const [open, setOpen] = useState<string[]>(() => (typed.variants.length === 1 ? [typed.variants[0]!.id] : []))
  const [faults, setFaults] = useState<string[]>([])
  const [added, setAdded] = useState<string | null>(null)
  const title = useRef<HTMLHeadingElement>(null)
  const addButton = useRef<HTMLButtonElement>(null)
  useEffect(() => title.current?.focus(), [])

  const now = useMemo(() => (product ? toDraft(catalog, product) : null), [catalog, product])
  // Someone's save or an undo: show it, and keep what is typed here.
  if (now && !same(now, base)) setState({ base: now, typed: rebase(base, typed, now) })
  // The new product has its own address once it is in the list.
  useEffect(() => {
    if (added && catalog.products.some((p) => p.id === added)) go(`/staff/products/${added}`, { replace: true })
  }, [added, catalog])

  const families = useMemo(() => [...new Set(catalog.products.filter((p) => p.brand === typed.brand).map((p) => p.family))], [catalog, typed.brand])
  const set = (part: Partial<Draft>) => setState((s) => ({ ...s, typed: { ...s.typed, ...part } }))
  const setVariant = (next: VariantDraft) => setState((s) => ({ ...s, typed: { ...s.typed, variants: s.typed.variants.map((v) => (v.id === next.id ? next : v)) } }))
  const { type } = typed
  const nameOf = (v: VariantDraft) =>
    (type ? optionsFor(type) : []).map((o) => v.options[o]?.trim()).filter(Boolean).join(', ') || (v.id.startsWith('#') && typed.variants.length > 1 ? t.newOption : t.oneOption)

  const say = (f: Fault): string => {
    const words = f.why === 'onlyOffer' ? t.onlyOffer(f.offer) : 'block' in f ? `${t.blocks[f.block]}. ${t.faults[f.why]}` : t.faults[f.why]
    const variant = typed.variants.find((v) => v.id === f.variant)
    return variant && typed.variants.length > 1 ? `${nameOf(variant)}: ${words}` : words
  }

  async function send() {
    const built = build(catalog, product?.id ?? null, typed, today)
    if ('faults' in built) {
      setOpen((o) => [...o, ...built.faults.flatMap((f) => f.variant ?? [])])
      return setFaults([t.check, ...built.faults.map(say)])
    }
    if (built.changes.length === 0) return setFaults([t.nothingChanged])
    // New options get their real ids first, so they are known again when the saved data comes back.
    if (product) set({ variants: built.draft.variants })
    const failed = await save(built.changes)
    setFaults(failed ? [failed] : [])
    if (failed) return
    if (!product) return setAdded(built.id)
    setState((s) => ({ ...s, typed: s.base }))
  }

  return (
    <div className="grid gap-5">
      <Link href="/staff/products" className={`${buttonStyle()} justify-self-start`}>{c.back}</Link>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h1 ref={title} tabIndex={-1} className="outline-none">{product ? product.name : t.add}</h1>
        {product?.sample && <SampleMark />}
        {product && !product.active && <Badge strong>{c.hidden}</Badge>}
        {product?.active && <a href={`/p/${product.id}`} target="_blank" rel="noopener" className="flex min-h-12 items-center underline underline-offset-4">{c.seeSite}</a>}
      </div>
      <form noValidate className="grid gap-8" onSubmit={(e) => e.preventDefault()}>
        <div className="grid gap-5 md:grid-cols-2">
          <TextField label={t.name} hint={t.nameHint} value={typed.name} onChange={(name) => set({ name })} maxLength={120} />
          <SuggestField known={families} label={product ? t.family : `${t.family} (${c.optional})`} hint={product ? t.familyHint : `${t.familyHint} ${t.familyEmpty}`} value={typed.family} onChange={(family) => set({ family })} maxLength={120} />
          {product ? (
            <div className="md:col-span-2">
              <p className="font-medium">{text.brand}: {product.brand}. {text.type}: {text.types[product.type]}</p>
              <p className="text-small text-quiet">{t.fixed}</p>
            </div>
          ) : (
            <>
              <SelectField label={text.brand} value={typed.brand} onChange={(brand) => set({ brand: brand as Draft['brand'] })} options={[['', t.choose], ...brandSchema.options.map((b) => [b, b] as const)]} />
              <SelectField label={text.type} value={type} onChange={(next) => set({ type: next as Draft['type'] })} options={[['', t.choose], ...productTypeNames.map((n) => [n, text.types[n]] as const)]} />
            </>
          )}
          <Switch label={t.hideSwitch} hint={t.hideHint} on={!typed.active} onChange={(hidden) => set({ active: !hidden })} words={{ on: c.on, off: c.off }} />
          {type === 'accessory' && <Switch label={t.joinLoan} hint={t.joinLoanHint} on={typed.canJoinLoan} onChange={(canJoinLoan) => set({ canJoinLoan })} words={{ on: c.on, off: c.off }} />}
        </div>
        {type === 'protection' && <PlanFields value={typed.plan} onChange={(plan) => set({ plan })} />}
        {type && (
          <Section title={t.options}>
            <ul className="grid gap-3">
              {typed.variants.map((v) => (
                <VariantForm
                  key={v.id}
                  type={type}
                  value={v}
                  name={nameOf(v)}
                  open={open.includes(v.id)}
                  onOpen={() => setOpen((o) => (o.includes(v.id) ? o.filter((id) => id !== v.id) : [...o, v.id]))}
                  onChange={setVariant}
                  onRemove={typed.variants.length === 1 ? null : () => {
                    set({ variants: typed.variants.filter((x) => x.id !== v.id) })
                    addButton.current?.focus()
                  }}
                />
              ))}
            </ul>
            {optionsFor(type).length > 0 && (
              <button
                ref={addButton}
                type="button"
                className={`${buttonStyle()} justify-self-start`}
                onClick={() => {
                  const next = emptyVariant()
                  set({ variants: [...typed.variants, next] })
                  setOpen((o) => [...o, next.id])
                }}
              >
                {t.addOption}
              </button>
            )}
          </Section>
        )}
        {canFit(type) && <FitsFields own={product?.id ?? null} value={typed.fits} onChange={(fits) => set({ fits })} />}
        <SaveBar faults={faults} unsaved={same(typed, base) ? null : t.notSaved} save={send} />
      </form>
    </div>
  )
}
