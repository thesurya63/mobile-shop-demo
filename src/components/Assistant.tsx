import { ArrowUp, X } from 'lucide-react'
import { Dialog } from 'radix-ui'
import { useEffect, useRef, useState } from 'react'
import { cn } from '@/lib'
import { MOST_LETTERS, type ChatAnswer } from '../../lib/assistant.ts'
import { hideNumbers } from '../../lib/hide.ts'
import { workOutQuote } from '../../lib/quote.ts'
import type { Card } from '../../lib/tools.ts'
import { catalog, statementLink } from '../catalog.ts'
import { rupees } from '../format.ts'
import { useLanguage } from '../language.tsx'
import { Approx, Price, SampleMark } from './Bits.tsx'
import { ProductPicture } from './ProductPicture.tsx'
import { ShopCall } from './ShopCall.tsx'
import { Button } from './ui/button.tsx'
import { Glass } from './ui/glass.tsx'

type Turn = { key: number; question: string; answer: ChatAnswer | null; problem: 'failed' | 'slow' | null }

const inTelugu = (words: string) => (/[\u0c00-\u0c7f]/.test(words) ? 'te' : 'en')

/** The amounts here come from the same file as the product page, never from the assistant's words. */
function AnswerCard({ card, onOpen }: { card: Card; onOpen: (link: string) => void }) {
  const { text } = useLanguage()
  const variant = catalog.variants.find((v) => v.id === card.variant)
  const product = catalog.products.find((p) => p.id === variant?.productId)
  if (!variant || !product) return null
  const amounts = card.choice && workOutQuote(catalog, card.choice)?.amounts
  const link = statementLink(product, variant, card.choice)
  return (
    <div data-answer-card className="grid gap-3 rounded-track bg-white p-3 shadow-[0_0_0_1px_rgb(17_17_17/0.1),0_8px_22px_rgb(17_17_17/0.1)]">
      <div className="flex items-center gap-3">
        <div className="grid size-20 shrink-0 place-items-center rounded-card bg-pale"><ProductPicture product={product} className="size-18" /></div>
        <div className="grid gap-1">
          {product.sample && <div><SampleMark /></div>}
          <h3 className="text-name font-bold">{[product.name, ...variant.options.map((o) => o.value)].join(', ')}</h3>
          <Price variant={variant} />
        </div>
      </div>
      {amounts && amounts.loan > 0 && (
        <div>
          <p className="text-small">{card.choice!.estimateMonths ? text.estimateTitle : card.choice!.custom ? text.customEstimate : text.monthlyEmi}, {text.months(amounts.months)}</p>
          <p><strong className="text-emi font-bold">{rupees(amounts.monthly)}</strong> <Approx /></p>
          <p className="text-small text-quiet">{text.downPayment}: {rupees(amounts.downPayment)}</p>
          <p className="text-small text-quiet">{text.estimate}</p>
        </div>
      )}
      <Button look="strong" onClick={() => onOpen(link)} aria-label={`${text.chat.openStatement}: ${product.name}`}>{text.chat.openStatement}</Button>
    </div>
  )
}

function Bubble({ from, children, words }: { from: 'customer' | 'assistant'; children: string; words: string }) {
  return (
    <div className={cn('max-w-[86%] rounded-[22px] px-4 py-2.5 wrap-anywhere', from === 'customer' ? 'justify-self-end rounded-br-md bg-ink text-white' : 'justify-self-start rounded-bl-md bg-pale')}>
      <span className="sr-only">{words}: </span>
      <span lang={inTelugu(children)} className="whitespace-pre-line">{children}</span>
    </div>
  )
}

type Props = { open: boolean; onClose: () => void; onOpenLink: (link: string) => void }

/** It stays in place while the customer moves between pages, so the chat is not lost. Nothing is kept in the browser. */
export function Assistant({ open, onClose, onOpenLink }: Props) {
  const { text, language } = useLanguage()
  const t = text.chat
  const [turns, setTurns] = useState<Turn[]>([])
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const chat = useRef<string | null>(null)
  const count = useRef(0)
  /** Goes up with each new chat, so a late answer is dropped. */
  const round = useRef(0)
  const field = useRef<HTMLTextAreaElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const leaving = useRef(false)
  const full = turns.at(-1)?.answer?.kind === 'full'

  useEffect(() => {
    if (open) list.current?.querySelector('[data-turn]:last-of-type')?.scrollIntoView({ block: 'start' })
  }, [turns, open])

  async function send(words: string) {
    const question = hideNumbers(words.trim())
    if (!question.text || busy || full) return
    const mine = round.current
    const key = ++count.current
    const change = (part: Partial<Turn>) => mine === round.current && setTurns((all) => all.map((turn) => (turn.key === key ? { ...turn, ...part } : turn)))
    setTyped('')
    setBusy(true)
    setTurns((all) => [...all.filter((turn) => !turn.problem), { key, question: question.text, answer: null, problem: null }])
    try {
      const answer = await fetch('/api/chat', { method: 'POST', body: JSON.stringify({ chat: chat.current, text: question.text, language }) })
      if (answer.ok) {
        const got = (await answer.json()) as ChatAnswer
        if (mine === round.current) chat.current = got.chat
        change({ question: got.question, answer: { ...got, hidden: got.hidden || question.hidden } })
      } else {
        change({ problem: answer.status === 429 ? 'slow' : 'failed' })
        if (mine === round.current) setTyped((now) => now || question.text)
      }
    } catch {
      change({ problem: 'failed' })
      if (mine === round.current) setTyped((now) => now || question.text)
    }
    if (mine === round.current) setBusy(false)
  }
  function startAgain() {
    round.current++
    chat.current = null
    setTurns([])
    setTyped('')
    setBusy(false)
    field.current?.focus()
  }
  const openLink = (link: string) => {
    leaving.current = true
    onOpenLink(link)
  }

  return (
    <Dialog.Root open={open} onOpenChange={(on) => !on && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-30 bg-ink/15" />
        <Dialog.Content
          data-assistant
          aria-describedby={undefined}
          onOpenAutoFocus={(e) => { e.preventDefault(); leaving.current = false; field.current?.focus() }}
          // After opening a statement, the page decides where the keyboard goes.
          onCloseAutoFocus={(e) => {
            e.preventDefault()
            if (!leaving.current) document.querySelector<HTMLElement>('[data-bar] [aria-haspopup=dialog]')?.focus()
          }}
          className="glass-bar fixed inset-x-3 bottom-[max(12px,env(safe-area-inset-bottom))] z-30 flex h-[min(720px,calc(100dvh-40px))] flex-col overflow-hidden rounded-[28px] outline-none [--tint:0.88] md:right-6 md:left-auto md:w-[440px]"
        >
          <Glass />
          <div className="flex items-center justify-between gap-2 py-2 pr-2 pl-5">
            <Dialog.Title>{t.title}</Dialog.Title>
            <div className="flex min-w-0 items-center gap-1">
              {turns.length > 0 && <Button onClick={startAgain} className="min-w-0 px-4">{t.fresh}</Button>}
              <Dialog.Close aria-label={t.close} className="press grid size-12 shrink-0 place-items-center rounded-full bg-white"><X className="size-6" aria-hidden="true" /></Dialog.Close>
            </div>
          </div>

          <div ref={list} tabIndex={0} role="log" aria-label={t.title} className="relative grid min-h-0 flex-1 content-start gap-5 overflow-y-auto overscroll-contain px-4 py-3 -outline-offset-2">
            <div className="grid gap-2">
              <Bubble from="assistant" words={t.title}>{t.hello}</Bubble>
              <p className="px-1 text-small text-quiet">{t.help}</p>
            </div>
            {turns.length === 0 && (
              <div role="group" aria-label={t.tryThese} className="grid justify-items-start gap-2">
                <p className="px-1 font-medium">{t.tryThese}</p>
                {t.examples.map((e) => <button key={e} type="button" onClick={() => { void send(e); field.current?.focus() }} className="press min-h-12 rounded-card border border-quiet bg-white px-4 py-2 text-left font-medium">{e}</button>)}
              </div>
            )}
            {turns.map((turn) => (
              <div key={turn.key} data-turn className="grid scroll-mt-3 gap-3">
                <Bubble from="customer" words={t.you}>{turn.question}</Bubble>
                {turn.answer ? (
                  <>
                    {turn.answer.hidden && <p className="px-1 text-small font-medium">{t.hidden}</p>}
                    <Bubble from="assistant" words={t.title}>{turn.answer.answer}</Bubble>
                    {turn.answer.cards.map((card) => <AnswerCard key={JSON.stringify(card)} card={card} onOpen={openLink} />)}
                    {turn.answer.call && <ShopCall />}
                  </>
                ) : turn.problem ? (
                  <><p className="rounded-card border border-ink bg-white p-4 font-medium">{t[turn.problem]}</p><ShopCall /></>
                ) : (
                  <p className="flex items-center gap-2 px-1 text-quiet">
                    {t.waiting}
                    <span aria-hidden="true" className="flex gap-1">{[0, 160, 320].map((delay) => <span key={delay} style={{ animationDelay: `${delay}ms` }} className="size-1.5 animate-pulse rounded-full bg-ink" />)}</span>
                  </p>
                )}
              </div>
            ))}
          </div>

          <form
            className="m-3 mt-1 flex items-end gap-2 rounded-[26px] border border-quiet bg-white p-1 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ink"
            onSubmit={(e) => { e.preventDefault(); void send(typed); field.current?.focus() }}
          >
            <textarea
              ref={field}
              rows={1}
              aria-label={t.label}
              placeholder={t.label}
              value={typed}
              maxLength={MOST_LETTERS}
              disabled={full}
              enterKeyHint="send"
              onChange={(e) => setTyped(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return
                e.preventDefault()
                void send(typed)
              }}
              className="field-sizing-content max-h-32 min-h-12 min-w-0 flex-1 resize-none bg-transparent px-4 py-2.75 outline-none placeholder:text-quiet"
            />
            <button type="submit" aria-label={t.send} disabled={busy || full || !typed.trim()} className="press grid size-12 shrink-0 place-items-center rounded-full bg-ink text-white disabled:bg-pale disabled:text-quiet">
              <ArrowUp className="size-6" aria-hidden="true" />
            </button>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
