import { useEffect, useRef, useState } from 'react'
import { cn } from '@/lib'
import { catalog } from './catalog.ts'
import { Assistant } from './components/Assistant.tsx'
import { BottomBar, type BarAmount } from './components/BottomBar.tsx'
import { Shades } from './components/Drawing.tsx'
import { GlassFilter } from './components/ui/glass.tsx'
import { CategoryRow } from './components/Categories.tsx'
import { Footer } from './components/Footer.tsx'
import { Header } from './components/Header.tsx'
import { useLanguage } from './language.tsx'
import { Home } from './pages/Home.tsx'
import { Photos } from './pages/Photos.tsx'
import { Product } from './pages/Product.tsx'
import { go, useAddress } from './router.tsx'

export function App() {
  const { path, params } = useAddress()
  const { text } = useLanguage()
  const id = path === '/' ? null : path.replace(/^\/p\//, '')
  const product = catalog.products.find((p) => p.id === id)
  const [amount, setAmount] = useState<BarAmount | null>(null)
  // What is typed in the search box at the top. A new page starts with what its address says.
  const linked = path === '/' ? (params.get('q') ?? '') : ''
  const [typed, setTyped] = useState(linked)
  useEffect(() => setTyped(linked), [linked, path])
  const [asking, setAsking] = useState(false)
  /** Goes up when the assistant opens a statement, so the page starts again with that offer chosen. */
  const [opened, setOpened] = useState(0)
  const main = useRef<HTMLElement>(null)
  const lastPath = useRef(path)

  const name = id === null ? text.home : path === '/photos' ? text.photos.title : (product?.name ?? text.noProduct)
  useEffect(() => {
    document.title = `${name} | ${catalog.shop.name}`
  }, [name])
  // After moving to another page, the keyboard and screen reader start from its top.
  useEffect(() => {
    if (lastPath.current !== path) main.current?.focus({ preventScroll: true })
    lastPath.current = path
  }, [path])
  useEffect(() => {
    if (opened === 0) return
    const statement = document.getElementById('statement')
    statement?.focus({ preventScroll: true })
    statement?.scrollIntoView({ block: 'start' })
  }, [opened])
  const openStatement = (link: string) => {
    setAsking(false)
    go(link)
    setOpened((n) => n + 1)
  }

  return (
    <>
      <Shades />
      <GlassFilter />
      <Header typed={typed} onType={setTyped} />
      <CategoryRow />
      <main ref={main} tabIndex={-1} className={cn('outline-none', id !== null && 'mx-auto max-w-[1160px] px-5 pt-2 pb-12')}>
        {id === null ? <Home typed={typed} onType={setTyped} /> : path === '/photos' ? <Photos /> : <Product key={opened} id={id} onAmount={setAmount} />}
      </main>
      <Footer />
      <BottomBar amount={product ? amount : null} onAsk={() => setAsking(true)} />
      <Assistant open={asking} onClose={() => setAsking(false)} onOpenLink={openStatement} />
    </>
  )
}
