// The shop's own rules for a change, on top of the shape rules in lib/schema.ts. The server has the last word.
import { applyChanges, idOf, kinds, rowsOf, type Change, type Changed, type Kind, type Row } from './records.ts'
import { catalogSchema, type Catalog, type Offer, type Slide, type Variant } from './schema.ts'
import { todayInIndia } from './offers.ts'

export const problems = ['okToTellElsewhere', 'noDownPayment', 'slideOffer', 'slideInterest', 'slidePicture', 'sampleMark', 'wrongId'] as const
export type Problem = (typeof problems)[number]

export const canSwitchOn = (o: Pick<Offer, 'where'>) => o.where === 'this_shop'

export const needsDownPayment = (o: Pick<Offer, 'kind' | 'downPaymentPercent'>) => (o.kind === 'loan' || o.kind === 'card_emi') && o.downPaymentPercent === null

/** Slides say "no interest", so their offer must be cleared, not ended, and at 0 interest. */
export const canLinkToSlide = (o: Omit<Offer, 'toBeConfirmed'>, today: string) =>
  o.okToTell && o.where === 'this_shop' && o.kind === 'loan' && o.months !== null && o.yearlyRatePercent === 0 && o.payAtEndPercent === null && o.start !== null && (o.end === null || o.end >= today)

const saysNoInterest = (s: Slide) => [s.words, s.button].some((w) => /no[- ]*(cost|interest)|interest[- ]*free|zero interest|0 ?% interest|వడ్డీ/i.test(`${w.en} ${w.te} ${w.hi ?? ''}`))
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

export type Checked = { ok: true; changed: Changed[] } | { ok: false; problems: Problem[]; details: string[] }

export function checkChanges(catalog: Catalog, asked: Change[], now = new Date()): Checked {
  const today = todayInIndia(now)
  const found = new Set<Problem>()
  const before = Object.fromEntries(kinds.map((k) => [k, new Map(rowsOf(catalog, k).map((r) => [idOf(k, r), r]))])) as Record<Kind, Map<string, Row>>

  // The date of a price moves only when the price does, or when staff say it is still right.
  const changes = asked.map((c): Change => {
    if (c.kind !== 'variants' || !c.after) return c
    const old = before.variants.get(c.id) as Variant | undefined
    const moved = !old || c.after.updatedAt !== old.updatedAt || !same([c.after.shopPrice, c.after.brandPrice, c.after.sellerPrice], [old.shopPrice, old.brandPrice, old.sellerPrice])
    return { ...c, after: { ...c.after, updatedAt: moved ? today : old.updatedAt } }
  })

  const parsed = catalogSchema.safeParse(applyChanges(catalog, changes))
  if (!parsed.success) return { ok: false, problems: [], details: parsed.error.issues.slice(0, 5).map((i) => `${i.path.slice(2).join(' ')} ${i.message}`.trim()) }
  const after = Object.fromEntries(kinds.map((k) => [k, new Map(rowsOf(parsed.data, k).map((r) => [idOf(k, r), r]))])) as Record<Kind, Map<string, Row>>

  const changed: Changed[] = []
  for (const { kind, id, after: wanted } of changes) {
    const old = before[kind].get(id) ?? null
    const row = after[kind].get(id) ?? null
    if (wanted && !row) found.add('wrongId')
    if (same(old, row)) continue
    changed.push({ kind, id, before: old, after: row })
    if (!row) continue
    // Invented samples are only for the tests, so nothing can become one or stop being one.
    if (kind !== 'shop' && 'sample' in row && row.sample !== ((old as { sample?: boolean } | null)?.sample ?? false)) found.add('sampleMark')
    if (kind === 'offers' && (row as Offer).okToTell && !canSwitchOn(row as Offer)) found.add('okToTellElsewhere')
    // Without it customers would read "₹0 paid today", which nobody said.
    if (kind === 'offers' && (row as Offer).okToTell && needsDownPayment(row as Offer)) found.add('noDownPayment')
    if (kind === 'slides') {
      const slide = row as Slide
      const { link } = slide
      if (link.to === 'offer') {
        const offer = parsed.data.offers.find((o) => o.id === link.id)
        if (!same(link, (old as Slide | null)?.link) && (!offer || !canLinkToSlide(offer, today))) found.add('slideOffer')
      } else if (saysNoInterest(slide)) found.add('slideInterest')
      if (slide.picture !== null && !/^\/pictures\/[a-z0-9]+\.(webp|jpg|png)$/.test(slide.picture)) found.add('slidePicture')
    }
  }
  return found.size ? { ok: false, problems: [...found], details: [] } : { ok: true, changed }
}
