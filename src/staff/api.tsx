import { createContext, use, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { todayInIndia } from '../../lib/offers.ts'
import type { SavedChat } from '../../lib/assistant.ts'
import type { MonthCount, SavedQuote, Step } from '../../lib/quote.ts'
import { applyChanges, type Change, type Changed } from '../../lib/records.ts'
import type { Catalog } from '../../lib/schema.ts'
import type { Problem } from '../../lib/staff-rules.ts'
import { staffTexts, type StaffText } from '../../text/index.ts'
import { useLanguage } from '../language.tsx'

/** The words of one staff page in the chosen language: const t = useWords('products') */
export const useWords = <A extends keyof StaffText>(page: A): StaffText[A] => staffTexts[useLanguage().language][page]

export type HistoryEntry = { id: number; at: number; who: string; what: 'start' | 'save' | 'upload' | 'undo'; undoes: number | null; changes: Changed[]; count: number }

type Answer = { status: number; body: { error?: string; minutes?: number; problems?: Problem[]; details?: string[]; name?: string; version?: number; catalog?: Catalog; changed?: Changed[]; picture?: string } }
async function ask(path: string, body?: unknown): Promise<Answer> {
  try {
    const answer = await fetch(`/api/staff/${path}`, body === undefined ? {} : { method: 'POST', body: body instanceof Blob ? body : JSON.stringify(body) })
    return { status: answer.status, body: await answer.json() }
  } catch {
    return { status: 0, body: {} }
  }
}

type Data = { name: string; version: number; catalog: Catalog }
type Note = { text: string; canUndo: boolean } | null
type Staff = Data & {
  today: string
  /** Saves all of it or nothing. Gives null when saved, or a message to show next to the Save button. */
  save: (changes: Change[], options?: { upload?: boolean }) => Promise<string | null>
  undo: () => Promise<string | null>
  /** Sends a picture already under 120 KB. Gives its address, or null when refused. */
  sendPicture: (picture: Blob) => Promise<string | null>
  /** 30 at a time, newest first. */
  history: (before?: number) => Promise<HistoryEntry[] | null>
  /** 30 at a time, newest first. Null when it could not be read. */
  quotes: (find: { code: string; onlyOpen: boolean; before?: number | undefined }) => Promise<SavedQuote[] | null>
  quoteCount: () => Promise<MonthCount[] | null>
  /** These two give the changed quote, or a message to show. */
  setQuoteStep: (code: string, step: Step, on: boolean) => Promise<SavedQuote | string>
  setQuoteNote: (code: string, note: string) => Promise<SavedQuote | string>
  /** 20 at a time, newest first. Null when it could not be read. */
  chats: (find: { onlyWrong: boolean; before?: string | undefined }) => Promise<SavedChat[] | null>
  /** Gives the changed answer, or a message to show. */
  markWrong: (id: number, on: boolean) => Promise<SavedChat['messages'][number] | string>
  note: Note
  clearNote: () => void
  logOut: () => void
}
const StaffContext = createContext<Staff | null>(null)
export function useStaff() {
  const staff = use(StaffContext)
  if (!staff) throw new Error('useStaff needs StaffProvider')
  return staff
}

export type LogIn = (name: string, pin: string) => Promise<string | null>

export function StaffProvider({ login, children }: { login: (logIn: LogIn, message: string | null) => ReactNode; children: ReactNode }) {
  const t = useWords('common')
  const q = useWords('quotes')
  const gone = useWords('chats').gone
  const [data, setData] = useState<Data | null | undefined>(undefined)
  const [message, setMessage] = useState<string | null>(null)
  const [note, setNote] = useState<Note>(null)
  const latest = useRef(data)
  latest.current = data

  const refresh = useCallback(async () => {
    const { status, body } = await ask('data')
    if (status === 200) setData(body as Data)
    else setData((old) => (status === 401 ? null : (old ?? null)))
    return status
  }, [])
  useEffect(() => { void refresh() }, [refresh])

  const value = useMemo((): Staff | null => {
    if (!data) return null
    const failed = async ({ status, body }: Answer): Promise<string> => {
      if (status === 401) {
        setMessage(t.loginEnded)
        setData(null)
        return t.loginEnded
      }
      if (status === 409) {
        await refresh()
        return t.changed
      }
      if (status === 422) return [t.refused, ...(body.problems ?? []).map((p) => t.problems[p]), ...(body.details ?? [])].join(' ')
      return status === 413 ? t.tooBig : t.offline
    }
    const saved = (body: Answer['body'], next: Note) => {
      setData((old) => old && { ...old, version: body.version!, catalog: applyChanges(old.catalog, body.changed as Change[]) })
      setNote(next)
      return null
    }
    const read = async <T,>(path: string): Promise<T | null> => {
      const answer = await ask(path)
      if (answer.status === 401) await failed(answer)
      return answer.status === 200 ? (answer.body as unknown as T) : null
    }
    const change = async (path: string, body: unknown): Promise<SavedQuote | string> => {
      const answer = await ask(path, body)
      if (answer.status === 200) return answer.body as unknown as SavedQuote
      if (answer.status === 409) return q.changed
      return answer.status === 422 ? q.noteProblems.number : failed(answer)
    }
    return {
      ...data,
      today: todayInIndia(),
      async save(changes, { upload = false } = {}) {
        if (changes.length === 0) return null
        const answer = await ask('save', { version: latest.current!.version, changes, upload })
        return answer.status === 200 ? saved(answer.body, { text: t.saved, canUndo: answer.body.changed!.length > 0 }) : failed(answer)
      },
      async undo() {
        const answer = await ask('undo', { id: latest.current!.version })
        return answer.status === 200 ? saved(answer.body, { text: t.undone, canUndo: false }) : failed(answer)
      },
      async sendPicture(picture) {
        const answer = await ask('picture', picture)
        if (answer.status === 401) await failed(answer)
        return answer.body.picture ?? null
      },
      history: (before) => read<HistoryEntry[]>(`history${before ? `?before=${before}` : ''}`),
      quotes: ({ code, onlyOpen, before }) => read<SavedQuote[]>(`quotes?${new URLSearchParams({ code, ...(onlyOpen ? { open: '1' } : {}), ...(before ? { before: String(before) } : {}) })}`),
      quoteCount: () => read<MonthCount[]>('quotes/count'),
      setQuoteStep: (code, step, on) => change('quotes/step', { code, step, on }),
      setQuoteNote: (code, note) => change('quotes/note', { code, note }),
      chats: ({ onlyWrong, before }) => read<SavedChat[]>(`chats?${new URLSearchParams({ ...(onlyWrong ? { wrong: '1' } : {}), ...(before ? { before } : {}) })}`),
      async markWrong(id, on) {
        const answer = await ask('chats/wrong', { id, on })
        if (answer.status === 200) return answer.body as unknown as SavedChat['messages'][number]
        return answer.status === 409 ? gone : failed(answer)
      },
      note,
      clearNote: () => setNote(null),
      logOut: () => void ask('logout', {}).then(() => { setMessage(null); setNote(null); setData(null) }),
    }
  }, [data, note, t, q, gone, refresh])

  if (data === undefined) return null
  if (!value) {
    return login(async (name, pin) => {
      const { status, body } = await ask('login', { name, pin })
      if (status === 429) return t.locked(body.minutes ?? 15)
      if (status === 401) return t.wrong
      if (status !== 200 || (await refresh()) !== 200) return t.offline
      setMessage(null)
      return null
    }, message)
  }
  return <StaffContext value={value}>{children}</StaffContext>
}
