import { useState } from 'react'
import { change } from '../../lib/records.ts'
import { shopSchema, type Shop } from '../../lib/schema.ts'
import { SampleMark } from '../components/Bits.tsx'
import { date } from '../format.ts'
import { useLanguage } from '../language.tsx'
import { useStaff, useWords } from './api.tsx'
import { rebaseFields, same } from './ProductDraft.ts'
import { SaveBar } from './ProductSaveBar.tsx'
import { LongField, Switch, TextField, Warning } from './ui.tsx'

const toDraft = (s: Shop) => ({ name: s.name, address: s.address ?? '', phone: s.phone, timings: s.timings ?? '', whatsapp: s.whatsapp ?? '', real: !s.sample })
const fields = ['name', 'address', 'phone', 'timings'] as const
const looksSample = (value: string) => /sample/i.test(value) || /^[0 ]+$/.test(value)

export function ShopPage(_: { rest: string }) {
  const { catalog: { shop }, today, save } = useStaff()
  const { text } = useLanguage()
  const c = useWords('common')
  const t = useWords('shop')
  const [{ base, typed }, setState] = useState(() => ({ base: toDraft(shop), typed: toDraft(shop) }))
  const [faults, setFaults] = useState<string[]>([])
  const now = toDraft(shop)
  // Someone's save or an undo: show it, and keep what is typed here.
  if (!same(now, base)) setState({ base: now, typed: rebaseFields(base, typed, now) })
  const set = (part: Partial<typeof typed>) => setState((s) => ({ ...s, typed: { ...s.typed, ...part } }))

  async function send() {
    const whatsapp = typed.whatsapp.trim() || null
    const found = fields.flatMap((f) => {
      const value = typed[f].trim()
      return !value ? (f === 'name' || f === 'phone' ? [t.empty(t[f])] : []) : typed.real && looksSample(value) ? [t.stillSample(t[f])] : []
    })
    if (!shopSchema.shape.whatsapp.safeParse(whatsapp).success) found.push(t.badWhatsapp)
    if (found.length) return setFaults([t.check, ...found])
    const row: Shop = { ...shop, name: typed.name.trim(), address: typed.address.trim() || null, phone: typed.phone.trim(), timings: typed.timings.trim() || null, whatsapp, sample: !typed.real }
    if (same(row, shop)) return setFaults([t.nothingChanged])
    const failed = await save([change('shop', { ...row, updatedAt: today })])
    setFaults(failed ? [failed] : [])
    if (!failed) setState((s) => ({ ...s, typed: toDraft(row) }))
  }

  return (
    <div className="grid max-w-[640px] gap-6">
      <div className="grid gap-1">
        <h1 className="flex flex-wrap items-center gap-3">{t.title} {shop.sample && <SampleMark />}</h1>
        <p className="text-quiet">{t.help} {t.updated(date(shop.updatedAt.slice(0, 10), text))}</p>
      </div>
      {shop.sample && <Warning>{t.sampleHelp}</Warning>}
      <form noValidate className="grid gap-5" onSubmit={(e) => e.preventDefault()}>
        <TextField label={t.name} value={typed.name} onChange={(name) => set({ name })} />
        <LongField label={`${t.address} (${c.optional})`} hint={t.canBeEmpty} value={typed.address} onChange={(address) => set({ address })} />
        <TextField label={t.phone} hint={t.phoneHint} type="tel" value={typed.phone} onChange={(phone) => set({ phone })} />
        <LongField label={`${t.timings} (${c.optional})`} hint={`${t.timingsHint} ${t.canBeEmpty}`} value={typed.timings} onChange={(timings) => set({ timings })} />
        <TextField label={`${t.whatsapp} (${c.optional})`} hint={t.whatsappHint} type="tel" value={typed.whatsapp} onChange={(whatsapp) => set({ whatsapp })} />
        {shop.sample && <Switch label={t.real} hint={t.realHint} on={typed.real} onChange={(real) => set({ real })} words={{ on: c.on, off: c.off }} />}
        <SaveBar faults={faults} unsaved={same(typed, base) ? null : t.notSaved} save={send} />
      </form>
    </div>
  )
}
