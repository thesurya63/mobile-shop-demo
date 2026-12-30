import { useEffect, useRef, useState } from 'react'
import { cn } from '@/lib'
import type { SavedChat } from '../../lib/assistant.ts'
import { Button } from '../components/ui/button.tsx'
import { useLanguage } from '../language.tsx'
import { useStaff, useWords } from './api.tsx'
import { Badge, Panel, Problem, Segments } from './ui.tsx'
import { useWhen } from './when.ts'

const PAGE = 20
type Message = SavedChat['messages'][number]

function Answer({ message: m, onChange }: { message: Message; onChange: (message: Message) => void }) {
  const { markWrong } = useStaff()
  const t = useWords('chats')
  const when = useWhen()
  const [problem, setProblem] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const press = async () => {
    if (busy) return
    setBusy(true)
    const answer = await markWrong(m.id, !m.wrong)
    setBusy(false)
    if (typeof answer === 'string') return setProblem(answer)
    setProblem(null)
    onChange(answer)
  }
  return (
    <li data-message={m.id} className="grid gap-2 border-t border-quiet/25 pt-4 first:border-0 first:pt-0">
      <p className="whitespace-pre-line wrap-anywhere"><span className="font-semibold">{t.customer}:</span> {m.question}</p>
      <p className={cn('whitespace-pre-line wrap-anywhere rounded-card bg-pale p-3', m.wrong && 'ring-2 ring-ink')}><span className="font-semibold">{t.assistant}:</span> {m.answer ?? t.noAnswer}</p>
      {m.kind && m.kind !== 'answer' && <div><Badge>{t.kinds[m.kind]}</Badge></div>}
      {m.products.length > 0 && <p className="text-small text-quiet">{t.products(m.products.join(', '))}</p>}
      {m.answer !== null && (
        <Button aria-pressed={m.wrong !== null} look={m.wrong ? 'strong' : undefined} onClick={() => void press()} className="justify-self-start">{m.wrong ? t.marked : t.mark}</Button>
      )}
      {m.wrong && <p className="text-small text-quiet">{t.markedBy(m.wrong.by, when(m.wrong.at))}</p>}
      {problem && <Problem>{problem}</Problem>}
    </li>
  )
}

export function ChatsPage() {
  const { chats } = useStaff()
  const { text } = useLanguage()
  const t = useWords('chats')
  const c = useWords('common')
  const when = useWhen()
  const [show, setShow] = useState<'all' | 'wrong'>('all')
  const [found, setFound] = useState<SavedChat[] | null>(null)
  const [more, setMore] = useState(false)
  const [state, setState] = useState<'busy' | 'failed' | 'ready'>('busy')
  /** Goes up with each fresh start, so a late answer is dropped. */
  const round = useRef(0)

  const read = async (from: SavedChat[]) => {
    const mine = ++round.current
    setState('busy')
    const next = await chats({ onlyWrong: show === 'wrong', before: from.at(-1)?.id })
    if (mine !== round.current) return
    setState(next ? 'ready' : 'failed')
    if (!next) return
    setFound([...from, ...next])
    setMore(next.length === PAGE)
  }
  useEffect(() => {
    void read([])
    return () => { round.current++ }
  }, [show])
  const change = (now: Message) => setFound((all) => all && all.map((chat) => ({ ...chat, messages: chat.messages.map((m) => (m.id === now.id ? now : m)) })))

  return (
    <div className="grid gap-5 *:min-w-0">
      <div className="grid gap-1">
        <h1>{t.title}</h1>
        <p className="text-quiet">{t.help}</p>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segments label={t.show} value={show} onChange={setShow} options={[['all', t.all], ['wrong', t.wrong]]} />
        <Button disabled={state === 'busy'} onClick={() => void read([])}>{t.refresh}</Button>
      </div>
      <div role="status" className="-mt-5 not-empty:mt-0">
        {state === 'busy' && !found && <p className="text-quiet">{t.loading}</p>}
        {state === 'ready' && found?.length === 0 && <p className="rounded-card bg-pale p-4">{show === 'wrong' ? t.noneWrong : t.none}</p>}
      </div>
      {found && found.length > 0 && (
        <ol className="grid items-start gap-4 *:min-w-0 lg:grid-cols-2">
          {found.map((chat) => (
            <li key={chat.id} data-chat={chat.id}>
              <Panel className="grid gap-4 *:min-w-0">
                <h2 className="text-name"><time dateTime={new Date(chat.at).toISOString()}>{when(chat.at)}</time></h2>
                <ul className="grid gap-4 *:min-w-0">{chat.messages.map((m) => <Answer key={m.id} message={m} onChange={change} />)}</ul>
              </Panel>
            </li>
          ))}
        </ol>
      )}
      {state === 'failed' && <><Problem>{t.failed}</Problem><Button onClick={() => void read([])} className="justify-self-start">{text.tryAgain}</Button></>}
      {more && state !== 'failed' && <Button disabled={state === 'busy'} onClick={() => void read(found ?? [])} className="justify-self-start">{c.showMore}</Button>}
    </div>
  )
}
