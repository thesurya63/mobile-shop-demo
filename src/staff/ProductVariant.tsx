import { ChevronDown } from 'lucide-react'
import { useId, useMemo, useState } from 'react'
import { cn } from '@/lib'
import { optionsFor, type OptionName, type ProductType } from '../../lib/product-types.ts'
import { Button } from '../components/ui/button.tsx'
import { date, rupees } from '../format.ts'
import { useLanguage } from '../language.tsx'
import { useStaff, useWords } from './api.tsx'
import { emptyPrice, type PriceDraft, type VariantDraft } from './ProductDraft.ts'
import { DayField, LongField, NumberField, Segments, TextField } from './ui.tsx'

/** A text box that suggests what is already used, so the same thing is always written the same way. */
export function SuggestField({ known, ...rest }: { known: string[] } & Parameters<typeof TextField>[0]) {
  const id = useId()
  return (
    <div>
      <TextField {...rest} list={id} />
      <datalist id={id}>{known.map((k) => <option key={k} value={k} />)}</datalist>
    </div>
  )
}

function PriceBlock({ block, value, onChange }: { block: 'brandPrice' | 'sellerPrice'; value: PriceDraft | null; onChange: (value: PriceDraft | null) => void }) {
  const { catalog, today } = useStaff()
  const { text } = useLanguage()
  const c = useWords('common')
  const t = useWords('products')
  const id = useId()
  const known = useMemo(() => [...new Set(catalog.variants.flatMap((v) => (block === 'brandPrice' ? v.brandPrice?.source : v.sellerPrice?.seller) ?? []))], [catalog, block])
  if (!value) return <Button className="justify-self-start" onClick={() => onChange(emptyPrice())}>{t.addBlock[block]}</Button>
  const set = (part: Partial<PriceDraft>) => onChange({ ...value, ...part })
  const monthOnly = value.readOn?.length === 7
  return (
    <div role="group" aria-labelledby={id} className="grid gap-4 rounded-card border border-quiet/30 p-4">
      <div>
        <h4 id={id} className="font-semibold">{t.blocks[block]}</h4>
        <p className="text-small text-quiet">{t.blockHint}</p>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <NumberField label={t.amount} hint={value.amount ? rupees(value.amount) : undefined} value={value.amount} onChange={(amount) => set({ amount })} maxLength={9} />
        <NumberField label={`${t.mrp} (${c.optional})`} hint={value.mrp ? rupees(value.mrp) : undefined} value={value.mrp} onChange={(mrp) => set({ mrp })} maxLength={9} />
        <SuggestField known={known} label={block === 'brandPrice' ? t.source : t.seller} hint={t.sourceHint} value={value.who} onChange={(who) => set({ who })} />
        <DayField label={t.readOn} hint={monthOnly ? t.readOnMonth(date(value.readOn!, text)) : undefined} max={today} value={monthOnly ? null : value.readOn} onChange={(readOn) => set({ readOn })} />
        {block === 'sellerPrice' && (
          <>
            <TextField label={t.condition} hint={t.conditionHint} value={value.condition} onChange={(condition) => set({ condition })} />
            <TextField label={t.sellerStock} hint={t.sellerStockHint} value={value.stock} onChange={(stock) => set({ stock })} />
          </>
        )}
        <TextField type="url" inputMode="url" label={block === 'brandPrice' ? `${t.link} (${c.optional})` : t.link} hint={t.linkHint} value={value.link} onChange={(link) => set({ link })} />
      </div>
      <Button className="justify-self-start" onClick={() => onChange(null)}>{t.removeBlock[block]}</Button>
    </div>
  )
}

export function VariantForm({ type, value, name, open, onOpen, onChange, onRemove }: { type: ProductType; value: VariantDraft; name: string; open: boolean; onOpen: () => void; onChange: (value: VariantDraft) => void; onRemove: (() => void) | null }) {
  const { catalog } = useStaff()
  const { text } = useLanguage()
  const t = useWords('products')
  const [asking, setAsking] = useState<boolean | null>(null)
  const id = useId()
  const known = useMemo(() => {
    const values = (option: OptionName) => [...new Set(catalog.variants.flatMap((v) => v.options.filter((o) => o.name === option).map((o) => o.value)))]
    return Object.fromEntries(optionsFor(type).map((o) => [o, values(o)]))
  }, [catalog, type])
  const set = (part: Partial<VariantDraft>) => onChange({ ...value, ...part })
  return (
    <li className="rounded-track border border-quiet/30">
      <h3>
        <button type="button" aria-expanded={open} aria-controls={id} onClick={onOpen} className="flex min-h-16 w-full items-center justify-between gap-3 rounded-track px-4 py-2 text-left">
          <span>
            <span className="block font-semibold">{name}</span>
            <span className="block text-small text-quiet">{value.shopPrice ? rupees(value.shopPrice) : t.noShopPrice}. {t.stock}: {t.stocks[value.stock]}</span>
          </span>
          <ChevronDown className={cn('size-5 shrink-0', open && 'rotate-180')} aria-hidden="true" />
        </button>
      </h3>
      <div id={id} hidden={!open} className="px-4 pb-4">
        <div className="grid gap-5">
          {optionsFor(type).length > 0 && (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
              {optionsFor(type).map((o) => <SuggestField key={o} known={known[o] ?? []} label={text.options[o]} value={value.options[o] ?? ''} onChange={(next) => set({ options: { ...value.options, [o]: next } })} />)}
            </div>
          )}
          <div className="grid gap-4 md:grid-cols-2">
            <NumberField label={t.shopPrice} hint={value.shopPrice ? rupees(value.shopPrice) : t.shopPriceHint} value={value.shopPrice} onChange={(shopPrice) => set({ shopPrice })} maxLength={9} />
            <div className="grid content-start gap-1.5">
              <span className="font-medium">{t.stock}</span>
              <Segments label={t.stockOf(name)} value={value.stock} options={(['in', 'low', 'out', 'unknown'] as const).map((s) => [s, t.stocks[s]] as const)} onChange={(stock) => set({ stock })} />
            </div>
          </div>
          <LongField label={t.staffNote} hint={t.staffNoteHint} value={value.staffNote} onChange={(staffNote) => set({ staffNote })} />
          <PriceBlock block="brandPrice" value={value.brandPrice} onChange={(brandPrice) => set({ brandPrice })} />
          <PriceBlock block="sellerPrice" value={value.sellerPrice} onChange={(sellerPrice) => set({ sellerPrice })} />
          {onRemove && (asking ? (
            <div className="grid gap-3 rounded-card bg-pale p-4">
              <p className="font-medium">{t.removeAsk(name)}</p>
              <div className="flex flex-wrap gap-2">
                <Button look="strong" onClick={onRemove}>{t.removeYes}</Button>
                <Button look="outline" autoFocus onClick={() => setAsking(false)}>{t.keep}</Button>
              </div>
            </div>
          ) : (
            <Button look="outline" autoFocus={asking === false} className="justify-self-start" onClick={() => setAsking(true)}>{t.remove}</Button>
          ))}
        </div>
      </div>
    </li>
  )
}
