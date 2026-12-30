import type { Amounts } from '../../lib/emi.ts'
import { cn } from '@/lib'
import { rupees } from '../format.ts'
import { useLanguage } from '../language.tsx'

const looks = [
  { fill: 'bg-ink', stroke: 'stroke-ink' },
  { fill: 'bg-quiet', stroke: 'stroke-quiet' },
  { fill: 'bg-pale border border-ink', stroke: 'stroke-pale' },
]
type Part = { name: string; amount: number; words?: string }

function Legend({ parts }: { parts: Part[] }) {
  return (
    <ul className="grid gap-1.5">
      {parts.map((p, i) => (
        <li key={p.name} className="flex items-baseline gap-2.5">
          <span aria-hidden="true" className={cn('size-3 shrink-0 translate-y-px rounded-full', looks[i]!.fill)} />
          <span className="text-quiet">{p.name}</span>
          <span className="ml-auto font-semibold">{p.words ?? rupees(p.amount)}</span>
        </li>
      ))}
    </ul>
  )
}

function Donut({ parts }: { parts: Part[] }) {
  const whole = parts.reduce((sum, p) => sum + p.amount, 0)
  let from = 0
  return (
    <svg viewBox="0 0 120 120" className="size-36 shrink-0 -rotate-90" aria-hidden="true">
      {/* A dark ring behind, so the pale part has an edge. */}
      <circle cx="60" cy="60" r="46" fill="none" strokeWidth="24" className="stroke-quiet" />
      {parts.map((p, i) => {
        const size = (p.amount / whole) * 100
        const start = from
        from += size
        return size > 0 && (
          <circle key={p.name} cx="60" cy="60" r="46" fill="none" pathLength="100" strokeWidth={i === 2 ? 22 : 24} strokeDasharray={`${size} ${100 - size}`} strokeDashoffset={-start} className={looks[i]!.stroke} />
        )
      })}
    </svg>
  )
}

/** A donut when there is interest or a known fee. Otherwise a bar of today against the months. */
export function LoanChart({ amounts: a }: { amounts: Amounts }) {
  const { text } = useLanguage()
  if (a.loan === 0) return null

  if ((a.interest ?? 0) > 0 || a.fee !== null) {
    const parts: Part[] = [
      { name: text.principal, amount: a.loan },
      { name: text.interest, amount: a.interest ?? 0, words: a.interest === null ? text.askShop : undefined },
      { name: text.lenderFee, amount: a.fee ?? 0, words: a.fee === null ? text.askShop : undefined },
    ]
    return (
      <div data-chart="donut" className="flex flex-wrap items-center gap-x-7 gap-y-4">
        <Donut parts={parts} />
        <div className="min-w-48 flex-1"><Legend parts={parts} /></div>
      </div>
    )
  }

  const parts: Part[] = [
    { name: text.today, amount: a.today },
    { name: text.timesEmi(a.months, rupees(a.monthly)), amount: a.totalEmi },
    ...(a.payAtEnd > 0 ? [{ name: text.atEnd, amount: a.payAtEnd }] : []),
  ]
  return (
    <div data-chart="bar" className="grid gap-4">
      {a.interest === 0 && <p className="text-title font-bold">{text.noInterest}</p>}
      <div aria-hidden="true" className="flex h-9 gap-1 overflow-hidden rounded-xl">
        {parts.map((p, i) => p.amount > 0 && <span key={i} className={cn('min-w-1.5 rounded-sm motion-safe:transition-[flex-grow] motion-safe:duration-300', looks[i]!.fill)} style={{ flexGrow: p.amount, flexBasis: 0 }} />)}
      </div>
      <Legend parts={parts} />
    </div>
  )
}
