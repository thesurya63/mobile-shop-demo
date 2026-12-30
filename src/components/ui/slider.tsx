import { Slider as Radix } from 'radix-ui'

type Props = { label: string; value: number; min?: number; max: number; step?: number; spoken: string; onChange: (value: number) => void; ticks?: number[]; unit?: string }

/** A slider with a 48px handle. Ticks, when given, sit under their own place. */
export function Slider({ label, value, min = 0, max, step = 1, spoken, onChange, ticks, unit = '' }: Props) {
  return (
    <div>
      <Radix.Root value={[value]} min={min} max={max} step={step} onValueChange={([v]) => onChange(v!)} className="relative flex h-12 touch-pan-y items-center select-none">
        <Radix.Track className="relative h-1.5 grow rounded-full bg-quiet/35">
          <Radix.Range className="absolute h-full rounded-full bg-ink" />
        </Radix.Track>
        <Radix.Thumb aria-label={label} aria-valuetext={spoken} className="group grid size-12 cursor-grab place-items-center rounded-full active:cursor-grabbing">
          <span className="size-7 rounded-full border-2 border-white bg-ink shadow-[0_2px_8px_rgb(17_17_17/0.35)] motion-safe:transition-transform motion-safe:group-active:scale-115" />
        </Radix.Thumb>
      </Radix.Root>
      {ticks && (
        <div aria-hidden="true" className="relative mx-6 h-8 text-small text-quiet">
          {ticks.map((t) => (
            <span key={t} style={{ left: `${((t - min) / (max - min)) * 100}%` }} className="absolute flex w-0 flex-col items-center gap-1">
              <span className="h-1.5 w-px bg-quiet" />
              <span className={t === value ? 'font-bold text-ink' : undefined}>{t}{unit}</span>
            </span>
          ))}
        </div>
      )}
    </div>
  )
}
