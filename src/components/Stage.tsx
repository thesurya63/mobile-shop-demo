// A phone on show: its own colours over the whole background, its name in huge letters behind it.
// The idea of a huge word behind one product comes from "Smoothie Slider" on motionsites.ai. No code or pictures from there are used.
import type { Slide } from '../../lib/schema.ts'
import type { CSSProperties } from 'react'
import { cn } from '@/lib'

/** The photo's own colours, blurred and lightened. The white is thick enough for dark words over any photo. */
export function Flood({ photo }: { photo: string }) {
  return (
    <div data-scene className="absolute inset-0 overflow-hidden bg-pale">
      <img src={photo} alt="" draggable={false} className="absolute inset-0 size-full scale-150 object-cover blur-[60px] saturate-125" />
      <div className="absolute inset-0 bg-white/50" />
    </div>
  )
}

/** The name in two lines, or in one where there is room. Drawn by CSS, because the real name is always written nearby. */
export function HugeName({ name, className }: { name: string; className?: string }) {
  const [first = '', ...others] = name.split(' ')
  const rest = others.join(' ')
  return (
    <div aria-hidden="true" style={{ '--longest': Math.max(first.length, rest.length, 4), '--all': name.length } as CSSProperties} className={cn('huge-name', className)}>
      <span data-name={first} />
      {rest && <span data-name={rest} />}
    </div>
  )
}

/** Each phone's shift to the side in % of its width, its size, and how far it leans. The last one is in front. */
type Place = [side: number, size: number, lean: number]
const places: Record<Slide['drawing'], Place[]> = {
  phone: [[0, 1, 9]],
  phones: [[-42, 0.82, -10], [42, 0.82, 10], [0, 0.94, 0]],
  'phone-side': [[0, 1, -9]],
  accessories: [[0, 1, 0]],
}

export function Phones({ drawing, photo }: { drawing: Slide['drawing']; photo: string }) {
  return places[drawing].map(([side, size, lean], i) => (
    <img
      key={i}
      data-photo
      src={photo}
      alt=""
      draggable={false}
      style={{ transform: `translate(calc(-50% + ${side}%), -50%) rotate(${lean}deg) scale(${size})` }}
      className="absolute top-1/2 left-1/2 h-full max-w-none drop-shadow-[0_22px_30px_rgb(17_17_17/0.34)]"
    />
  ))
}
