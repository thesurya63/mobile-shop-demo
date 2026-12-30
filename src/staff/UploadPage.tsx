import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { cn } from '@/lib'
import { planUpload, sampleCsv } from '../../lib/csv.ts'
import { optionNames, optionsFor, productTypeNames } from '../../lib/product-types.ts'
import { Button, buttonStyle } from '../components/ui/button.tsx'
import { useStaff, useWords } from './api.tsx'
import { Problem } from './ui.tsx'
import { UploadExport } from './UploadExport.tsx'
import { download, readFile, type FileProblem } from './UploadFile.ts'
import { UploadPlan, type Counts } from './UploadPlan.tsx'

function Step({ n, title, help, children }: { n: number; title?: string; help: string; children?: ReactNode }) {
  return (
    <li className="flex gap-4">
      <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-full bg-ink font-bold text-white">{n}</span>
      <div className="grid min-w-0 flex-1 justify-items-start gap-2 pt-1">
        {title && <p className="font-semibold">{title}</p>}
        {children}
        <p className="text-quiet">{help}</p>
      </div>
    </li>
  )
}

function Columns() {
  const t = useWords('upload')
  const about: [string, string][] = [
    ['product', t.columns.product],
    ['brand', t.columns.brand],
    ['type', t.columns.type(productTypeNames.join(', '))],
    ['family', t.columns.family],
    ...optionNames.map((o): [string, string] => [o, t.columns.options(productTypeNames.filter((type) => optionsFor(type).includes(o)).join(', '))]),
    ['shop_price', t.columns.shop_price],
    ['stock', t.columns.stock],
    ['hidden', t.columns.hidden],
    ['staff_note', t.columns.staff_note],
  ]
  return (
    <details className="rounded-card bg-pale px-4">
      <summary className="min-h-12 py-3 font-semibold">{t.columnsTitle}</summary>
      <ul className="grid list-disc gap-1 pb-4 pl-5">{t.rules.map((r) => <li key={r}>{r}</li>)}</ul>
      <dl className="grid gap-3 pb-4 md:grid-cols-[140px_1fr]">
        {about.map(([name, help]) => <div key={name} className="contents"><dt className="font-semibold max-md:-mb-3">{name}</dt><dd>{help}</dd></div>)}
      </dl>
    </details>
  )
}

export function UploadPage() {
  const { catalog, today, version } = useStaff()
  const t = useWords('upload')
  const [file, setFile] = useState<{ name: string; text: string } | null>(null)
  const [reading, setReading] = useState(false)
  const [fileProblem, setFileProblem] = useState<FileProblem | null>(null)
  const [done, setDone] = useState<{ counts: Counts; version: number } | null>(null)
  const doneBox = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const plan = useMemo(() => file && planUpload(file.text, catalog, today), [file, catalog, today])
  // After an undo or a later save the message would no longer be true.
  const showDone = done?.version === version
  useEffect(() => { if (done) doneBox.current?.focus() }, [done])

  const problem = fileProblem ? t.problems[fileProblem]
    : plan?.ok === false ? (plan.why === 'empty' ? t.problems.empty : t.problems[plan.why](plan.value)) : null

  if (file && plan?.ok) {
    return (
      <div className="grid gap-5 *:min-w-0">
        <h1>{t.title}</h1>
        <UploadPlan
          file={file.name}
          plan={plan}
          onCancel={() => { setFile(null); requestAnimationFrame(() => input.current?.focus()) }}
          onSaved={(counts) => { setFile(null); setDone({ counts, version: version + 1 }) }}
        />
      </div>
    )
  }
  return (
    <div className="grid gap-8 *:min-w-0">
      <div className="grid gap-5 *:min-w-0">
        <div>
          <h1>{t.title}</h1>
          <p>{t.intro}</p>
        </div>
        {done && showDone && (
          <div ref={doneBox} tabIndex={-1} data-done className="rounded-card border-2 border-ink p-4">
            <p className="font-semibold">{t.done}</p>
            <p>{t.doneCounts(done.counts.added, done.counts.changed)} {done.counts.refused > 0 && t.doneRefused(done.counts.refused)}</p>
          </div>
        )}
        <ol className="grid gap-6">
          <Step n={1} help={t.sampleHelp}><Button onClick={() => download('sample.csv', sampleCsv())}>{t.sample}</Button></Step>
          <Step n={2} title={t.fill} help={t.fillHelp} />
          <Step n={3} help={t.chooseHelp}>
            <label className={cn(buttonStyle({ look: 'strong' }), 'relative cursor-pointer has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink')}>
              {reading ? t.reading : t.choose}
              <input
                ref={input}
                type="file"
                accept=".csv,text/csv"
                disabled={reading}
                className="sr-only"
                onChange={async (e) => {
                  const picked = e.target.files?.[0]
                  e.target.value = ''
                  if (!picked) return
                  setReading(true)
                  setFile(null)
                  setFileProblem(null)
                  setDone(null)
                  const result = await readFile(picked)
                  setReading(false)
                  if ('problem' in result) setFileProblem(result.problem)
                  else setFile({ name: picked.name, text: result.text })
                }}
              />
            </label>
          </Step>
        </ol>
        <Problem>{problem}</Problem>
        <Columns />
      </div>
      <UploadExport />
    </div>
  )
}
