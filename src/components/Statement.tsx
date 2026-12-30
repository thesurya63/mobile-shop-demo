import type { ReactNode } from 'react'
import type { Amounts } from '../../lib/emi.ts'
import type { Item } from '../../lib/quote.ts'
import { cn } from '@/lib'
import { rupees } from '../format.ts'
import { useLanguage } from '../language.tsx'
import { Approx } from './Bits.tsx'
import { LoanChart } from './LoanChart.tsx'

export type Cashback = { amount: number; paidWhen: string | null }

function Line({ name, children, strong }: { name: string; children: ReactNode; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-5 py-2.5">
      <dt className={strong ? 'font-semibold' : 'text-quiet'}>{name}</dt>
      <dd className={cn('text-right', strong ? 'text-name font-bold' : 'font-medium')}>{children}</dd>
    </div>
  )
}

type Props = {
  price: number
  /** Null when the whole price is paid today. */
  amounts: Amounts | null
  discount: number
  total: number
  items: Item[]
  cashback: Cashback | null
  heading: ReactNode
}

export function Statement({ price, amounts: a, discount, total, items, cashback, heading }: Props) {
  const { text } = useLanguage()
  const amount = (value: number | null) => (value === null ? text.askShop : rupees(value))
  const monthly = items.filter((i) => i.pay === 'monthly')
  const missing = [
    items.some((i) => i.pay !== 'monthly' && i.price === null) && text.otherItems,
    a?.interest === null && text.anyInterest,
    a?.fee === null && text.aFee,
  ].filter((m) => typeof m === 'string')

  return (
    <div data-statement className="grid gap-6 rounded-[30px] border border-quiet/40 p-5 *:min-w-0 sm:p-7">
      {heading}
      {a && <LoanChart amounts={a} />}
      <dl className="divide-y divide-quiet/25">
        <Line name={text.productPrice}>{rupees(price)}</Line>
        {discount > 0 && <Line name={text.discount}>−{rupees(discount)}</Line>}
        {items.filter((i) => i.pay !== 'monthly').map((i) => (
          <Line key={i.id} name={`${i.name}, ${i.pay === 'loan' ? text.onLoan : i.firstYear ? text.firstYearToday : text.paidToday}`}>{amount(i.price)}</Line>
        ))}
        {a && <Line name={text.downPayment}>{rupees(a.downPayment)}</Line>}
        {a && a.loan > 0 && (
          <>
            <Line name={text.loanAmount}>{rupees(a.loan)}</Line>
            <Line name={text.monthlyEmi} strong>{rupees(a.monthly)} <Approx /></Line>
            <Line name={text.monthsLine}>{a.months}</Line>
            {a.payAtEnd > 0 && <Line name={text.payLast}>{rupees(a.payAtEnd)}</Line>}
            <Line name={text.interest}>{amount(a.interest)}</Line>
            <Line name={text.lenderFee}>{amount(a.fee)}</Line>
            <Line name={text.totalEmi}>{rupees(a.totalEmi)}</Line>
          </>
        )}
        <Line name={text.totalAmount} strong>{rupees(total)}{missing.length > 0 && <span className="block text-body font-medium">{text.plus(missing)}</span>}</Line>
      </dl>
      {a?.loan === 0 && <p className="font-semibold">{text.noEmi}</p>}
      {a?.lastMonthMayDiffer && <p className="text-small text-quiet">{text.lastMonth}</p>}
      {cashback && (
        <p data-cashback className="rounded-card bg-pale p-4">
          <span className="block font-semibold">{text.cardCashback(rupees(cashback.amount))}</span>
          <span className="block">{cashback.paidWhen ? <span lang="en">{cashback.paidWhen}</span> : text.askCashbackWhen}</span>
          <span className="block text-small text-quiet">{text.cashbackSeparate}</span>
        </p>
      )}
      {monthly.length > 0 && (
        <div data-each-month>
          <h3 className="font-semibold">{text.eachMonth}</h3>
          <dl>{monthly.map((i) => <Line key={i.id} name={i.name}>{amount(i.price)}</Line>)}</dl>
        </div>
      )}
      <p className="text-small text-quiet">{text.estimate}</p>
    </div>
  )
}
