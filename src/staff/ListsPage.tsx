import type { ReactNode } from 'react'
import { staffLists, type ListName } from '../../lib/lists.ts'
import type { Offer, Product, Variant } from '../../lib/schema.ts'
import { SampleMark, Section } from '../components/Bits.tsx'
import { date, rupees } from '../format.ts'
import { useLanguage } from '../language.tsx'
import { Link } from '../router.tsx'
import { useStaff, useWords } from './api.tsx'
import { ListRows, nameWithOptions } from './ListRows.tsx'

type Item = { key: string; href: string; name: string; sample: boolean; about?: string; fact: string; more?: string }

const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000)

function List({ name, items, children }: { name: ListName; items: Item[]; children: ReactNode }) {
  return (
    <div id={name} className="scroll-mt-5">
      <Section title={useWords('lists').names[name]} aside={String(items.length)}>
        {items.length === 0 ? children : (
          <ListRows rows={items}>
            {(item) => (
              <li key={item.key}>
                <Link href={item.href} className="press grid min-h-15 gap-x-6 gap-y-1 rounded-card border border-quiet/30 px-4 py-3 hover:border-ink md:grid-cols-[1fr_auto] md:items-center">
                  <span className="min-w-0 font-semibold wrap-anywhere">
                    {item.name} {item.sample && <SampleMark />}
                    {item.about && <span className="block font-normal">{item.about}</span>}
                  </span>
                  <span className="md:text-right">
                    <span className="block">{item.fact}</span>
                    {item.more && <span className="block text-small text-quiet">{item.more}</span>}
                  </span>
                </Link>
              </li>
            )}
          </ListRows>
        )}
      </Section>
    </div>
  )
}

export function ListsPage() {
  const { catalog, today } = useStaff()
  const { text } = useLanguage()
  const t = useWords('lists')
  const found = staffLists(catalog, today)

  // Many offers have the same name, so say what each one is for.
  const worksOn = ({ appliesTo: a, discount, cashback, lenders }: Offer) => {
    const names = a.by === 'family' ? [a.family]
      : a.by === 'types' ? a.types.map((type) => `${a.brand} ${text.types[type]}`)
        : a.by === 'products' ? a.ids.map((id) => catalog.products.find((p) => p.id === id)?.name ?? id)
          : a.ids.map((id) => {
            const v = catalog.variants.find((x) => x.id === id)
            return v ? nameWithOptions({ name: catalog.products.find((p) => p.id === v.productId)?.name ?? v.productId }, v) : id
          })
    const amount = discount ?? cashback
    return [t.worksOn(names[0]!, names.length - 1), ...(amount === null ? [] : [rupees(amount)]), ...lenders].join(', ')
  }
  const offer = (o: Offer, fact: string, more: string): Item => ({ key: o.id, href: `/staff/offers/${o.id}`, name: o.label, sample: o.sample, about: worksOn(o), fact, more })
  const product = ({ product: p, variant: v }: { product: Product; variant: Variant }, fact: string, more?: string): Item => ({ key: v.id, href: `/staff/products/${p.id}`, name: nameWithOptions(p, v), sample: p.sample, fact, more })

  const items: [ListName, Item[]][] = [
    ['endingSoon', found.endingSoon.map((o) => offer(o, t.daysLeft(daysBetween(today, o.end!)), t.ends(date(o.end!, text))))],
    ['ended', found.ended.map((o) => offer(o, t.ended(date(o.end!, text)), t.daysAgo(daysBetween(o.end!, today))))],
    ['notUpdated', found.notUpdated.map((r) => product(r, t.updated(date(r.variant.updatedAt.slice(0, 10), text))))],
    ['oldBrandPrice', found.oldBrandPrice.map((r) => {
      const { amount, source, readOn } = r.variant.brandPrice!
      return product(r, t.brandPrice(rupees(amount), source), (readOn.length === 7 ? t.readIn : t.readOn)(date(readOn, text)))
    })],
    ['noPrice', found.noPrice.map((r) => product(r, t.noPrice))],
  ]

  return (
    <div className="grid gap-8 *:min-w-0">
      <div className="grid gap-4">
        <h1>{t.title}</h1>
        <nav aria-label={t.jump}>
          <ul className="grid gap-2 md:grid-cols-2 lg:grid-cols-3">
            {items.map(([name, rows]) => (
              <li key={name}>
                <a href={`#${name}`} className="press flex min-h-12 items-center justify-between gap-4 rounded-card bg-pale px-4 py-2 hover:underline">
                  <span>{t.names[name]}</span> <span className="text-name font-bold">{rows.length}</span>
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </div>
      {items.map(([name, rows]) => <List key={name} name={name} items={rows}><p className="text-quiet">{t.empty[name]}</p></List>)}
    </div>
  )
}
