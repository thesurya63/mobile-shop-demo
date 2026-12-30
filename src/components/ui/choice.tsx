import { Check } from 'lucide-react'
import { Checkbox, RadioGroup } from 'radix-ui'
import type { ReactNode } from 'react'
import { cn } from '@/lib'
import { Glass } from './glass.tsx'

// Choices sit in a pale tray. The chosen one is clear glass with a dark edge, lifted out of it.
export const tray = 'rounded-track bg-pale p-2'
const card =
  'group press relative flex min-h-15 h-full w-full items-center gap-3 rounded-card border-2 border-transparent px-4 py-3 text-left data-[state=checked]:glass-chosen'
const tick = 'grid size-6 shrink-0 place-items-center border-[1.5px] border-quiet group-data-[state=checked]:border-ink group-data-[state=checked]:bg-ink'

const glass = <Glass className="hidden group-data-[state=checked]:block" />

type GroupProps = {
  label: string
  value: string
  onChange: (value: string) => void
  children: ReactNode
  className?: string
}

export function Choices({ label, value, onChange, children, className }: GroupProps) {
  return (
    <RadioGroup.Root aria-label={label} value={value} onValueChange={onChange} className={cn(tray, 'grid gap-2', className)}>
      {children}
    </RadioGroup.Root>
  )
}

export function Choice({ value, children }: { value: string; children: ReactNode }) {
  return (
    <div className="backdrop">
      <RadioGroup.Item value={value} className={card}>
        {glass}
        <span className="min-w-0 flex-1 group-data-[state=checked]:font-semibold">{children}</span>
        <span className={cn(tick, 'rounded-full')} aria-hidden="true">
          <RadioGroup.Indicator className="pop"><Check className="size-4 text-white" strokeWidth={3} /></RadioGroup.Indicator>
        </span>
      </RadioGroup.Item>
    </div>
  )
}

export function Tick({ checked, onChange, children }: { checked: boolean; onChange: (on: boolean) => void; children: ReactNode }) {
  return (
    <div className="backdrop">
      <Checkbox.Root checked={checked} onCheckedChange={(on) => onChange(on === true)} className={card}>
        {glass}
        <span className="min-w-0 flex-1 group-data-[state=checked]:font-semibold">{children}</span>
        <span className={cn(tick, 'rounded-[7px]')} aria-hidden="true">
          <Checkbox.Indicator className="pop"><Check className="size-4 text-white" strokeWidth={3} /></Checkbox.Indicator>
        </span>
      </Checkbox.Root>
    </div>
  )
}
