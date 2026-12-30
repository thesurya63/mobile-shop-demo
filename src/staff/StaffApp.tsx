import { useEffect, useState, type ComponentType } from 'react'
import { cn } from '@/lib'
import { Shades } from '../components/Drawing.tsx'
import { Button } from '../components/ui/button.tsx'
import { LanguagePicker } from '../components/Header.tsx'
import { Link, useAddress } from '../router.tsx'
import { StaffProvider, useStaff, useWords, type LogIn } from './api.tsx'
import { BannerPage } from './BannerPage.tsx'
import { ChatsPage } from './ChatsPage.tsx'
import { HistoryPage } from './HistoryPage.tsx'
import { ListsPage } from './ListsPage.tsx'
import { OffersPage } from './OffersPage.tsx'
import { ProductsPage } from './ProductsPage.tsx'
import { QuotesPage } from './QuotesPage.tsx'
import { ShopPage } from './ShopPage.tsx'
import { Problem, TextField } from './ui.tsx'
import { UploadPage } from './UploadPage.tsx'

/** Each page gets the rest of the address: /staff/offers/bajaj-0-0-24 gives "bajaj-0-0-24". */
const pages = { products: ProductsPage, quotes: QuotesPage, chats: ChatsPage, offers: OffersPage, banner: BannerPage, upload: UploadPage, lists: ListsPage, history: HistoryPage, shop: ShopPage } satisfies Record<string, ComponentType<{ rest: string }>>
type PageName = keyof typeof pages

function LoginPage({ logIn, message }: { logIn: LogIn; message: string | null }) {
  const t = useWords('common')
  const [name, setName] = useState('')
  const [pin, setPin] = useState('')
  const [problem, setProblem] = useState(message)
  const [busy, setBusy] = useState(false)
  return (
    <main className="mx-auto grid max-w-[440px] gap-6 px-5 py-8">
      <h1>{t.staff}</h1>
      <form
        className="grid gap-5"
        onSubmit={async (e) => {
          e.preventDefault()
          setBusy(true)
          setProblem(null)
          const failed = await logIn(name, pin)
          if (failed === null) return
          setPin('')
          setProblem(failed)
          setBusy(false)
        }}
      >
        <TextField label={t.name} value={name} onChange={setName} autoComplete="username" autoCapitalize="words" maxLength={80} required />
        <TextField label={t.pin} type="password" inputMode="numeric" autoComplete="current-password" value={pin} onChange={(v) => setPin(v.replace(/\D/g, ''))} minLength={6} maxLength={12} required />
        <Problem>{problem}</Problem>
        <Button type="submit" look="strong" disabled={busy} className="min-h-14">{t.logIn}</Button>
      </form>
      <div className="justify-self-start"><LanguagePicker /></div>
    </main>
  )
}

/** After each save, with a way back. */
function SavedNote() {
  const { note, clearNote, undo } = useStaff()
  const t = useWords('common')
  const [problem, setProblem] = useState<string | null>(null)
  useEffect(() => {
    setProblem(null)
    if (!note) return
    const timer = setTimeout(clearNote, 10_000)
    return () => clearTimeout(timer)
  }, [note, clearNote])
  return (
    <div role="status" className="pointer-events-none fixed inset-x-0 bottom-4 z-20 px-3">
      {(note || problem) && (
        <div data-note className="pointer-events-auto mx-auto flex min-h-16 max-w-[560px] items-center justify-between gap-4 rounded-track bg-ink py-2 pr-2 pl-5 text-white shadow-[0_10px_28px_rgb(17_17_17/0.25)]">
          <span className="font-medium">{problem ?? note!.text}</span>
          {note?.canUndo && !problem && <Button onClick={async () => setProblem(await undo())} className="shrink-0 bg-white">{t.undo}</Button>}
        </div>
      )}
    </div>
  )
}

function Pages() {
  const { name, logOut } = useStaff()
  const t = useWords('common')
  const { path } = useAddress()
  const [, , first = '', ...rest] = path.split('/')
  const now: PageName = Object.hasOwn(pages, first) ? (first as PageName) : 'products'
  const Page = pages[now]
  useEffect(() => { document.title = `${t.tabs[now]} | ${t.staff}` }, [now, t])
  return (
    <>
      <Shades />
      <header className="mx-auto flex max-w-[1160px] flex-wrap items-center justify-between gap-x-3 gap-y-1 px-5 py-2">
        <p className="font-semibold">{t.staff}: {name}</p>
        <div className="flex items-center gap-2">
          <LanguagePicker />
          <Button onClick={logOut}>{t.logOut}</Button>
        </div>
      </header>
      <nav aria-label={t.pages} className="mx-auto flex max-w-[1160px] flex-wrap gap-1 px-5 py-2">
        {(Object.keys(pages) as PageName[]).map((p) => (
          <Link key={p} href={`/staff/${p}`} aria-current={p === now ? 'page' : undefined} className={cn('flex min-h-12 items-center rounded-card px-3.5 font-medium', p === now ? 'bg-ink text-white' : 'bg-pale')}>{t.tabs[p]}</Link>
        ))}
      </nav>
      <main className="mx-auto max-w-[1160px] px-5 pt-5 pb-32"><Page key={now} rest={rest.join('/')} /></main>
      <SavedNote />
    </>
  )
}

export function StaffApp() {
  return <StaffProvider login={(logIn, message) => <LoginPage logIn={logIn} message={message} />}><Pages /></StaffProvider>
}
