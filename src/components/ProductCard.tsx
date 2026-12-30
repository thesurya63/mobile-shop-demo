import { cn } from '@/lib'
import { cardEmi } from '../../lib/deals.ts'
import { todayInIndia } from '../../lib/offers.ts'
import { lowestPriced } from '../../lib/price.ts'
import type { Found } from '../../lib/search.ts'
import { catalog, productLink, variantsOf } from '../catalog.ts'
import { rupees } from '../format.ts'
import { useLanguage } from '../language.tsx'
import { Link } from '../router.tsx'
import { Approx, Price, SampleMark } from './Bits.tsx'
import { ProductPicture } from './ProductPicture.tsx'

export function ProductCard({ product, variantIds, heading: Heading = 'h3', large = false }: Found & { heading?: 'h2' | 'h3'; large?: boolean }) {
  const { text } = useLanguage()
  const variants = variantsOf(product.id).filter((v) => variantIds.includes(v.id))
  const shown = lowestPriced(variants) ?? variants[0]!
  const stock = variants.every((v) => v.stock === 'out') ? text.stock.out : shown.stock === 'low' ? text.stock.low : null
  const emi = cardEmi(catalog, shown, todayInIndia())
  return (
    <li data-product={product.id} className={cn(large && 'col-span-2 lg:row-span-2', large && product.brand === 'Samsung' && 'lg:col-start-3')}>
      <Link href={productLink(product, shown)} className="group lift flex h-full flex-col rounded-[30px] bg-pale p-4 md:p-5">
        <div className={cn('relative grid place-items-center overflow-hidden', large ? 'aspect-[6/5] lg:aspect-auto lg:min-h-80 lg:flex-1' : 'aspect-square')}>
          <span aria-hidden="true" className={cn('absolute top-1/2 left-1/2 aspect-square h-[92%] -translate-1/2 rounded-full bg-white', large && 'lg:h-auto lg:w-[84%]')} />
          <ProductPicture product={product} className="relative w-[92%]" photoClass="absolute inset-x-[4%] top-[3%] h-[92%] w-[92%]" />
        </div>
        <div className="grid gap-1 pt-3">
          {product.sample && <div><SampleMark /></div>}
          <Heading className="text-name font-bold text-balance group-hover:underline underline-offset-4">{product.name}</Heading>
          <Price variant={shown} from={variants.length > 1} size="text-name" />
          {emi && <p data-card-emi className="mt-1 justify-self-start text-small"><strong className="text-body font-bold">{rupees(emi.amounts.monthly)}</strong> <Approx /> <span className="block">{text.eachMonthFor(emi.amounts.months)}</span></p>}
          {stock && <p className="text-small font-semibold">{stock}</p>}
        </div>
      </Link>
    </li>
  )
}
