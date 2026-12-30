import { whatFits, worksWith } from '../../lib/fits.ts'
import { choicesFor, fromLinkOptions, pickVariant } from '../../lib/options.ts'
import type { Product as ProductRow } from '../../lib/schema.ts'
import { catalog, productLink, variantsOf, type PublicVariant } from '../catalog.ts'
import { Notice, Price, SampleMark, Section } from '../components/Bits.tsx'
import type { BarAmount } from '../components/BottomBar.tsx'
import { Pay } from '../components/Pay.tsx'
import { ProductPicture } from '../components/ProductPicture.tsx'
import { Flood, HugeName, Phones } from '../components/Stage.tsx'
import { ShareButton } from '../components/ShareButton.tsx'
import { Choice, Choices, Tick, tray } from '../components/ui/choice.tsx'
import { cn } from '@/lib'
import { useLanguage } from '../language.tsx'
import { bigPhotoOf, creditOf } from '../photos/index.ts'
import { go, Link, useAddress } from '../router.tsx'

function ProductView({ product, variant, variants, onAmount }: { product: ProductRow; variant: PublicVariant; variants: PublicVariant[]; onAmount: (amount: BarAmount) => void }) {
  const { text } = useLanguage()
  const { params } = useAddress()
  const fitting = whatFits(catalog, product.id)
  const worksOn = worksWith(catalog, product.id)
  const photo = bigPhotoOf(product)
  const credit = creditOf(product)
  const plan = catalog.plans.find((p) => p.productId === product.id)
  const asked = params.get('fits')?.split('.') ?? []
  const added = fitting.filter((p) => asked.includes(p.id)).map((p) => p.id)
  const show = (v: PublicVariant, fits: string[]) => go(productLink(product, v, fits), { replace: true })

  return (
    <div className="grid gap-8 *:min-w-0 lg:grid-cols-[5fr_6fr] lg:gap-16">
      <div className="grid content-start gap-4 lg:sticky lg:top-6 lg:self-start">
        {photo ? (
          <div className="@container relative h-76 overflow-clip rounded-[30px] lg:h-[clamp(340px,100svh-450px,600px)]">
            <Flood photo={photo} />
            <HugeName name={product.name} className="show-name absolute inset-0" />
            <div className="show-phone absolute inset-x-0 top-[6%] bottom-[6%]"><Phones drawing="phone" photo={photo} /></div>
          </div>
        ) : (
          <div className="grid place-items-center rounded-[30px] bg-pale py-3 lg:py-12"><ProductPicture product={product} className="size-56 lg:size-88" /></div>
        )}
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-title font-bold">{product.name}</h1>
            <p className="flex flex-wrap items-center gap-2 text-quiet">
              {product.brand}, {text.types[product.type]} {product.sample && <SampleMark />}
            </p>
          </div>
          <ShareButton key={productLink(product, variant, added)} link={productLink(product, variant, added)} title={product.name} />
        </div>
        <div data-price><Price variant={variant} size="text-title" /></div>
        {variant.stock === 'out'
          ? <Notice title={text.outTitle} help={text.outHelp} />
          : <p>{text.stock[variant.stock]}</p>}
        <div className="text-small text-quiet">
          <p>{photo ? text.photos.note : text.drawing}</p>
          {credit && <Link href="/photos" className="inline-flex min-h-12 items-center underline underline-offset-4">{text.photos.credit(credit.by, credit.licence)}</Link>}
        </div>
      </div>

      <div className="grid content-start gap-8 *:min-w-0">
        {choicesFor(product.type, variants).map(({ name, values }) => (
          <Section key={name} title={text.options[name]}>
            <Choices
              label={text.options[name]}
              value={variant.options.find((o) => o.name === name)?.value ?? ''}
              onChange={(value) => show(pickVariant(variants, variant, name, value), added)}
              className={values.length > 1 ? 'grid-cols-2' : undefined}
            >
              {values.map((value) => <Choice key={value} value={value}>{value}</Choice>)}
            </Choices>
          </Section>
        ))}

        {plan && (
          <Section title={text.plan}>
            <ul className="grid list-disc gap-1 pl-5 marker:text-quiet">
              <li>{text.billing[plan.billing]}</li>
              <li>{text.covers(plan.monthsCovered)}</li>
              <li>{text.buyWithin(plan.daysAfterPurchase)}</li>
            </ul>
          </Section>
        )}

        {worksOn.length > 0 && (
          <Section title={text.worksWith}>
            <ul className="flex flex-wrap gap-2">
              {worksOn.map((p) => (
                <li key={p.id}><Link href={productLink(p)} className="flex min-h-12 items-center rounded-card bg-pale px-4 underline underline-offset-4">{p.name}</Link></li>
              ))}
            </ul>
          </Section>
        )}

        {fitting.length > 0 && (
          <Section title={text.fits} aside={text.optional}>
            <div role="group" aria-label={text.fits} className={cn(tray, 'grid gap-2')}>
              {fitting.map((p) => (
                <Tick key={p.id} checked={added.includes(p.id)} onChange={(on) => show(variant, on ? [...added, p.id] : added.filter((id) => id !== p.id))}>
                  <span className="font-medium">{p.name}</span>
                  <Price variant={variantsOf(p.id)[0]!} />
                </Tick>
              ))}
            </div>
          </Section>
        )}

        <Pay product={product} variant={variant} added={fitting.filter((p) => added.includes(p.id))} onAmount={onAmount} />
      </div>
    </div>
  )
}

export function Product({ id, onAmount }: { id: string; onAmount: (amount: BarAmount) => void }) {
  const { text } = useLanguage()
  const { params } = useAddress()
  const product = catalog.products.find((p) => p.id === id)
  const variants = variantsOf(id)
  const variant = fromLinkOptions(variants, params)
  if (!product || !variant) {
    return (
      <div className="grid gap-4">
        <h1>{text.noProduct}</h1>
        <p>{text.noProductHelp}</p>
        <p><Link href="/" className="inline-flex min-h-12 items-center rounded-card bg-ink px-5 font-medium text-white">{text.seeAll}</Link></p>
      </div>
    )
  }
  return <ProductView key={id} product={product} variant={variant} variants={variants} onAmount={onAmount} />
}
