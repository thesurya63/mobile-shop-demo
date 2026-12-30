import { Trash2 } from 'lucide-react'
import { useState } from 'react'
import { change } from '../../lib/records.ts'
import type { Offer } from '../../lib/schema.ts'
import { liveSlides } from '../../lib/slides.ts'
import { slug } from '../../lib/slug.ts'
import { canSwitchOn } from '../../lib/staff-rules.ts'
import { SampleMark, Section } from '../components/Bits.tsx'
import { Button, buttonStyle } from '../components/ui/button.tsx'
import { useLanguage } from '../language.tsx'
import { go, Link } from '../router.tsx'
import { useStaff, useWords } from './api.tsx'
import { OfferExample } from './OfferExample.tsx'
import { added, isMonthly, type OfferWords } from './OfferFacts.ts'
import { OfferTargets } from './OfferTargets.tsx'
import { DayField, LongField, NumberField, Panel, Problem, SelectField, Switch, TextField, Warning } from './ui.tsx'

type Step = { worth: number | null; bonus: number | null }
/** What is typed so far. Names are kept as typed, and a step may be half filled. */
type Draft = Omit<Offer, 'lenders' | 'toBeConfirmed' | 'exchangeSteps' | 'note' | 'cashbackPaidWhen'> & {
  lenders: string
  toBeConfirmed: string
  note: string
  cashbackPaidWhen: string
  steps: Step[]
  newGroup: string
}

const NEW_GROUP = '+'
const kinds = ['loan', 'card_emi', 'full_payment_cashback', 'exchange_bonus', 'discount'] as const
const places = ['this_shop', 'brand_site_only', 'not_known'] as const
const blank: Offer = {
  id: '', label: '', appliesTo: { by: 'products', ids: [] }, kind: 'loan', lenders: [], downPaymentPercent: null, months: null, yearlyRatePercent: null, fee: null, payAtEndPercent: null, minPercentOnCard: null,
  cashback: null, cashbackPaidWhen: null, discount: null, exchangeSteps: [], start: null, end: null, where: 'not_known', okToTell: false, eitherOrGroup: null, note: null, toBeConfirmed: [], sample: false,
}

type Money = 'lenders' | 'downPaymentPercent' | 'months' | 'yearlyRatePercent' | 'fee' | 'payAtEndPercent' | 'minPercentOnCard' | 'cashback' | 'discount'
const fields: Record<Offer['kind'], readonly Money[]> = {
  loan: ['lenders', 'downPaymentPercent', 'months', 'yearlyRatePercent', 'fee', 'payAtEndPercent'],
  card_emi: ['lenders', 'downPaymentPercent', 'months', 'yearlyRatePercent', 'fee', 'payAtEndPercent', 'minPercentOnCard', 'cashback'],
  full_payment_cashback: ['lenders', 'minPercentOnCard', 'cashback'],
  exchange_bonus: [],
  discount: ['lenders', 'discount'],
}

const toDraft = ({ exchangeSteps, ...o }: Offer): Draft => ({
  ...o,
  lenders: o.lenders.join(', '),
  toBeConfirmed: o.toBeConfirmed.join('\n'),
  note: o.note ?? '',
  cashbackPaidWhen: o.cashbackPaidWhen ?? '',
  steps: exchangeSteps.map((s) => ({ worth: s.oldPhoneWorthAtLeast, bonus: s.bonus })),
  newGroup: '',
})

const split = (text: string, at: string) => text.split(at).map((s) => s.trim()).filter(Boolean)

/** The offer as it would be saved. A field that does not belong to this kind is emptied. */
function toOffer({ steps, newGroup, ...d }: Draft, has: (field: Money) => boolean): Offer {
  const only = (field: Exclude<Money, 'lenders'>) => (has(field) ? d[field] : null)
  return {
    ...d,
    label: d.label.trim(),
    lenders: has('lenders') ? split(d.lenders, ',') : [],
    downPaymentPercent: only('downPaymentPercent'),
    months: only('months'),
    yearlyRatePercent: only('yearlyRatePercent'),
    fee: only('fee'),
    payAtEndPercent: only('payAtEndPercent'),
    minPercentOnCard: only('minPercentOnCard'),
    cashback: only('cashback'),
    cashbackPaidWhen: has('cashback') ? d.cashbackPaidWhen.trim() || null : null,
    discount: only('discount'),
    exchangeSteps: d.kind === 'exchange_bonus' ? steps.flatMap((s) => (s.worth && s.bonus ? [{ oldPhoneWorthAtLeast: s.worth, bonus: s.bonus }] : [])) : [],
    eitherOrGroup: d.eitherOrGroup === NEW_GROUP ? slug(newGroup) || null : d.eitherOrGroup,
    note: d.note.trim() || null,
    toBeConfirmed: split(d.toBeConfirmed, '\n'),
  }
}

function issuesOf(d: Draft, o: Offer): (keyof OfferWords['issues'])[] {
  const a = o.appliesTo
  const steps = d.kind === 'exchange_bonus' ? d.steps.filter((s) => s.worth !== null || s.bonus !== null) : []
  const wrong: Record<keyof OfferWords['issues'], boolean> = {
    name: !o.label,
    target: a.by === 'types' ? a.types.length === 0 : a.by === 'family' ? !a.family : a.ids.length === 0,
    months: o.months === 0,
    percent: [o.downPaymentPercent, o.yearlyRatePercent, o.payAtEndPercent, o.minPercentOnCard].some((p) => p !== null && p > 100),
    zero: o.cashback === 0 || o.discount === 0,
    steps: steps.some((s, i) => !s.worth || !s.bonus || (i > 0 && s.worth <= (steps[i - 1]!.worth ?? 0))),
    dates: o.start !== null && o.end !== null && o.end < o.start,
    group: d.eitherOrGroup === NEW_GROUP && o.eitherOrGroup === null,
  }
  return (Object.keys(wrong) as (keyof typeof wrong)[]).filter((k) => wrong[k])
}

export function OfferForm({ saved, onReload }: { saved: Offer | null; onReload: () => void }) {
  const { catalog, today, save } = useStaff()
  const { language } = useLanguage()
  const t = useWords('offers')
  const c = useWords('common')
  const [start] = useState(saved)
  const [d, setDraft] = useState(() => toDraft(saved ?? blank))
  const [turnedOff, setTurnedOff] = useState(false)
  const [sure, setSure] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  const set = (next: Partial<Draft>) => {
    setDraft((old) => ({ ...old, ...next }))
    setProblem(null)
  }
  // Something already saved in an unusual field stays visible, so it is never lost unseen.
  const has = (field: Money) => fields[d.kind].includes(field) || (start?.kind === d.kind && start[field] !== null && String(start[field]) !== '')
  const offer = toOffer(d, has)
  const monthly = isMonthly(d.kind)
  const old = !busy && start && JSON.stringify(saved) !== JSON.stringify(start)

  const slides = saved ? catalog.slides.filter((s) => s.link.to === 'offer' && s.link.id === saved.id) : []
  const shown = (c: typeof catalog) => new Set(liveSlides(c, today).map((s) => s.slide.id))
  const before = shown(catalog)
  const after = shown({ ...catalog, offers: catalog.offers.map((o) => (o.id === offer.id ? offer : o)) })
  const goes = slides.some((s) => before.has(s.id) && !after.has(s.id))
  const slideNames = slides.map((s) => s.words[language]).join('", "')

  const groups = [...new Set(catalog.offers.filter((o) => o.sample === d.sample).flatMap((o) => o.eitherOrGroup ?? []))]
  const inGroup = catalog.offers.filter((o) => o.id !== saved?.id && o.eitherOrGroup !== null && o.eitherOrGroup === offer.eitherOrGroup)

  const send = async (changes: Parameters<typeof save>[0]) => {
    setBusy(true)
    const failed = await save(changes)
    if (failed === null) return go('/staff/offers')
    setProblem(failed)
    setBusy(false)
  }
  const submit = () => {
    const issues = issuesOf(d, offer)
    if (issues.length) return setProblem([t.fix, ...issues.map((i) => t.issues[i])].join(' '))
    setProblem(null)
    if (saved) return void send([change('offers', offer)])
    const taken = new Set(['new', ...catalog.offers.map((o) => o.id)])
    const base = slug(offer.label).slice(0, 60).replace(/-$/, '') || 'offer'
    let id = base
    for (let n = 2; taken.has(id); n++) id = `${base}-${n}`
    added.id = id
    void send([change('offers', { ...offer, id })])
  }

  const number = (field: Exclude<Money, 'lenders'>, label: string, hint?: string, decimals = false) =>
    has(field) && <NumberField label={label} hint={hint} decimals={decimals} value={d[field]} onChange={(value) => set({ [field]: value })} />
  const setStep = (i: number, step: Partial<Step>) => set({ steps: d.steps.map((s, n) => (n === i ? { ...s, ...step } : s)) })

  return (
    <form noValidate onSubmit={(e) => { e.preventDefault(); submit() }} className="grid gap-8 *:min-w-0 lg:grid-cols-[1fr_440px]">
      <div className="grid content-start gap-8 *:min-w-0">
        {old && (
          <div className="grid gap-3">
            <Warning>{t.changedByOther}</Warning>
            <Button className="justify-self-start" onClick={onReload}>{t.loadNew}</Button>
          </div>
        )}
        {slides.length > 0 && (
          <div data-slide-linked>
            <Warning>{t.slideUses(slideNames)} <span className="block">{t.slideRule}</span></Warning>
          </div>
        )}

        <Section title={t.about}>
          {d.sample && <SampleMark />}
          <TextField label={t.name} hint={t.nameHint} value={d.label} onChange={(label) => set({ label })} />
          <SelectField label={t.kind} value={d.kind} onChange={(kind) => set({ kind: kind as Offer['kind'] })} options={kinds.map((k) => [k, t.kinds[k]])} />
          {has('lenders') && <TextField label={t.lenders} hint={t.lendersHint} value={d.lenders} onChange={(lenders) => set({ lenders })} />}
        </Section>

        <Section title={t.targets}>
          <OfferTargets target={d.appliesTo} sample={d.sample} onChange={(appliesTo) => set({ appliesTo })} />
        </Section>

        <Section title={d.kind === 'exchange_bonus' ? t.steps : t.money}>
          {d.kind === 'exchange_bonus' ? (
            <>
              <p className="text-small text-quiet">{t.stepsHint}</p>
              {d.steps.map((s, i) => (
                <div key={i} className="grid items-end gap-3 rounded-card border border-quiet/40 p-4 sm:grid-cols-[1fr_1fr_auto]">
                  <NumberField label={t.worth(i + 1)} value={s.worth} onChange={(worth) => setStep(i, { worth })} />
                  <NumberField label={t.bonus(i + 1)} value={s.bonus} onChange={(bonus) => setStep(i, { bonus })} />
                  <Button aria-label={t.removeStep(i + 1)} onClick={() => set({ steps: d.steps.filter((_, n) => n !== i) })} className="justify-self-start px-3"><Trash2 className="size-5" aria-hidden="true" /></Button>
                </div>
              ))}
              <Button className="justify-self-start" onClick={() => set({ steps: [...d.steps, { worth: null, bonus: null }] })}>{t.addStep}</Button>
            </>
          ) : (
            <>
              <p className="text-small text-quiet">{t.empty}</p>
              <div className="grid gap-4 sm:grid-cols-2">
                {number('months', t.months)}
                {number('downPaymentPercent', t.down, undefined, true)}
                {number('yearlyRatePercent', t.rate, t.rateHint, true)}
                {number('fee', t.fee, t.feeHint)}
                {number('payAtEndPercent', t.payAtEnd, t.payAtEndHint, true)}
                {number('minPercentOnCard', t.minOnCard, undefined, true)}
                {number('cashback', t.cashback)}
                {has('cashback') && <TextField label={t.paidWhen} hint={t.paidWhenHint} value={d.cashbackPaidWhen} onChange={(cashbackPaidWhen) => set({ cashbackPaidWhen })} />}
                {number('discount', t.discount)}
              </div>
              {monthly && d.downPaymentPercent === null && <Warning>{t.noDown}</Warning>}
              {monthly && d.yearlyRatePercent === null && <Warning>{t.noRate}</Warning>}
              {monthly && d.fee === null && <Warning>{t.noFee}</Warning>}
            </>
          )}
        </Section>

        <Section title={t.whenWhere}>
          <SelectField
            label={t.where}
            value={d.where}
            options={places.map((p) => [p, t.wheres[p]])}
            onChange={(value) => {
              const where = value as Offer['where']
              setTurnedOff(!canSwitchOn({ where }) && (d.okToTell || turnedOff))
              set({ where, okToTell: d.okToTell && canSwitchOn({ where }) })
            }}
          />
          <div data-turned-off role="status" className="empty:hidden">{turnedOff && <Warning>{t.turnedOff}</Warning>}</div>
          <div className="grid gap-4 sm:grid-cols-2">
            <DayField label={t.start} value={d.start} onChange={(value) => set({ start: value })} />
            <DayField label={t.end} value={d.end} onChange={(end) => set({ end })} />
          </div>
          {d.start === null && <Warning>{t.noStart}</Warning>}
          {d.end === null && <Warning>{t.noEnd}</Warning>}
        </Section>

        <Section title={t.more}>
          <SelectField
            label={t.group}
            hint={inGroup.length ? t.groupWith([...new Set(inGroup.map((o) => o.label))].join(', ')) : t.groupHint}
            value={d.eitherOrGroup ?? ''}
            onChange={(group) => set({ eitherOrGroup: group || null })}
            options={[['', t.groupNone], ...groups.map((g) => [g, g.replaceAll('-', ' ')] as const), [NEW_GROUP, t.groupNew]]}
          />
          {d.eitherOrGroup === NEW_GROUP && <TextField label={t.groupName} value={d.newGroup} onChange={(newGroup) => set({ newGroup })} />}
          <LongField label={t.note} hint={t.noteHint} value={d.note} onChange={(note) => set({ note })} />
          <LongField label={t.confirm} hint={t.confirmHint} value={d.toBeConfirmed} onChange={(toBeConfirmed) => set({ toBeConfirmed })} />
        </Section>
      </div>

      {/* On a wide screen this column stays in view, with Save at its foot. */}
      <div className="grid content-start gap-6 self-end *:min-w-0 lg:sticky lg:bottom-5">
        <OfferExample offer={offer} />
        <div className="grid gap-3">
          <Switch
            label={t.tell}
            hint={canSwitchOn(d) ? t.tellHint : d.where === 'brand_site_only' ? t.tellElsewhere : t.tellUnknown}
            on={d.okToTell}
            onChange={(okToTell) => set({ okToTell })}
            words={c}
            disabled={!canSwitchOn(d)}
          />
          <div role="status" className="empty:hidden">
            {d.okToTell && offer.toBeConfirmed.length > 0 && <Warning>{t.stillToConfirm}</Warning>}
          </div>
        </div>
        <div className="grid gap-3">
          <div data-slide-warning role="status" className="empty:hidden">{goes && <Warning>{t.slideUses(slideNames)} <strong className="block font-semibold">{t.slideGoes}</strong></Warning>}</div>
          <Problem>{problem}</Problem>
          <div className="flex gap-3">
            <Button type="submit" look="strong" disabled={busy} className="min-h-14 flex-1">{busy ? c.saving : c.save}</Button>
            <Link href="/staff/offers" className={buttonStyle({ className: 'min-h-14' })}>{c.cancel}</Link>
          </div>
        </div>
        {saved && (sure ? (
          <Panel className="grid gap-3">
            <p className="font-medium">{slides.length ? t.deleteNo(slideNames) : t.deleteSure}</p>
            <div className="flex flex-wrap gap-3">
              {slides.length
                ? <Link href={`/staff/banner/${slides[0]!.id}`} className={buttonStyle({ look: 'strong' })}>{t.openSlide}</Link>
                : <Button look="strong" disabled={busy} onClick={() => void send([{ kind: 'offers', id: saved.id, after: null }])}>{t.deleteYes}</Button>}
              <Button onClick={() => setSure(false)}>{c.cancel}</Button>
            </div>
          </Panel>
        ) : <Button look="outline" className="justify-self-start" onClick={() => setSure(true)}>{t.delete}</Button>)}
      </div>
    </form>
  )
}
