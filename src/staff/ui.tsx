// The form parts every staff page uses, so they all look and work the same.
import { Search } from 'lucide-react'
import { useEffect, useId, useState, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import { cn } from '@/lib'

const box = 'min-h-12 w-full rounded-card border border-quiet bg-white px-4 text-body placeholder:text-quiet placeholder:opacity-100 disabled:bg-pale disabled:text-quiet'

function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: (ids: { id: string; 'aria-describedby'?: string }) => ReactNode }) {
  const id = useId()
  return (
    <div className="grid content-start gap-1.5">
      <label htmlFor={id} className="font-medium">{label}</label>
      {children({ id, ...(hint ? { 'aria-describedby': `${id}-hint` } : {}) })}
      {hint && <p id={`${id}-hint`} className="text-small text-quiet">{hint}</p>}
    </div>
  )
}

type Common = { label: string; hint?: ReactNode }

export function TextField({ label, hint, value, onChange, className, ...rest }: Common & { value: string; onChange: (value: string) => void } & Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>) {
  return <Field label={label} hint={hint}>{(ids) => <input type="text" autoComplete="off" {...rest} {...ids} value={value} onChange={(e) => onChange(e.target.value)} className={cn(box, className)} />}</Field>
}

export function LongField({ label, hint, value, onChange, ...rest }: Common & { value: string; onChange: (value: string) => void } & Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'value' | 'onChange'>) {
  return <Field label={label} hint={hint}>{(ids) => <textarea rows={2} {...rest} {...ids} value={value} onChange={(e) => onChange(e.target.value)} className={cn(box, 'py-3')} />}</Field>
}

/** A whole number, or a decimal one with decimals. Empty is null, which always means "not known", never 0. */
export function NumberField({ label, hint, value, onChange, decimals = false, ...rest }: Common & { value: number | null; onChange: (value: number | null) => void; decimals?: boolean } & Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>) {
  const [typed, setTyped] = useState(value === null ? '' : String(value))
  useEffect(() => setTyped((now) => ((now === '' ? null : Number(now)) === value ? now : value === null ? '' : String(value))), [value])
  return (
    <Field label={label} hint={hint}>
      {(ids) => (
        <input
          type="text"
          inputMode={decimals ? 'decimal' : 'numeric'}
          autoComplete="off"
          {...rest}
          {...ids}
          value={typed}
          onChange={(e) => {
            const next = e.target.value.replace(decimals ? /[^\d.]/g : /\.\d*$|\D/g, '')
            if (next !== '' && !Number.isFinite(Number(next))) return
            setTyped(next)
            onChange(next === '' ? null : Number(next))
          }}
          className={box}
        />
      )}
    </Field>
  )
}

export function DayField({ label, hint, value, onChange, ...rest }: Common & { value: string | null; onChange: (value: string | null) => void } & Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>) {
  return <Field label={label} hint={hint}>{(ids) => <input type="date" {...rest} {...ids} value={value ?? ''} onChange={(e) => onChange(e.target.value || null)} className={box} />}</Field>
}

export function SelectField({ label, hint, value, onChange, options, ...rest }: Common & { value: string; onChange: (value: string) => void; options: readonly (readonly [value: string, name: string])[] } & Omit<SelectHTMLAttributes<HTMLSelectElement>, 'value' | 'onChange'>) {
  return (
    <Field label={label} hint={hint}>
      {(ids) => <select {...rest} {...ids} value={value} onChange={(e) => onChange(e.target.value)} className={box}>{options.map(([v, name]) => <option key={v} value={v}>{name}</option>)}</select>}
    </Field>
  )
}

/** On or off, said in words as well as by its look. */
export function Switch({ label, hint, on, onChange, words, disabled }: Common & { on: boolean; onChange: (on: boolean) => void; words: { on: string; off: string }; disabled?: boolean }) {
  const id = useId()
  return (
    <div className="grid gap-1.5">
      <button type="button" role="switch" aria-checked={on} aria-labelledby={id} aria-describedby={hint ? `${id}-hint` : undefined} disabled={disabled} onClick={() => onChange(!on)} className={cn('press flex min-h-15 items-center justify-between gap-4 rounded-card border-2 px-4 text-left', on ? 'border-ink bg-white' : 'border-transparent bg-pale')}>
        <span id={id} className="font-semibold">{label}</span>
        <span className="flex shrink-0 items-center gap-3">
          <span aria-hidden="true" className="font-medium">{on ? words.on : words.off}</span>
          <span aria-hidden="true" className={cn('flex h-8 w-14 items-center rounded-full border-2 px-1', on ? 'justify-end border-ink bg-ink' : 'border-quiet bg-white')}>
            <span className={cn('size-5 rounded-full', on ? 'bg-white' : 'bg-quiet')} />
          </span>
        </span>
      </button>
      {hint && <p id={`${id}-hint`} className="text-small text-quiet">{hint}</p>}
    </div>
  )
}

/** A few choices side by side. One tap chooses. */
export function Segments<V extends string>({ label, value, options, onChange, disabled }: { label: string; value: V; options: readonly (readonly [value: V, name: string])[]; onChange: (value: V) => void; disabled?: boolean }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1 rounded-card bg-pale p-1">
      {options.map(([v, name]) => (
        <button key={v} type="button" aria-pressed={v === value} disabled={disabled} onClick={() => v !== value && onChange(v)} className={cn('press min-h-12 min-w-fit flex-1 rounded-[15px] px-3 whitespace-nowrap', v === value ? 'bg-ink font-semibold text-white' : 'text-ink')}><span className="inline-block min-w-6">{name}</span></button>
      ))}
    </div>
  )
}

export function SearchField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <div className="relative">
      <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2" aria-hidden="true" />
      <input type="search" aria-label={label} placeholder={label} autoComplete="off" autoCapitalize="none" spellCheck={false} value={value} onChange={(e) => onChange(e.target.value)} className={cn(box, 'min-h-14 pl-12')} />
    </div>
  )
}

/** Says what went wrong. Read out at once by screen readers. */
export const Problem = ({ children }: { children: ReactNode }) => <div role="alert">{children && <p className="rounded-card border-2 border-ink p-4 font-medium">{children}</p>}</div>
export const Warning = ({ children }: { children: ReactNode }) => <p data-warning className="rounded-card bg-pale px-4 py-3"><span aria-hidden="true" className="mr-2 inline-grid size-6 place-items-center rounded-full bg-ink text-small font-bold text-white">!</span>{children}</p>
export const Badge = ({ strong, children }: { strong?: boolean; children: ReactNode }) => <span className={cn('inline-block rounded-md border px-1.5 text-small font-semibold', strong ? 'border-ink bg-ink text-white' : 'border-quiet text-quiet')}>{children}</span>
/** A raised white card, as on the customer pages, without the hover edge. */
export const Panel = ({ className, children }: { className?: string; children: ReactNode }) => <div className={cn('rounded-track border border-quiet/30 bg-white p-4 md:p-5', className)}>{children}</div>
