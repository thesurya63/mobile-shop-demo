import { useEffect, useRef, useState } from 'react'
import { Button } from '../components/ui/button.tsx'
import { useLanguage } from '../language.tsx'
import { useStaff, useWords, type HistoryEntry } from './api.tsx'
import { HistoryDifference } from './HistoryDifference.tsx'
import { historyWords } from './HistoryRows.ts'
import { Badge, Panel, Problem } from './ui.tsx'
import { useWhen } from './when.ts'

const PAGE = 30
/** An entry with more lines than this starts closed. */
const LONG = 8
const FEW = 3

function Changes({ entry }: { entry: HistoryEntry }) {
  const { catalog } = useStaff()
  const { text, language } = useLanguage()
  const t = useWords('history')
  const [open, setOpen] = useState(false)
  const { name, differences } = historyWords(t, text, language, catalog, entry.changes)
  const all = entry.changes.map((c) => ({ key: `${c.kind} ${c.id}`, name: name(c), result: !c.before ? t.added : c.after ? t.changed : t.removed, fields: differences(c) }))
  const long = all.reduce((n, c) => n + 1 + c.fields.length, 0) > LONG
  const closed = long && !open
  const shown = closed ? all.slice(0, FEW) : all
  const left = entry.count - shown.length
  return (
    <div className="grid gap-3">
      <ul className="grid gap-3">
        {shown.map((c) => (
          <li key={c.key} className="grid gap-2">
            <p className="wrap-anywhere"><Badge>{c.result}</Badge> <span className="font-medium">{c.name}</span></p>
            {!closed && c.fields.length > 0 && <dl className="grid gap-2">{c.fields.map((f) => <HistoryDifference key={f.field} {...f} words={t} />)}</dl>}
          </li>
        ))}
      </ul>
      {left > 0 && <p className="text-quiet">{t.andMore(left)}</p>}
      {long && <Button aria-expanded={open} onClick={() => setOpen(!open)} className="justify-self-start">{open ? t.showLess : t.showAll}</Button>}
    </div>
  )
}

const focus = (box: HTMLElement | null) => box?.focus()

/** Asks once, in place. */
function UndoLast({ onProblem, onUndone }: { onProblem: (problem: string | null) => void; onUndone: () => void }) {
  const { undo } = useStaff()
  const t = useWords('history')
  const c = useWords('common')
  const [step, setStep] = useState<'start' | 'ask' | 'back'>('start')
  const [busy, setBusy] = useState(false)
  if (step !== 'ask') return <Button autoFocus={step === 'back'} onClick={() => setStep('ask')} className="justify-self-start">{t.undo}</Button>
  return (
    <div role="group" aria-label={t.sure} tabIndex={-1} ref={focus} className="grid gap-3 rounded-card border-2 border-ink p-4">
      <p className="font-medium">{t.sure}</p>
      <div className="flex flex-wrap gap-2">
        <Button
          look="strong"
          disabled={busy}
          onClick={async () => {
            setBusy(true)
            onProblem(null)
            const failed = await undo()
            onProblem(failed)
            setBusy(false)
            setStep('back')
            if (failed === null) onUndone()
          }}
        >
          {t.yesUndo}
        </Button>
        <Button disabled={busy} onClick={() => setStep('back')}>{c.cancel}</Button>
      </div>
    </div>
  )
}

export function HistoryPage() {
  const { history, version } = useStaff()
  const { text } = useLanguage()
  const t = useWords('history')
  const c = useWords('common')
  const when = useWhen()
  const title = useRef<HTMLHeadingElement>(null)
  const [entries, setEntries] = useState<HistoryEntry[] | null>(null)
  const [more, setMore] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  /** Goes up with each fresh start, so a late answer is dropped. */
  const round = useRef(0)

  const read = async (from: HistoryEntry[]) => {
    const mine = from.length ? round.current : ++round.current
    setBusy(true)
    setFailed(false)
    const next = await history(from.at(-1)?.id)
    if (mine !== round.current) return
    setBusy(false)
    setFailed(next === null)
    if (!next) return
    setEntries([...from, ...next])
    setMore(next.length === PAGE)
  }
  useEffect(() => {
    void read([])
    return () => { round.current++ }
  }, [version])

  return (
    <div className="grid gap-5 *:min-w-0">
      <div>
        <h1 ref={title} tabIndex={-1}>{t.title}</h1>
        <p className="text-quiet">{t.onlyLast}</p>
      </div>
      <div className="-mb-5 [&>[role=alert]:not(:empty)]:mb-5"><Problem>{problem}</Problem></div>
      {!entries && busy && <p role="status" className="text-quiet">{t.loading}</p>}
      {entries && (
        <ol className="grid gap-4 *:min-w-0">
          {entries.map((e, i) => {
            const undone = entries.find((o) => o.id === e.undoes)
            return (
              <li key={e.id} data-entry={e.id}>
                <Panel className="grid gap-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                    <h2 className="text-body">{t.what[e.what]}</h2>
                    <p className="text-quiet"><span className="font-medium text-ink">{e.who}</span>, <time dateTime={new Date(e.at).toISOString()}>{when(e.at)}</time></p>
                  </div>
                  {e.what === 'undo' && <p>{undone ? t.undid(undone.who, when(undone.at)) : t.undidBefore}</p>}
                  {e.what === 'start' ? <p>{t.records(e.count)}</p> : <Changes entry={e} />}
                  {i === 0 && e.id === version && (e.what === 'save' || e.what === 'upload') && <UndoLast onProblem={setProblem} onUndone={() => title.current?.focus()} />}
                </Panel>
              </li>
            )
          })}
        </ol>
      )}
      {failed && <><Problem>{t.failed}</Problem><Button onClick={() => void read(entries ?? [])} className="justify-self-start">{text.tryAgain}</Button></>}
      {more && !failed && <Button disabled={busy} onClick={() => void read(entries ?? [])} className="justify-self-start">{c.showMore}</Button>}
    </div>
  )
}
