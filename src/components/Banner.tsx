// The drag, the arrows and keys, the fade and the rising words come from
// "Hero Carousel" by Crafter UI (MIT, see LICENSES.md), rebuilt without framer-motion.
import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react'
import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type PointerEvent } from 'react'
import { cn } from '@/lib'
import { todayInIndia } from '../../lib/offers.ts'
import { priceToShow } from '../../lib/price.ts'
import { liveSlides, mayLoadClip, type LiveSlide } from '../../lib/slides.ts'
import { catalog, productLink } from '../catalog.ts'
import { date, rupees } from '../format.ts'
import { useLanguage } from '../language.tsx'
import { bigPhotoOf } from '../photos/index.ts'
import { Link } from '../router.tsx'
import { BannerArt } from './BannerArt.tsx'
import { Approx, SampleMark } from './Bits.tsx'
import { Flood, HugeName, Phones } from './Stage.tsx'
import { buttonStyle } from './ui/button.tsx'

const SECONDS = 4
const SECONDS_AFTER_TOUCH = 7
const inner = 'mx-auto w-full max-w-[1160px] px-5'

const lessMotion = matchMedia('(prefers-reduced-motion: reduce)')
const useStill = () =>
  useSyncExternalStore((changed) => {
    lessMotion.addEventListener('change', changed)
    return () => lessMotion.removeEventListener('change', changed)
  }, () => lessMotion.matches)

/** A slide with a product photo is light, with dark words. Other pictures and drawings are dark, with white words. */
const photoFor = ({ slide, product }: LiveSlide) => (product && !slide.picture && slide.drawing !== 'accessories' ? bigPhotoOf(product) : null)

/** Silent, and shown only once it really plays. The still picture is always behind it. */
function Clip({ src, running }: { src: string; running: boolean }) {
  const video = useRef<HTMLVideoElement>(null)
  const [playing, setPlaying] = useState(false)
  useEffect(() => {
    if (running) video.current?.play().catch(() => {})
    else video.current?.pause()
  }, [running])
  return <video ref={video} src={src} muted loop playsInline onPlaying={() => setPlaying(true)} className={cn('absolute inset-0 size-full object-cover transition-opacity duration-700', playing ? 'opacity-100' : 'opacity-0')} />
}

function Art({ live }: { live: LiveSlide }) {
  const { slide, product, emi } = live
  const photo = photoFor(live)
  if (photo) return <Flood photo={photo} />
  if (slide.picture) return <img src={slide.picture} alt="" draggable={false} className="absolute inset-0 size-full object-cover" />
  return (
    <div className={cn(inner, 'relative h-full')}>
      <BannerArt drawing={slide.drawing} name={product?.name} className={cn('absolute inset-x-0 top-0 mx-auto w-full overflow-visible md:right-5 md:left-auto md:h-full md:w-[46%]', emi ? 'h-[42%] max-md:left-24' : 'h-[64%]')} />
    </div>
  )
}

function Words({ slide, product, variant, emi, light }: LiveSlide & { light: boolean }) {
  const { language, text } = useLanguage()
  const { link } = slide
  const page = link.to === 'type' ? `/?type=${link.type}` : productLink(product!, variant ?? undefined)
  const href = emi ? `${page}${page.includes('?') ? '&' : '?'}offer=${emi.offer.id}` : page
  const price = light && !emi && variant ? priceToShow(variant) : null
  return (
    <>
      <p className="text-heading font-bold text-balance md:text-title">{slide.words[language]}</p>
      {price && price.from !== 'ask' && (
        <div data-aside className="grid gap-1">
          <p className="text-name font-bold @min-[1100px]:text-title">{rupees(price.amount)}</p>
          <p className="text-small">{price.from === 'shop' ? text.shopPrice : `${text.priceFrom(price.source, date(price.readOn, text))}. ${text.askShopPrice}`}.</p>
        </div>
      )}
      {emi && (
        <div data-slide-emi data-aside className="grid gap-1">
          <p className="flex flex-wrap items-baseline gap-x-2.5"><strong className="text-emi font-bold">{rupees(emi.amounts.monthly)}</strong> <Approx /> {text.eachMonthFor(emi.amounts.months)}</p>
          <p className="text-small font-semibold">{text.payToday(rupees(emi.amounts.today))}. {emi.amounts.fee === null ? text.askTheFee : text.fee(rupees(emi.amounts.fee))}.</p>
          <p className={cn('text-small', light ? 'text-ink' : 'text-white/80')}>
            {[
              emi.offer.lenders.join(', '),
              emi.price.from === 'shop' ? text.shopPrice : text.priceFrom(emi.price.source, date(emi.price.readOn, text)),
              emi.offer.end === null ? text.askLastDate : text.lastDate(date(emi.offer.end, text)),
              text.estimate,
            ].filter(Boolean).map((s) => s.replace(/\.$/, '')).join('. ')}.
          </p>
        </div>
      )}
      <Link
        href={href}
        draggable={false}
        onClick={() => { if (link.to === 'type') setTimeout(() => document.getElementById('products-title')?.scrollIntoView({ block: 'start' })) }}
        className={cn(buttonStyle(), 'justify-self-start font-semibold focus-visible:outline-current', light ? 'bg-ink text-white focus-visible:outline-ink' : 'bg-white text-ink focus-visible:outline-white')}
      >
        {slide.button[language]}
      </Link>
    </>
  )
}

const Mark = ({ live: { slide }, right = false }: { live: LiveSlide; right?: boolean }) => (slide.sample || slide.testing) && (
  <div className="absolute inset-x-0 top-4 z-1"><div className={cn(inner, 'flex', right && 'justify-end @min-[1100px]:justify-start')}><span className="inline-flex rounded-md bg-white text-ink"><SampleMark /></span></div></div>
)

/** The words over a picture or a drawing. */
function Face({ live, rise }: { live: LiveSlide; rise: boolean }) {
  return (
    <div className="text-white">
      {/* Solid dark behind the words, so they can be read over any picture. */}
      <div className="absolute inset-0 hidden bg-linear-to-r from-ink from-47% to-transparent to-60% md:block" />
      <div data-words className="banner-shade absolute inset-x-0 bottom-0 pt-16 pb-15 md:inset-y-0 md:grid md:items-center md:bg-none md:pt-4">
        <div className={inner}>
          <div className={cn('grid gap-3 md:w-[44%]', rise && 'banner-rise')}><Words {...live} light={false} /></div>
        </div>
      </div>
      <Mark live={live} />
    </div>
  )
}

/**
 * A phone on show. Narrow: the phone, then the words under it. Wide: the phone in the middle with the words on both sides.
 * The name, the phone and the words come in at different speeds, and follow the finger by different amounts.
 */
function Show({ live, photo, on, gone = false, rise, way, pull, picture }: { live: LiveSlide; photo: string; on: boolean; gone?: boolean; rise: boolean; way: number; pull: number; picture: boolean }) {
  const follow = (much: number) => ({ transform: pull ? `translateX(${pull * much}px)` : undefined, '--way': way }) as CSSProperties
  const layer = cn('absolute inset-0', pull === 0 && 'transition-transform duration-500 ease-out')
  return (
    <div className="absolute inset-0 flex flex-col text-ink">
      <div className="relative min-h-0 flex-1 @min-[1100px]:absolute @min-[1100px]:inset-0">
        <div style={follow(-0.45)} className={layer}><HugeName name={live.product!.name} className={cn('absolute inset-0 @min-[1100px]:bottom-[34%]', on && 'show-name')} /></div>
        <div style={follow(0.35)} className={layer}>
          <div className={cn('absolute inset-x-0 top-[7%] bottom-[4%] @min-[1100px]:top-[5%] @min-[1100px]:bottom-[7%]', on && 'show-phone')}>
            {picture && <Phones drawing={live.slide.drawing} photo={photo} />}
          </div>
        </div>
      </div>
      {/* The old words go at once, so they never mix with the new ones. */}
      <div data-words className={cn('relative pb-15 @min-[1100px]:mt-auto @min-[1100px]:pb-28', gone && 'opacity-0')}>
        <div className={inner}>
          <div className={cn('grid gap-3 @min-[1100px]:grid-cols-[278px_278px] @min-[1100px]:justify-between @min-[1100px]:items-end @min-[1100px]:gap-y-5 @min-[1100px]:*:data-aside:col-start-2 @min-[1100px]:*:data-aside:row-span-2 @min-[1100px]:*:data-aside:row-start-1', rise && 'banner-rise')}><Words {...live} light /></div>
        </div>
      </div>
      <Mark live={live} right />
    </div>
  )
}

/** One slide standing still, for the staff preview. */
export function StillSlide({ live }: { live: LiveSlide }) {
  const photo = photoFor(live)
  return (
    <div inert className="@container relative h-[600px] overflow-clip bg-ink text-white">
      <div className="absolute inset-0"><Art live={live} /></div>
      {photo ? <Show live={live} photo={photo} on={false} rise={false} way={1} pull={0} picture /> : <Face live={live} rise={false} />}
    </div>
  )
}

const round = 'grid size-12 place-items-center rounded-full focus-visible:-outline-offset-4 focus-visible:outline-current'
/** A white circle, so an arrow can be seen over a phone too. */
const arrow = 'hidden bg-white/85 text-ink md:grid'

export function Banner() {
  const { text } = useLanguage()
  const still = useStill()
  const [slides] = useState(() => liveSlides(catalog, todayInIndia()))
  const [{ now, before, way, seconds }, setPlace] = useState({ now: 0, before: -1, way: 1, seconds: SECONDS })
  const [wanted, setWanted] = useState(true)
  const [hovered, setHovered] = useState(false)
  const [touched, setTouched] = useState(false)
  const [focused, setFocused] = useState(false)
  const [away, setAway] = useState(false)
  const [hidden, setHidden] = useState(document.hidden)
  /** The other slides' pictures wait until the page is ready. */
  const [ready, setReady] = useState(false)
  const [pull, setPull] = useState(0)
  const box = useRef<HTMLElement>(null)
  const drag = useRef<{ from: number; x: number; time: number; speed: number } | null>(null)
  const dragged = useRef(false)

  const many = slides.length > 1
  const playing = wanted && !still
  const running = playing && !hovered && !touched && !focused && !away && !hidden

  useEffect(() => {
    const seen = new IntersectionObserver(([entry]) => setAway(!entry!.isIntersecting))
    if (box.current) seen.observe(box.current)
    const tab = () => setHidden(document.hidden)
    document.addEventListener('visibilitychange', tab)
    let timer: ReturnType<typeof setTimeout>
    const loaded = () => { timer = setTimeout(() => setReady(true), 200) }
    if (document.readyState === 'complete') loaded()
    else addEventListener('load', loaded, { once: true })
    return () => {
      seen.disconnect()
      document.removeEventListener('visibilitychange', tab)
      removeEventListener('load', loaded)
      clearTimeout(timer)
    }
  }, [])

  if (slides.length === 0) return null

  const show = (to: number, way: number, byHand = true) => {
    const next = (to + slides.length) % slides.length
    if (next === now) return
    // The button in use is about to go: keep the keyboard in the banner.
    if (box.current?.querySelector('[data-slide]:not([inert])')?.contains(document.activeElement)) box.current.focus({ preventScroll: true })
    setPlace({ now: next, before: now, way, seconds: byHand ? SECONDS_AFTER_TOUCH : SECONDS })
  }

  const move = (e: PointerEvent) => {
    const d = drag.current
    if (!d) return
    const gone = e.clientX - d.from
    if (!dragged.current && Math.abs(gone) < 8) return
    if (!dragged.current) {
      dragged.current = true
      box.current?.setPointerCapture(e.pointerId)
    }
    d.speed = (e.clientX - d.x) / Math.max(1, e.timeStamp - d.time)
    d.x = e.clientX
    d.time = e.timeStamp
    setPull(gone)
  }
  const letGo = (e: PointerEvent, counts: boolean) => {
    const d = drag.current
    drag.current = null
    setTouched(false)
    setPull(0)
    if (!d || !counts || !dragged.current) return
    // A quick flick goes further than the finger did.
    const gone = e.clientX - d.from
    if (Math.abs(gone) > 30 && Math.abs(gone + d.speed * 120) > 60) show(now - Math.sign(gone), -Math.sign(gone))
  }

  return (
    <section
      ref={box}
      data-banner
      data-running={running}
      tabIndex={-1}
      aria-roledescription={text.carousel}
      aria-label={text.banner}
      onPointerEnter={(e) => e.pointerType === 'mouse' && setHovered(true)}
      onPointerLeave={(e) => { setHovered(false); if (!dragged.current) letGo(e, false) }}
      onPointerDown={(e) => {
        dragged.current = false
        setTouched(true)
        if (many && e.button === 0) drag.current = { from: e.clientX, x: e.clientX, time: e.timeStamp, speed: 0 }
      }}
      onPointerMove={move}
      onPointerUp={(e) => letGo(e, true)}
      onPointerCancel={(e) => letGo(e, false)}
      onClickCapture={(e) => { if (dragged.current) { e.preventDefault(); e.stopPropagation() } dragged.current = false }}
      onDragStart={(e) => e.preventDefault()}
      onFocus={(e) => setFocused(e.target.matches(':focus-visible'))}
      onBlur={() => setFocused(false)}
      onKeyDown={(e) => {
        const to = { ArrowLeft: now - 1, ArrowRight: now + 1, Home: 0, End: slides.length - 1 }[e.key]
        if (to === undefined || !many) return
        e.preventDefault()
        show(to, Math.sign(to - now))
      }}
      className={cn(photoFor(slides[now]!) ? 'bg-pale text-ink' : 'bg-ink text-white', '@container relative h-[clamp(500px,100svh-272px,760px)] touch-pan-y overflow-clip select-none max-[359px]:h-[560px] focus-visible:-outline-offset-4 focus-visible:outline-current min-[1100px]:h-[clamp(560px,100svh-126px,900px)]')}
    >
      <div aria-live={running ? 'off' : 'polite'}>
        {slides.map((live, i) => {
          const { slide } = live
          const on = i === now
          const leaving = i === before
          const photo = photoFor(live)
          return (
            <div
              key={slide.id}
              data-slide={slide.id}
              role="group"
              aria-roledescription={text.slide}
              aria-label={text.ofSlides(i + 1, slides.length)}
              inert={!on}
              style={{
                opacity: on ? 1 - Math.min(0.6, Math.abs(pull) / 600) : 0,
                transform: on ? `translateX(${pull}px)` : leaving ? `translateX(${-6 * way}%)` : undefined,
              }}
              className={cn('absolute inset-0', (on || leaving) && pull === 0 && 'transition-[opacity,transform] duration-700 ease-out')}
            >
              <div data-art style={{ animationPlayState: on && (running || !many) ? 'running' : 'paused' }} className={cn('absolute inset-0', (on || leaving) && 'banner-grow')}>
                {(on || ready) && <Art live={live} />}
                {slide.clip && on && ready && !still && mayLoadClip((navigator as { connection?: object }).connection) && <Clip src={slide.clip} running={running} />}
              </div>
              {photo
                ? <Show live={live} photo={photo} on={on} gone={!on} rise={on && before >= 0} way={way} pull={on ? pull : 0} picture={on || ready} />
                : <Face live={live} rise={on && before >= 0} />}
            </div>
          )
        })}
      </div>
      {many && (
        <div className="absolute inset-x-0 bottom-1.5">
          <div className={cn(inner, 'flex')}>
            <button type="button" disabled={still} aria-label={still ? text.bannerStill : playing ? text.pause : text.play} onClick={() => { setWanted(!wanted); setFocused(false) }} className={cn(round, '-ml-4')}>
              {playing ? <Pause className="size-4" fill="currentColor" aria-hidden="true" /> : <Play className="size-4" fill="currentColor" aria-hidden="true" />}
            </button>
            {slides.map(({ slide }, i) => (
              <button key={slide.id} type="button" aria-label={text.showSlide(i + 1)} aria-current={i === now} onClick={() => show(i, Math.sign(i - now))} className={round}>
                {i === now ? (
                  <span className="h-2 w-8 overflow-hidden rounded-full bg-current/30">
                    <span
                      key={now}
                      data-fill
                      onAnimationEnd={() => show(now + 1, 1, false)}
                      style={{ animationDuration: `${seconds}s`, animationPlayState: running ? 'running' : 'paused' }}
                      className="banner-fill block h-full origin-left rounded-full bg-current"
                    />
                  </span>
                ) : (
                  <span className="size-2 rounded-full bg-current/70" />
                )}
              </button>
            ))}
            <button type="button" aria-label={text.slideBefore} onClick={() => show(now - 1, -1)} className={cn(round, arrow, 'ml-auto')}><ChevronLeft aria-hidden="true" /></button>
            <button type="button" aria-label={text.slideAfter} onClick={() => show(now + 1, 1)} className={cn(round, arrow, 'ml-2')}><ChevronRight aria-hidden="true" /></button>
          </div>
        </div>
      )}
    </section>
  )
}
