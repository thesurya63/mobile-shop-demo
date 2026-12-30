import { catalog } from '../catalog.ts'
import { useLanguage } from '../language.tsx'
import { Link } from '../router.tsx'
import { SampleMark } from './Bits.tsx'
import { ShopCall } from './ShopCall.tsx'

/** The room at the end keeps it clear of the bottom bar. */
export function Footer() {
  const { text } = useLanguage()
  const { shop } = catalog
  return (
    <footer className="border-t border-ink/10 pt-8 pb-36">
      <div className="mx-auto grid max-w-[1160px] gap-6 px-5 sm:grid-cols-2 lg:grid-cols-4">
        <p className="flex items-center gap-2 self-start text-name font-bold">{shop.name} {shop.sample && <SampleMark />}</p>
        <div><p className="font-semibold">{text.front.address}</p><p className="text-quiet">{shop.address ?? text.askShop}</p></div>
        <div><p className="font-semibold">{text.front.timings}</p><p className="text-quiet">{shop.timings ?? text.askShop}</p></div>
        <div className="grid justify-items-start gap-2">
          <ShopCall />
          <Link href="/photos" className="inline-flex min-h-12 items-center text-small text-quiet underline underline-offset-4">{text.photos.title}</Link>
        </div>
      </div>
    </footer>
  )
}
