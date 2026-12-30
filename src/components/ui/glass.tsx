// The glass effect is from cult/ui "Distorted Glass", MIT, Copyright (c) 2023 Jordan-Gilliam.
// Changed here: it is a layer that fills any card, and the bends are wide and smooth, so words stay easy to read. See LICENSES.md.
import { cn } from '@/lib'

/** Bends what is behind the glass. Placed once on the page. */
export function GlassFilter() {
  return (
    <svg width="0" height="0" className="absolute" aria-hidden="true">
      <defs>
        <filter id="fractal-noise-glass" x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency="0.018 0.03" numOctaves="1" result="warp" />
          <feDisplacementMap xChannelSelector="R" yChannelSelector="G" scale="26" in="SourceGraphic" in2="warp" />
        </filter>
      </defs>
    </svg>
  )
}

/** The glass itself. It goes inside a "glass-chosen" or "glass-bar" box, under the words. */
export function Glass({ className }: { className?: string }) {
  return (
    <span data-glass aria-hidden="true" className={cn('pointer-events-none absolute inset-0 -z-1 overflow-hidden rounded-[inherit]', className)}>
      <span className="glass-effect absolute -inset-5" />
      <span className="glass-tint absolute inset-0" />
    </span>
  )
}
