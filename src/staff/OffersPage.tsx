import { useState } from 'react'
import type { Offer } from '../../lib/schema.ts'
import { toWords } from '../../lib/search.ts'
import { SampleMark } from '../components/Bits.tsx'
import { Button, buttonStyle } from '../components/ui/button.tsx'
import { date } from '../format.ts'
import { useLanguage } from '../language.tsx'
import { Link } from '../router.tsx'
import { useStaff, useWords } from './api.tsx'
import { added, isMonthly, targetWords, terms, whyNotSeen } from './OfferFacts.ts'
import { OfferForm } from './OfferForm.tsx'
import { Badge, Panel, SearchField, Warning } from './ui.tsx'

const STEP = 30

function OfferRow({ offer: o }: { offer: Offer }) {
  const { catalog, today } = useStaff()
  const { text } = useLanguage()
  const t = useWords('offers')
  const why = whyNotSeen(o, today)
  const day = (value: string) => date(value, text)
  const dates = o.start && o.end ? t.runs(day(o.start), day(o.end)) : o.start ? t.runsFrom(day(o.start)) : o.end ? t.runsTo(day(o.end)) : t.noDates
  const noFee = isMonthly(o.kind) && o.fee === null
  const unknown = o.end === null ? (noFee ? t.noEndNoFee : t.noEndShort) : noFee ? t.noFeeShort : null
  return (
    <li data-offer={o.id}>
      <Panel className="grid h-full content-start gap-2">
        <h2 className="text-name">
          <Link href={`/staff/offers/${o.id}`} className="-mt-2 inline-flex min-h-12 items-center underline underline-offset-4">{o.label}</Link>
        </h2>
        <p className="flex flex-wrap items-center gap-2"><Badge strong={why === null}>{why === null ? t.seen : t.notSeen}</Badge>{o.sample && <SampleMark />}{why && <span>{t.why[why]}</span>}</p>
        <p className="font-medium">{[terms(o, text, t), ...o.lenders].filter(Boolean).join(', ') || t.kinds[o.kind]}</p>
        <p className="text-quiet">{targetWords(catalog, o.appliesTo, text, t)}</p>
        <p className="text-quiet">{t.kinds[o.kind]}. {t.where}: {t.wheres[o.where]}. {dates}.</p>
        {unknown && <Warning>{unknown}</Warning>}
        {o.toBeConfirmed.length > 0 && <p className="text-small"><span className="font-semibold">{t.confirm}:</span> <span lang="en">{o.toBeConfirmed.join(', ')}</span></p>}
      </Panel>
    </li>
  )
}

function List() {
  const { catalog } = useStaff()
  const { text } = useLanguage()
  const t = useWords('offers')
  const c = useWords('common')
  const [typed, setTyped] = useState('')
  const [most, setMost] = useState(STEP)
  const wanted = toWords(typed)
  const found = catalog.offers.filter((o) => {
    const words = toWords([o.label, terms(o, text, t), t.kinds[o.kind], targetWords(catalog, o.appliesTo, text, t), t.wheres[o.where], ...o.lenders].join(' '))
    return wanted.every((w) => words.some((word) => word.startsWith(w)))
  }).sort((a, b) => Number(b.id === added.id) - Number(a.id === added.id))
  return (
    <div className="grid gap-5 *:min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1>{t.title}</h1>
        <Link href="/staff/offers/new" className={buttonStyle({ look: 'strong' })}>{t.add}</Link>
      </div>
      <SearchField label={t.search} value={typed} onChange={(v) => { setTyped(v); setMost(STEP) }} />
      <p role="status" className="text-quiet">{found.length ? t.count(found.length) : t.none}</p>
      <ul className="grid gap-3 *:min-w-0 lg:grid-cols-2">{found.slice(0, most).map((o) => <OfferRow key={o.id} offer={o} />)}</ul>
      {found.length > most && <Button className="justify-self-start" onClick={() => setMost(most + STEP)}>{c.showMore}</Button>}
    </div>
  )
}

function Edit({ id }: { id: string }) {
  const { catalog } = useStaff()
  const t = useWords('offers')
  const c = useWords('common')
  const [opened, setOpened] = useState(0)
  const offer = catalog.offers.find((o) => o.id === id) ?? null
  const isNew = id === 'new'
  return (
    <div className="grid gap-5 *:min-w-0">
      <Link href="/staff/offers" className={buttonStyle({ className: 'justify-self-start' })}>{c.back}</Link>
      <h1>{isNew ? t.addTitle : t.editTitle}</h1>
      {isNew || offer ? <OfferForm key={opened} saved={offer} onReload={() => setOpened(opened + 1)} /> : <p>{t.missing}</p>}
    </div>
  )
}

export function OffersPage({ rest }: { rest: string }) {
  return rest ? <Edit key={rest} id={rest} /> : <List />
}
