import { useEffect, useRef, useState } from 'react'
import { cn } from '@/lib'
import { MOST_NOTE, noteProblem, readCode, showCode, type MonthCount, type SavedQuote, type Step } from '../../lib/quote.ts'
import { Statement } from '../components/Statement.tsx'
import { Button } from '../components/ui/button.tsx'
import { date, rupees } from '../format.ts'
import { useLanguage } from '../language.tsx'
import { Link } from '../router.tsx'
import { useStaff, useWords } from './api.tsx'
import { ListRows } from './ListRows.tsx'
import { Badge, LongField, Panel, Problem, SearchField, Segments, Warning } from './ui.tsx'
import { useWhen } from './when.ts'

const PAGE = 30
type Change = (quote: SavedQuote) => void

function Note({ quote: q, onChange }: { quote: SavedQuote; onChange: Change }) {
  const { setQuoteNote } = useStaff()
  const t = useWords('quotes')
  const c = useWords('common')
  const [typed, setTyped] = useState<string | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  if (typed === null) {
    return (
      <div className="grid gap-2">
        {q.note && <p className="whitespace-pre-line wrap-anywhere"><span className="font-medium">{t.note}:</span> {q.note}</p>}
        <Button onClick={() => setTyped(q.note)} className="justify-self-start">{q.note ? t.changeNote : t.addNote}</Button>
      </div>
    )
  }
  return (
    <form
      className="grid gap-3"
      onSubmit={async (e) => {
        e.preventDefault()
        const wrong = noteProblem(typed.trim())
        if (wrong) return setProblem(t.noteProblems[wrong])
        setBusy(true)
        const answer = await setQuoteNote(q.code, typed)
        setBusy(false)
        if (typeof answer === 'string') return setProblem(answer)
        setProblem(null)
        setTyped(null)
        onChange(answer)
      }}
    >
      <LongField label={t.note} hint={t.noteHint} value={typed} onChange={setTyped} maxLength={MOST_NOTE} autoFocus />
      <Problem>{problem}</Problem>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" look="strong" disabled={busy}>{t.saveNote}</Button>
        <Button disabled={busy} onClick={() => { setTyped(null); setProblem(null) }}>{c.cancel}</Button>
      </div>
    </form>
  )
}

function Steps({ quote: q, onChange }: { quote: SavedQuote; onChange: Change }) {
  const { setQuoteStep } = useStaff()
  const t = useWords('quotes')
  const when = useWhen()
  const [problem, setProblem] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const done: Record<Step, { at: number; by: string } | null> = {
    received: q.received,
    called: q.called,
    bought: q.outcome?.what === 'bought' ? q.outcome : null,
    not_interested: q.outcome?.what === 'not_interested' ? q.outcome : null,
  }
  const press = async (step: Step) => {
    if (busy) return
    setBusy(true)
    const answer = await setQuoteStep(q.code, step, !done[step])
    setBusy(false)
    if (typeof answer === 'string') return setProblem(answer)
    setProblem(null)
    onChange(answer)
  }
  const later = q.called !== null || q.outcome !== null
  const shown: Step[] = q.received ? ['received', 'called', 'bought', 'not_interested'] : ['received']
  return (
    <div className="grid gap-3">
      {!q.received && <Warning>{t.neverSent}</Warning>}
      <div role="group" aria-label={t.steps} className="flex flex-wrap gap-2">
        {shown.map((step) => (
          <Button
            key={step}
            aria-pressed={done[step] !== null}
            disabled={step === 'received' && later}
            look={done[step] || !q.received ? 'strong' : undefined}
            onClick={() => void press(step)}
          >
            {t.step[step]}
          </Button>
        ))}
      </div>
      <div className={cn(!problem && '-mt-3')}><Problem>{problem}</Problem></div>
      {q.received && (
        <ul className="grid gap-0.5 text-small text-quiet">
          {shown.map((step) => done[step] && <li key={step}>{t.pressed(t.step[step], done[step].by, when(done[step].at))}</li>)}
          <li>{t.takeBack}</li>
        </ul>
      )}
    </div>
  )
}

function QuoteCard({ quote: q, onChange }: { quote: SavedQuote; onChange: Change }) {
  const { text } = useLanguage()
  const t = useWords('quotes')
  const when = useWhen()
  const { quote } = q
  const { amounts } = quote
  const status: Step | 'new' = q.outcome?.what ?? (q.called ? 'called' : q.received ? 'received' : 'new')
  const way = quote.custom ? text.customEstimate : quote.way === 'estimate' ? text.estimateTitle : quote.way ? text.ways[quote.way] : text.payFull
  return (
    <Panel className="grid gap-4 *:min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <h2 className="tracking-wider">{showCode(q.code)}</h2>
        <Badge strong={status !== 'new'}>{t.status[status]}</Badge>
      </div>
      <div className="grid gap-1">
        <p className="text-name font-bold">{[quote.product.name, ...quote.options.map((o) => o.value)].join(', ')}</p>
        <p>{rupees(quote.price)} <span className="text-quiet">({quote.priceFrom ? text.priceFrom(quote.priceFrom.source, date(quote.priceFrom.readOn, text)) : text.shopPrice})</span></p>
        <p>{way}{quote.offer && !quote.custom && `: ${[quote.offer.label, ...quote.offer.lenders].join(', ')}`}</p>
        {amounts && amounts.loan > 0 && <p><span className="font-semibold">{text.aMonth(rupees(amounts.monthly))}</span>, {text.months(amounts.months)}. {text.downPayment}: {rupees(amounts.downPayment)}{quote.rate ? `. ${text.interestYear}: ${quote.rate}%` : ''}</p>}
        {quote.items.length > 0 && <p>{t.with(quote.items.map((i) => i.name).join(', '))}</p>}
        {quote.exchange && <p>{text.exchange}</p>}
        <p className="text-small text-quiet">{text.estimate}</p>
        <p className="text-small text-quiet">{t.pressedAt} <time dateTime={new Date(q.at).toISOString()}>{when(q.at)}</time></p>
      </div>
      {quote.differs && <Warning>{t.differs}</Warning>}
      <details>
        <summary className="press flex min-h-12 w-fit cursor-pointer items-center rounded-card bg-pale px-4 font-medium">{t.allAmounts}</summary>
        <div className="pt-3"><Statement price={quote.price} amounts={amounts} discount={quote.discount} total={quote.total} items={quote.items} cashback={quote.cashback} heading={null} /></div>
      </details>
      <Steps quote={q} onChange={onChange} />
      {q.received && <Note quote={q} onChange={onChange} />}
    </Panel>
  )
}

function QuoteList() {
  const { quotes } = useStaff()
  const { text } = useLanguage()
  const t = useWords('quotes')
  const c = useWords('common')
  const [typed, setTyped] = useState('')
  const [show, setShow] = useState<'all' | 'open'>('all')
  const [found, setFound] = useState<SavedQuote[] | null>(null)
  const [more, setMore] = useState(false)
  const [state, setState] = useState<'busy' | 'failed' | 'ready'>('busy')
  /** Goes up with each fresh start, so a late answer is dropped. */
  const round = useRef(0)
  const code = readCode(typed)
  // A code is looked for among all quotes.
  const onlyOpen = show === 'open' && code === ''

  const read = async (from: SavedQuote[]) => {
    const mine = ++round.current
    setState('busy')
    const next = await quotes({ code, onlyOpen, before: from.at(-1)?.id })
    if (mine !== round.current) return
    setState(next ? 'ready' : 'failed')
    if (!next) return
    setFound([...from, ...next])
    setMore(next.length === PAGE)
  }
  useEffect(() => {
    // Typing a code asks the server once, not for every letter.
    const timer = setTimeout(() => void read([]), code ? 250 : 0)
    return () => { clearTimeout(timer); round.current++ }
  }, [code, onlyOpen])

  return (
    <>
      <SearchField label={t.search} value={typed} onChange={setTyped} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segments label={t.show} value={show} onChange={(s) => { setShow(s); setTyped('') }} options={[['all', t.all], ['open', t.open]]} />
        <Button disabled={state === 'busy'} onClick={() => void read([])}>{t.refresh}</Button>
      </div>
      <div role="status" className="-mt-5 not-empty:mt-0">
        {state === 'busy' && !found && <p className="text-quiet">{t.loading}</p>}
        {state === 'ready' && found?.length === 0 && <p className="rounded-card bg-pale p-4">{code ? t.notFound : onlyOpen ? t.noneOpen : t.none}</p>}
      </div>
      {found && found.length > 0 && (
        <ol className="grid gap-4 *:min-w-0 lg:grid-cols-2">
          {found.map((q) => <li key={q.id} data-quote={q.code}><QuoteCard quote={q} onChange={(now) => setFound((all) => all && all.map((o) => (o.id === now.id ? now : o)))} /></li>)}
        </ol>
      )}
      {state === 'failed' && <><Problem>{t.failed}</Problem><Button onClick={() => void read([])} className="justify-self-start">{text.tryAgain}</Button></>}
      {more && state !== 'failed' && <Button disabled={state === 'busy'} onClick={() => void read(found ?? [])} className="justify-self-start">{c.showMore}</Button>}
    </>
  )
}

function Count() {
  const { quoteCount } = useStaff()
  const { text } = useLanguage()
  const t = useWords('quotes')
  const [months, setMonths] = useState<MonthCount[] | null | undefined>(undefined)
  const read = async () => { setMonths(undefined); setMonths(await quoteCount()) }
  useEffect(() => { void read() }, [])
  if (months === undefined) return <p role="status" className="text-quiet">{t.loading}</p>
  if (months === null) return <><Problem>{t.failed}</Problem><Button onClick={() => void read()} className="justify-self-start">{text.tryAgain}</Button></>
  return (
    <>
      <p className="text-quiet">{t.countHelp}</p>
      {months.length === 0 && <p className="rounded-card bg-pale p-4">{t.noCount}</p>}
      <ListRows rows={months}>
        {(m) => (
          <li key={m.month} data-month={m.month}>
            <Panel className="grid gap-4">
              <h2>{date(m.month, text)}</h2>
              <dl className="grid grid-cols-3 gap-3">
                {(['received', 'called', 'bought'] as const).map((what) => (
                  <div key={what} className="flex flex-col-reverse justify-end rounded-card bg-pale p-3">
                    <dt className="text-small">{t.counted[what]}</dt>
                    <dd className="text-title font-bold">{m[what]}</dd>
                  </div>
                ))}
              </dl>
              <div className="grid gap-1">
                <h3 className="font-semibold">{t.mostAsked}</h3>
                <ol className="divide-y divide-quiet/25">
                  {m.products.slice(0, 10).map((p) => <li key={p.name} className="flex justify-between gap-4 py-2"><span>{p.name}</span><span className="font-semibold">{p.count}</span></li>)}
                </ol>
              </div>
            </Panel>
          </li>
        )}
      </ListRows>
    </>
  )
}

export function QuotesPage({ rest }: { rest: string }) {
  const t = useWords('quotes')
  const counting = rest === 'count'
  return (
    <div className="grid gap-5 *:min-w-0">
      <div className="grid gap-1">
        <h1>{counting ? t.countTitle : t.title}</h1>
        {!counting && <p className="text-quiet">{t.help}</p>}
      </div>
      <nav aria-label={t.views} className="flex flex-wrap gap-1">
        {([['', t.title], ['count', t.countTitle]] as const).map(([to, name]) => {
          const here = counting === (to === 'count')
          return <Link key={to} href={`/staff/quotes${to && `/${to}`}`} aria-current={here ? 'page' : undefined} className={cn('flex min-h-12 items-center rounded-card border-2 px-3.5 font-medium', here ? 'border-ink' : 'border-transparent bg-pale')}>{name}</Link>
        })}
      </nav>
      {counting ? <Count /> : <QuoteList />}
    </div>
  )
}
