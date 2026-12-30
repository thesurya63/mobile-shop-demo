import { MessageCircle } from 'lucide-react'
import { useLanguage } from '../language.tsx'
import { rupees } from '../format.ts'
import { Approx } from './Bits.tsx'
import { Glass } from './ui/glass.tsx'
import { SlidingNumber } from './ui/sliding-number.tsx'

/** The EMI, or which words to show when there is none. */
export type BarAmount = { monthly: number; months: number } | { words: 'askPrice' | 'askEmi' | 'noEmi' }

export function BottomBar({ amount, onAsk }: { amount: BarAmount | null; onAsk: () => void }) {
  const { text } = useLanguage()
  return (
    <aside aria-label={text.monthly} className="fixed inset-x-3 bottom-[max(12px,env(safe-area-inset-bottom))] z-20 mx-auto max-w-[720px]">
      {/* Soft grey shapes behind the page and the bar, so the bar's blur can be seen. */}
      <span aria-hidden="true" className="absolute -bottom-6 left-2 -z-1 h-28 w-40 rounded-full bg-ink/10 blur-lg" />
      <span aria-hidden="true" className="absolute right-0 -bottom-4 -z-1 h-28 w-48 rounded-full bg-ink/12 blur-lg" />
      <div data-bar className="glass-bar relative flex items-center justify-between gap-4 rounded-[28px] py-3 pr-3 pl-5">
        <Glass />
        <div>
          <p className="text-small">{amount && 'monthly' in amount ? text.barMonths(amount.months) : text.monthly}</p>
          {amount && 'monthly' in amount
            ? <p className="flex items-baseline gap-2"><strong className="text-emi font-bold"><SlidingNumber value={rupees(amount.monthly)} /></strong> <Approx /></p>
            : <p className="font-semibold">{amount ? text[amount.words] : text.chooseProduct}</p>}
        </div>
        <button type="button" onClick={onAsk} aria-haspopup="dialog" aria-label={text.assistant} className="press grid size-14 shrink-0 place-items-center rounded-full bg-ink text-white hover:bg-quiet">
          <MessageCircle className="size-6" aria-hidden="true" />
        </button>
      </div>
    </aside>
  )
}
