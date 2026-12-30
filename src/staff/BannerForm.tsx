import { useState } from 'react'
import { cn } from '@/lib'
import { productTypeNames, type ProductType } from '../../lib/product-types.ts'
import { change } from '../../lib/records.ts'
import type { Slide } from '../../lib/schema.ts'
import { slug } from '../../lib/slug.ts'
import { canLinkToSlide } from '../../lib/staff-rules.ts'
import { StillSlide } from '../components/Banner.tsx'
import { BannerArt } from '../components/BannerArt.tsx'
import { SampleMark, Section } from '../components/Bits.tsx'
import { Button, buttonStyle } from '../components/ui/button.tsx'
import { useLanguage } from '../language.tsx'
import { go, Link } from '../router.tsx'
import { useStaff, useWords } from './api.tsx'
import { forPreview, productsFor, shrinkPicture, whyNotSeen, type BannerWords } from './BannerFacts.ts'
import { terms } from './OfferFacts.ts'
import { DayField, LongField, Problem, Segments, SelectField, Switch, TextField, Warning } from './ui.tsx'

const drawings = ['phone', 'phones', 'phone-side', 'accessories'] as const
type Words = { en: string; te: string; hi: string }
type Draft = Omit<Slide, 'words' | 'button' | 'link' | 'start' | 'toBeChecked'> & {
  words: Words
  button: Words
  start: string | null
  checkTe: boolean
  checkHi: boolean
  to: Slide['link']['to']
  productId: string
  offerId: string
  type: ProductType | ''
}

const blank = (order: number, start: string): Draft => ({
  id: '', order, words: { en: '', te: '', hi: '' }, button: { en: '', te: '', hi: '' }, checkTe: true, checkHi: true, drawing: 'phone', picture: null, clip: null, testing: false,
  to: 'product', productId: '', offerId: '', type: '', start, end: null, sample: false, active: true,
})

function toDraft({ toBeChecked, link, ...s }: Slide): Draft {
  return {
    ...s,
    words: { hi: '', ...s.words },
    button: { hi: '', ...s.button },
    checkTe: toBeChecked.includes('te'),
    checkHi: s.words.hi ? toBeChecked.includes('hi') : true,
    to: link.to,
    productId: link.to === 'offer' ? link.productId : link.to === 'product' ? link.id : '',
    offerId: link.to === 'offer' ? link.id : '',
    type: link.to === 'type' ? link.type : '',
  }
}

function toSlide({ checkTe, checkHi, to, productId, offerId, type, ...d }: Draft, today: string): Slide {
  const words = ({ en, te, hi }: Words) => ({ en: en.trim(), te: te.trim(), ...(hi.trim() ? { hi: hi.trim() } : {}) })
  return {
    ...d,
    words: words(d.words),
    button: words(d.button),
    toBeChecked: [...(checkTe ? (['te'] as const) : []), ...(checkHi && d.words.hi.trim() ? (['hi'] as const) : [])],
    link: to === 'type' ? { to, type: type || 'phone' } : to === 'offer' ? { to, id: offerId, productId } : { to, id: productId },
    start: d.start ?? today,
  }
}

function issuesOf(d: Draft): (keyof BannerWords['issues'])[] {
  const empty = (s: string) => !s.trim()
  const wrong: Record<keyof BannerWords['issues'], boolean> = {
    words: [d.words.en, d.words.te, d.button.en, d.button.te].some(empty),
    hindi: empty(d.words.hi) !== empty(d.button.hi),
    link: d.to === 'type' ? !d.type : !d.productId || (d.to === 'offer' && !d.offerId),
    start: d.start === null,
    dates: d.start !== null && d.end !== null && d.end < d.start,
  }
  return (Object.keys(wrong) as (keyof typeof wrong)[]).filter((k) => wrong[k])
}

export function BannerForm({ saved, onReload }: { saved: Slide | null; onReload: () => void }) {
  const { catalog, today, save, sendPicture } = useStaff()
  const { text } = useLanguage()
  const t = useWords('banner')
  const o = useWords('offers')
  const c = useWords('common')
  const [start] = useState(saved)
  const [d, setDraft] = useState(() => (saved ? toDraft(saved) : blank(Math.max(0, ...catalog.slides.map((s) => s.order)) + 1, today)))
  const [busy, setBusy] = useState<'save' | 'picture' | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [pictureProblem, setPictureProblem] = useState<string | null>(null)

  const set = (next: Partial<Draft>) => {
    setDraft((old) => ({ ...old, ...next }))
    setProblem(null)
  }
  const slide = toSlide(d, today)
  const live = forPreview(catalog, slide, today)
  const ready = d.to === 'type' ? d.type : d.productId && (d.to !== 'offer' || d.offerId)
  const why = ready ? whyNotSeen(catalog, slide, today) : null
  const old = busy !== 'save' && start && JSON.stringify(saved) !== JSON.stringify(start)

  const mine = <T extends { sample: boolean }>(rows: T[]) => rows.filter((r) => r.sample === d.sample)
  const usable = mine(catalog.offers).filter((offer) => canLinkToSlide(offer, today) && productsFor(catalog, offer).length > 0)
  const chosen = catalog.offers.find((offer) => offer.id === d.offerId)
  const stale = chosen !== undefined && !usable.includes(chosen)
  const products = d.to === 'offer' ? (chosen ? productsFor(catalog, chosen) : []) : mine(catalog.products).filter((p) => p.active)
  const current = catalog.products.find((p) => p.id === d.productId)
  const productChoices = (current && !products.includes(current) ? [current, ...products] : products).map((p) => [p.id, p.active ? p.name : `${p.name} (${c.hidden})`] as const)
  const choose = ['', t.choose] as const

  const pick = async (file: File | undefined) => {
    if (!file) return
    setBusy('picture')
    setPictureProblem(null)
    const small = await shrinkPicture(file)
    const address = small && (await sendPicture(small))
    if (address) set({ picture: address })
    else setPictureProblem(small ? t.notSent : t.badPicture)
    setBusy(null)
  }

  const submit = async () => {
    const issues = issuesOf(d)
    if (issues.length) return setProblem([t.fix, ...issues.map((i) => t.issues[i])].join(' '))
    setProblem(null)
    setBusy('save')
    let id = slide.id
    if (!saved) {
      const taken = new Set(['new', ...catalog.slides.map((s) => s.id)])
      const base = slug(slide.words.en).slice(0, 40).replace(/-$/, '') || 'slide'
      id = base
      for (let n = 2; taken.has(id); n++) id = `${base}-${n}`
    }
    const failed = await save([change('slides', { ...slide, id })])
    if (failed === null) return go('/staff/banner')
    setProblem(failed)
    setBusy(null)
  }

  return (
    <form noValidate onSubmit={(e) => { e.preventDefault(); void submit() }} className="grid gap-8 *:min-w-0">
      {old && (
        <div className="grid gap-3">
          <Warning>{t.changedByOther}</Warning>
          <Button className="justify-self-start" onClick={onReload}>{t.loadNew}</Button>
        </div>
      )}

      <Section title={t.preview}>
        {d.sample && <SampleMark />}
        <div data-preview className="overflow-hidden rounded-track"><StillSlide live={live} /></div>
        <p className="text-small text-quiet">{t.previewHint}</p>
        <div role="status" className="empty:hidden">{why && <Warning>{t.notSeen}. {t.why[why]}</Warning>}</div>
      </Section>

      <div className="grid gap-8 *:min-w-0 lg:grid-cols-2 lg:gap-x-10">
        <div><Section title={t.words}>
          <LongField label={t.wordsEn} value={d.words.en} onChange={(en) => set({ words: { ...d.words, en } })} />
          <TextField label={t.buttonEn} value={d.button.en} onChange={(en) => set({ button: { ...d.button, en } })} />
          <LongField label={t.wordsTe} lang="te" value={d.words.te} onChange={(te) => set({ words: { ...d.words, te } })} />
          <TextField label={t.buttonTe} lang="te" value={d.button.te} onChange={(te) => set({ button: { ...d.button, te } })} />
          <Switch label={t.checkTe} hint={t.checkHint} on={d.checkTe} onChange={(checkTe) => set({ checkTe })} words={c} />
          <LongField label={t.wordsHi} hint={t.hindiHint} lang="hi" value={d.words.hi} onChange={(hi) => set({ words: { ...d.words, hi } })} />
          <TextField label={t.buttonHi} lang="hi" value={d.button.hi} onChange={(hi) => set({ button: { ...d.button, hi } })} />
          {d.words.hi.trim() && <Switch label={t.checkHi} hint={t.checkHint} on={d.checkHi} onChange={(checkHi) => set({ checkHi })} words={c} />}
        </Section></div>

        <div className="grid content-start gap-8 *:min-w-0">
          <Section title={t.link}>
            <Segments label={t.linkTo} value={d.to} options={(['product', 'offer', 'type'] as const).map((to) => [to, t.linkTos[to]])} onChange={(to) => set({ to, ...(to === 'offer' ? { offerId: '', productId: '' } : {}) })} />
            {d.to === 'type' && <SelectField label={t.type} value={d.type} onChange={(type) => set({ type: type as ProductType | '' })} options={[choose, ...productTypeNames.map((n) => [n, text.types[n]] as const)]} />}
            {d.to === 'offer' && (
              <>
                {usable.length === 0 && <Warning>{t.noOffers}</Warning>}
                {(usable.length > 0 || chosen) && (
                  <SelectField
                    label={t.offer}
                    hint={t.offerRule}
                    value={d.offerId}
                    onChange={(offerId) => {
                      const offer = usable.find((u) => u.id === offerId)
                      const fits = offer ? productsFor(catalog, offer) : []
                      set({ offerId, productId: fits.some((p) => p.id === d.productId) ? d.productId : fits.length === 1 ? fits[0]!.id : '' })
                    }}
                    options={[choose, ...(stale ? [chosen, ...usable] : usable).map((u) => [u.id, [u.label, terms(u, text, o)].join(', ')] as const)]}
                  />
                )}
                {stale && <Warning>{t.offerNoLonger}</Warning>}
              </>
            )}
            {(d.to === 'product' || (d.to === 'offer' && chosen)) && <SelectField label={t.product} value={d.productId} onChange={(productId) => set({ productId })} options={[choose, ...productChoices]} />}
            {d.to !== 'offer' && <p className="text-small text-quiet">{t.interestRule}</p>}
          </Section>

          <Section title={t.picture}>
            <p>{t.ownPicture}</p>
            {d.picture && <img src={d.picture} alt="" className="max-h-44 rounded-card border border-quiet/30" />}
            <div className="flex flex-wrap gap-3">
              <label className={cn(buttonStyle(), 'cursor-pointer has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ink')}>
                {d.picture ? t.changePicture : t.choosePicture}
                <input type="file" accept="image/*" disabled={busy !== null} className="sr-only" onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = '' }} />
              </label>
              {d.picture && <Button look="outline" disabled={busy !== null} onClick={() => set({ picture: null })}>{t.removePicture}</Button>}
            </div>
            <p className="text-small text-quiet">{t.pictureHint}</p>
            <p role="status" className="empty:hidden">{busy === 'picture' && t.working}</p>
            <Problem>{pictureProblem}</Problem>
            <div role="group" aria-label={t.drawing} className="grid gap-1.5">
              <p aria-hidden="true" className="font-medium">{t.drawing}</p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {drawings.map((name) => (
                  <button key={name} type="button" aria-pressed={d.drawing === name} onClick={() => set({ drawing: name })} className={cn('press grid gap-1 rounded-card border-2 p-1.5 pb-2 text-small', d.drawing === name ? 'border-ink font-semibold' : 'border-quiet/30')}>
                    <span className="block overflow-hidden rounded-[13px] bg-ink p-1"><BannerArt drawing={name} className="w-full" /></span>
                    {t.drawings[name]}
                  </button>
                ))}
              </div>
              <p className="text-small text-quiet">{t.drawingHint}</p>
            </div>
          </Section>

          <Section title={t.dates}>
            <div className="grid content-start gap-4 sm:grid-cols-2">
              <DayField label={t.start} value={d.start} onChange={(value) => set({ start: value })} />
              <DayField label={t.end} hint={t.endHint} value={d.end} onChange={(end) => set({ end })} />
            </div>
            <Switch label={t.active} on={d.active} onChange={(active) => set({ active })} words={c} />
            <Switch label={t.testing} hint={t.testingHint} on={d.testing} onChange={(testing) => set({ testing })} words={c} />
          </Section>
        </div>
      </div>

      <div className="grid gap-3 lg:max-w-[440px]">
        <Problem>{problem}</Problem>
        <div className="flex gap-3">
          <Button type="submit" look="strong" disabled={busy !== null} className="min-h-14 flex-1">{busy === 'save' ? c.saving : c.save}</Button>
          <Link href="/staff/banner" className={buttonStyle({ className: 'min-h-14' })}>{c.cancel}</Link>
        </div>
      </div>
    </form>
  )
}
