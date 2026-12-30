import { useEffect, useMemo, useRef, useState } from 'react'
import type { Upload, UploadRow } from '../../lib/csv.ts'
import { Button } from '../components/ui/button.tsx'
import { rupees } from '../format.ts'
import { useLanguage } from '../language.tsx'
import { useStaff, useWords } from './api.tsx'
import { HistoryDifference } from './HistoryDifference.tsx'
import { ListRows } from './ListRows.tsx'
import { Badge, Problem, Segments, Warning } from './ui.tsx'
import { tooHeavy } from './UploadFile.ts'

const results = ['refused', 'changed', 'added', 'same'] as const
type Result = (typeof results)[number]
export type Counts = Record<Result, number>

function PlanRow({ row }: { row: UploadRow }) {
  const { text } = useLanguage()
  const t = useWords('upload')
  const h = useWords('history')
  const show = (field: string, value: string) => {
    if (value === '') return h.empty
    if (field === 'shop_price') return rupees(Number(value))
    if (field === 'hidden') return value === 'true' ? h.yes : h.no
    if (field === 'stock') return value === 'unknown' ? h.stockUnknown : text.stock[value as 'in' | 'low' | 'out']
    return value
  }
  return (
    <li data-line={row.line} data-result={row.result} className="grid gap-2 rounded-card border border-quiet/30 p-4">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="text-small text-quiet">{t.line(row.line)}</span>
        <span className="min-w-0 font-semibold wrap-anywhere">{row.name || t.noName}</span>
        <Badge strong={row.result === 'refused'}>{t.rowResults[row.result]}</Badge>
      </div>
      {row.result === 'refused' && <p className="wrap-anywhere">{t.refusals[row.why](row.value)}</p>}
      {(row.result === 'added' || row.result === 'changed') && row.notes.length > 0 && (
        <dl className="grid gap-2">
          {row.notes.map((n) => <HistoryDifference key={n.field} field={t.fields[n.field] ?? n.field} before={row.result === 'added' && n.before === '' ? null : show(n.field, n.before)} after={show(n.field, n.after)} words={t} />)}
        </dl>
      )}
    </li>
  )
}

export function UploadPlan({ file, plan, onSaved, onCancel }: { file: string; plan: Extract<Upload, { ok: true }>; onSaved: (counts: Counts) => void; onCancel: () => void }) {
  const { catalog, save } = useStaff()
  const t = useWords('upload')
  const c = useWords('common')
  const [filter, setFilter] = useState<Result | 'all'>('all')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const title = useRef<HTMLHeadingElement>(null)
  useEffect(() => title.current?.focus(), [])

  const counts = useMemo(() => {
    const n: Counts = { refused: 0, changed: 0, added: 0, same: 0 }
    for (const row of plan.rows) n[row.result]++
    return n
  }, [plan])
  const heavy = useMemo(() => tooHeavy(plan.changes, catalog), [plan, catalog])
  const toSave = counts.added + counts.changed
  const rows = filter === 'all' ? plan.rows : plan.rows.filter((r) => r.result === filter)

  return (
    <section aria-labelledby="plan" className="grid gap-5 *:min-w-0">
      <div>
        <h2 id="plan" ref={title} tabIndex={-1} className="outline-none">{t.check}</h2>
        <p className="text-quiet wrap-anywhere">{t.file(file)}</p>
      </div>
      <Warning>
        <strong>{t.notSaved}</strong> {toSave === 0 ? (counts.same === 0 ? t.allRefused : t.nothing) : counts.refused > 0 && t.leftOut(counts.refused)}
      </Warning>
      {plan.ignored.length > 0 && <p className="text-small text-quiet wrap-anywhere">{t.ignored(plan.ignored.join(', '))}</p>}
      <div className="grid">
        <div className="[&>[role=alert]:not(:empty)]:mb-5"><Problem>{heavy ? t.problems.heavy : problem}</Problem></div>
        <div className="flex flex-wrap gap-2">
          {toSave > 0 && !heavy && (
            <Button
              look="strong"
              disabled={busy}
              className="min-h-14"
              onClick={async () => {
                setBusy(true)
                setProblem(null)
                const failed = await save(plan.changes, { upload: true })
                if (failed === null) return onSaved(counts)
                setProblem(failed)
                setBusy(false)
              }}
            >
              {busy ? c.saving : t.confirm(toSave)}
            </Button>
          )}
          <Button disabled={busy} onClick={onCancel} className="min-h-14">{c.cancel}</Button>
        </div>
      </div>
      <Segments label={t.filter} value={filter} onChange={setFilter} options={[['all', `${t.all} ${plan.rows.length}`], ...results.map((r) => [r, `${t.results[r]} ${counts[r]}`] as const)]} />
      {rows.length === 0 ? <p className="text-quiet">{t.noRows}</p> : <ListRows key={filter} rows={rows}>{(row) => <PlanRow key={row.line} row={row} />}</ListRows>}
    </section>
  )
}
