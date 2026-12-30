import type { Product } from '../../lib/schema.ts'
import { cn } from '@/lib'
import { photoOf } from '../photos/index.ts'
import { Drawing } from './Drawing.tsx'

/** A real photo when there is one, or else the drawing. The name is always beside it, so it is silent for screen readers. */
export function ProductPicture({ product, className, photoClass }: { product: Product; className?: string; photoClass?: string }) {
  const photo = photoOf(product)
  if (!photo) return <Drawing type={product.type} name={product.name} className={className} />
  return <img data-photo src={photo} alt="" loading="lazy" decoding="async" draggable={false} className={cn(className, 'object-contain drop-shadow-[0_10px_14px_rgb(17_17_17/0.22)]', photoClass)} />
}
