import { useEffect, useId, useState } from 'react'
import { DOWN_STEP, MONTHS, mostDown, MOST_RATE, RATE_STEP, type Own } from '../../lib/emi.ts'
import { rupees } from '../format.ts'
import { useLanguage } from '../language.tsx'
import { Slider } from './ui/slider.tsx'

type Numbers = Required<Own>
type Props = { price: number; value: Numbers; onChange: (value: Numbers) => void }

/** The down payment, the months and the interest. Whether they match a real offer is said beside the result. */
export function Calculator({ price, value, onChange }: Props) {
  const { text } = useLanguage()
  const id = useId()
  const { down, months, rate } = value
  const [typed, setTyped] = useState(String(down))
  useEffect(() => setTyped(String(down)), [down])
  const tooMuch = Number(typed) > price
  const [least, most] = [Math.min(MONTHS.least, months), Math.max(MONTHS.most, months)]

  const type = (entered: string) => {
    const digits = entered.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, 9)
    setTyped(digits)
    if (digits !== '' && Number(digits) <= price) onChange({ ...value, down: Number(digits) })
  }
  const name = 'flex items-baseline justify-between gap-4 font-semibold'

  return (
    <div data-calculator className="grid gap-6 rounded-track bg-pale p-5">
      <div>
        <div className="flex items-center justify-between gap-4">
          <label htmlFor={id} className="font-semibold">{text.downPayment}</label>
          <span className="relative w-36">
            <span aria-hidden="true" className="absolute inset-y-0 left-4 grid place-items-center">₹</span>
            <input
              id={id}
              inputMode="numeric"
              autoComplete="off"
              value={typed}
              onChange={(e) => type(e.target.value)}
              onBlur={() => setTyped(String(down))}
              aria-invalid={tooMuch}
              aria-describedby={`${id}-help`}
              className="min-h-12 w-full rounded-card border border-quiet bg-white pr-3 pl-8 font-semibold"
            />
          </span>
        </div>
        <Slider label={text.downPayment} value={Math.min(down, mostDown(price))} max={mostDown(price)} step={DOWN_STEP} spoken={rupees(down)} onChange={(to) => onChange({ ...value, down: to })} />
        <p id={`${id}-help`} role="status" className="text-small font-semibold empty:hidden">{tooMuch && text.atMost(rupees(price))}</p>
      </div>
      <div>
        <p className={name}>{text.monthsLine} <span>{text.months(months)}</span></p>
        <Slider label={text.monthsLine} value={months} min={least} max={most} spoken={text.months(months)} ticks={[6, 9, 12, 15, 18, 21, 24]} onChange={(to) => onChange({ ...value, months: to })} />
      </div>
      <div>
        <p className={name}>{text.interestYear} <span>{rate}%</span></p>
        <Slider label={text.interestYear} value={rate} max={Math.max(MOST_RATE, rate)} step={RATE_STEP} spoken={`${rate}%`} ticks={[0, 5, 10, 15, 20, 25, 30]} unit="%" onChange={(to) => onChange({ ...value, rate: to })} />
      </div>
    </div>
  )
}
