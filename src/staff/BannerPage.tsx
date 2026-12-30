import { useState } from 'react'
import { change } from '../../lib/records.ts'
import type { Slide } from '../../lib/schema.ts'
import { StillSlide } from '../components/Banner.tsx'
import { SampleMark } from '../components/Bits.tsx'
import { Button, buttonStyle } from '../components/ui/button.tsx'
import { date } from '../format.ts'
import { useLanguage } from '../language.tsx'
import { Link } from '../router.tsx'
import { useStaff, useWords } from './api.tsx'
import { forPreview, whyNotSeen } from './BannerFacts.ts'
import { BannerForm } from './BannerForm.tsx'
import { Badge, Panel, Problem } from './ui.tsx'

function List() {
  const { catalog, today, save } = useStaff()
  const { language, text } = useLanguage()
  const t = useWords('banner')
  const c = useWords('common')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<{ id: string; words: string } | null>(null)
  const slides = [...catalog.slides].sort((a, b) => a.order - b.order)
  const day = (value: string) => date(value, text)

  const send = async (id: string, changes: Parameters<typeof save>[0]) => {
    if (busy) return
    setBusy(true)
    setProblem(null)
    const failed = await save(changes)
    if (failed) setProblem({ id, words: failed })
    setBusy(false)
  }
  const move = (from: number, to: number) => {
    const next = [...slides]
    next.splice(to, 0, ...next.splice(from, 1))
    void send(slides[from]!.id, next.flatMap((s, i) => (s.order === i + 1 ? [] : [change('slides', { ...s, order: i + 1 })])))
  }
  const opens = ({ link }: Slide) => {
    if (link.to === 'type') return text.types[link.type]
    const product = catalog.products.find((p) => p.id === (link.to === 'offer' ? link.productId : link.id))?.name
    const offer = link.to === 'offer' && catalog.offers.find((o) => o.id === link.id)?.label
    return [product, offer].filter(Boolean).join(', ')
  }

  return (
    <div className="grid gap-5 *:min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1>{t.title}</h1>
        <Link href="/staff/banner/new" className={buttonStyle({ look: 'strong' })}>{t.add}</Link>
      </div>
      <p className="text-quiet">{slides.length ? t.help : t.none}</p>
      <ol className="grid gap-4 *:min-w-0">
        {slides.map((s, i) => {
          const why = whyNotSeen(catalog, s, today)
          const words = s.words[language]
          const check = s.toBeChecked.map((l) => (l === 'te' ? t.telugu : t.hindi)).join(', ')
          return (
            <li key={s.id} data-row={s.id}>
              <Panel className="grid gap-4 *:min-w-0 md:grid-cols-[330px_1fr] md:gap-6">
                {/* The real slide, made small: phone shaped on a phone, wide on a computer. */}
                <div aria-hidden="true" className="self-start justify-self-start overflow-hidden rounded-card">
                  <div className="w-[390px] [zoom:0.45] md:w-[1100px] md:[zoom:0.3]"><StillSlide live={forPreview(catalog, s, today)} /></div>
                </div>
                <div className="grid content-start gap-2">
                  <p className="text-small font-semibold text-quiet">{t.number(i + 1)}</p>
                  <h2 className="text-name"><Link href={`/staff/banner/${s.id}`} className="-mt-2 inline-flex min-h-12 items-center underline underline-offset-4">{words}</Link></h2>
                  <p className="flex flex-wrap items-center gap-2"><Badge strong={why === null}>{why === null ? t.seen : t.notSeen}</Badge>{(s.sample || s.testing) && <SampleMark />}{why && <span>{t.why[why]}</span>}</p>
                  <p className="text-quiet">{t.opens(opens(s))}</p>
                  <p className="text-quiet">{s.end === null ? t.runsFrom(day(s.start)) : t.runs(day(s.start), day(s.end))}</p>
                  {check && <p className="text-small">{t.toCheck(check)}</p>}
                  <div className="mt-1 flex flex-wrap gap-2">
                    <Button aria-label={`${t.up}: ${words}`} disabled={i === 0} className="disabled:text-quiet" onClick={() => move(i, i - 1)}>{t.up}</Button>
                    <Button aria-label={`${t.down}: ${words}`} disabled={i === slides.length - 1} className="disabled:text-quiet" onClick={() => move(i, i + 1)}>{t.down}</Button>
                    <Button look="outline" aria-label={`${s.active ? c.hide : c.show}: ${words}`} onClick={() => void send(s.id, [change('slides', { ...s, active: !s.active })])}>{s.active ? c.hide : c.show}</Button>
                  </div>
                  <Problem>{problem?.id === s.id && problem.words}</Problem>
                </div>
              </Panel>
            </li>
          )
        })}
      </ol>
    </div>
  )
}

function Edit({ id }: { id: string }) {
  const { catalog } = useStaff()
  const t = useWords('banner')
  const c = useWords('common')
  const [opened, setOpened] = useState(0)
  const slide = catalog.slides.find((s) => s.id === id) ?? null
  const isNew = id === 'new'
  return (
    <div className="grid gap-5 *:min-w-0">
      <Link href="/staff/banner" className={buttonStyle({ className: 'justify-self-start' })}>{c.back}</Link>
      <h1>{isNew ? t.addTitle : t.editTitle}</h1>
      {isNew || slide ? <BannerForm key={opened} saved={slide} onReload={() => setOpened(opened + 1)} /> : <p>{t.missing}</p>}
    </div>
  )
}

export function BannerPage({ rest }: { rest: string }) {
  return rest ? <Edit key={rest} id={rest} /> : <List />
}
