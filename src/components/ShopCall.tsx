import { Phone } from 'lucide-react'
import { cn } from '@/lib'
import { catalog } from '../catalog.ts'
import { useLanguage } from '../language.tsx'
import { SampleMark } from './Bits.tsx'
import { Button, buttonStyle } from './ui/button.tsx'

export function ShopCall({ className }: { className?: string }) {
  const { text } = useLanguage()
  const { shop } = catalog
  // The sample shop's phone is not a real number, so it must not be called.
  if (shop.sample) return <Button disabled look="outline" className={cn('min-h-14', className)}><Phone className="size-5" aria-hidden="true" />{text.callShop} <SampleMark /></Button>
  return (
    <a href={`tel:${shop.phone.replace(/[^\d+]/g, '')}`} className={cn(buttonStyle({ look: 'strong' }), 'min-h-14', className)}>
      <Phone className="size-5" aria-hidden="true" />{text.callShop}
    </a>
  )
}

/** In the header: a round button on a phone, and the number too on a wide screen. */
export function HeaderCall() {
  const { text } = useLanguage()
  const { shop } = catalog
  const look = 'shrink-0 px-0 md:px-5'
  const inside = <><Phone className="size-5" aria-hidden="true" /><span className="max-md:sr-only">{text.front.callUs}</span></>
  if (shop.sample) return <Button disabled look="outline" className={look}>{inside}</Button>
  return <a href={`tel:${shop.phone.replace(/[^\d+]/g, '')}`} title={shop.phone} className={cn(buttonStyle({ look: 'strong' }), look)}>{inside}</a>
}
