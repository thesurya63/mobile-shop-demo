import { Languages } from 'lucide-react'
import { useMemo } from 'react'
import { search } from '../../lib/search.ts'
import { texts, type Language } from '../../text/index.ts'
import { catalog } from '../catalog.ts'
import { useLanguage } from '../language.tsx'
import { go, Link, useAddress, withParams } from '../router.tsx'
import { SampleMark } from './Bits.tsx'
import { SearchBox } from './SearchBox.tsx'
import { HeaderCall } from './ShopCall.tsx'

export function LanguagePicker() {
  const { language, text, setLanguage } = useLanguage()
  return (
    <label className="relative flex items-center">
      <Languages className="pointer-events-none absolute left-3 size-5" aria-hidden="true" />
      <span className="sr-only">{text.language}</span>
      <select
        value={language}
        onChange={(e) => setLanguage(e.target.value as Language)}
        className="min-h-12 appearance-none rounded-card bg-pale pr-4 pl-10 font-medium max-[359px]:w-12 max-[359px]:px-0 max-[359px]:text-transparent"
      >
        {Object.entries(texts).map(([key, t]) => <option key={key} value={key}>{t.languageName}</option>)}
      </select>
    </label>
  )
}

type Props = { typed: string; onType: (typed: string) => void }

/** Stays at the top. On a phone the first line scrolls away and the search box stays. */
export function Header({ typed, onType }: Props) {
  const { path, params } = useAddress()
  const home = path === '/'
  const found = useMemo(() => (typed.trim() ? search(catalog, { text: typed }) : []), [typed])

  const change = (value: string) => {
    // The results take the place of the home page, so they start from the top.
    if (home && !typed.trim() && value.trim()) window.scrollTo(0, 0)
    onType(value)
  }
  const done = (entered: boolean) => {
    const q = typed.trim()
    if (!home) {
      if (entered && q) go(withParams('/', new URLSearchParams({ q })))
      return
    }
    const next = new URLSearchParams(params)
    if (q) next.set('q', q)
    else next.delete('q')
    go(withParams('/', next), { replace: true })
  }

  return (
    <header className="sticky -top-16 z-30 border-b border-ink/10 bg-white md:top-0">
      <div className="mx-auto flex max-w-[1160px] flex-wrap items-center gap-x-2 px-5 pb-2.5 md:flex-nowrap md:gap-x-4 md:py-3">
        <Link href="/" className="mr-auto flex min-h-16 min-w-12 shrink-0 items-center gap-2 text-name leading-tight max-lg:flex-col max-lg:items-start max-lg:justify-center max-lg:gap-0.5 font-bold whitespace-nowrap md:mr-0 md:min-h-12 md:text-heading">
          {catalog.shop.name}
          {catalog.shop.sample && <SampleMark />}
        </Link>
        <div className="order-last w-full md:order-none md:mx-auto md:max-w-[560px]">
          <SearchBox value={typed} onChange={change} onDone={done} found={found} />
        </div>
        <LanguagePicker />
        <HeaderCall />
      </div>
    </header>
  )
}
