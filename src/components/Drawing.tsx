import type { ReactNode } from 'react'
import type { ProductType } from '../../lib/product-types.ts'

// Plain shaded shapes until the shop gives its own photos. They copy no real product:
// a phone is told apart by its model name on the screen, not by its looks.

/** The shading every drawing uses. Placed once on the page. */
export function Shades() {
  return (
    <svg width="0" height="0" className="absolute" aria-hidden="true">
      <defs>
        <linearGradient id="light" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.55" stopColor="#f4f4f5" />
          <stop offset="1" stopColor="#5c5c60" stopOpacity="0.45" />
        </linearGradient>
        <linearGradient id="dark" x1="0" y1="0" x2="0.7" y2="1">
          <stop offset="0" stopColor="#5c5c60" />
          <stop offset="0.6" stopColor="#111111" />
        </linearGradient>
        <linearGradient id="shine" x1="0" y1="0" x2="0.6" y2="0.7">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.3" />
          <stop offset="0.6" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
        {/* For the dark phones on the banner: their body, the light on their edge, and the light behind. */}
        <linearGradient id="night" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#5c5c60" />
          <stop offset="0.45" stopColor="#111111" />
        </linearGradient>
        <linearGradient id="rim" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.95" />
          <stop offset="0.5" stopColor="#ffffff" stopOpacity="0.3" />
          <stop offset="1" stopColor="#ffffff" stopOpacity="0.7" />
        </linearGradient>
        <radialGradient id="glow">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.75" />
          <stop offset="0.45" stopColor="#ffffff" stopOpacity="0.28" />
          <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="floor">
          <stop offset="0" stopColor="#111111" stopOpacity="0.28" />
          <stop offset="1" stopColor="#111111" stopOpacity="0" />
        </radialGradient>
      </defs>
    </svg>
  )
}

const edge = { stroke: '#5c5c60', strokeOpacity: 0.45, strokeWidth: 0.8 }
const Floor = ({ width = 44 }: { width?: number }) => <ellipse cx="60" cy="113" rx={width} ry="6" fill="url(#floor)" />

function Phone({ name }: { name?: string }) {
  const [first, ...rest] = name?.replace(/^(iPhone|Galaxy|Sample Phone) /, '').split(' ') ?? []
  const large = !name || /(\+|Max|Ultra)$/.test(name)
  return (
    <>
      <Floor />
      <g transform={large ? undefined : 'translate(60 112) scale(0.92) translate(-60 -112)'}>
        <g transform="rotate(-9 42 60)">
          <rect x="19" y="12" width="48" height="96" rx="11" fill="url(#light)" {...edge} />
          <circle cx="32" cy="26" r="7" fill="url(#dark)" />
          <circle cx="32" cy="26" r="2.5" fill="#5c5c60" />
        </g>
        <rect x="47" y="8" width="52" height="104" rx="12" fill="url(#light)" {...edge} />
        <rect x="49.5" y="10.5" width="47" height="99" rx="9.5" fill="url(#dark)" />
        <rect x="49.5" y="10.5" width="47" height="99" rx="9.5" fill="url(#shine)" />
        <g fill="#ffffff" textAnchor="middle" fontWeight="700">
          {first && <text x="73" y={rest.length ? 58 : 67} fontSize="19">{first}</text>}
          {rest.map((word, i) => <text key={word} x="73" y={72 + i * 12} fontSize="11.5">{word}</text>)}
        </g>
      </g>
    </>
  )
}

const shapes: Record<Exclude<ProductType, 'phone'>, ReactNode> = {
  watch: (
    <>
      <Floor width={26} />
      <path d="M42 40 47 8h26l5 32zM42 80l5 32h26l5-32z" fill="url(#dark)" />
      <rect x="84" y="54" width="5" height="12" rx="2" fill="#5c5c60" />
      <rect x="33" y="33" width="54" height="54" rx="17" fill="url(#light)" {...edge} />
      <rect x="37.5" y="37.5" width="45" height="45" rx="13" fill="url(#dark)" />
      <path d="M60 47v14l9 6" fill="none" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  tablet: (
    <>
      <Floor />
      <rect x="21" y="10" width="78" height="102" rx="10" fill="url(#light)" {...edge} />
      <rect x="26" y="15" width="68" height="92" rx="6" fill="url(#dark)" />
      <rect x="26" y="15" width="68" height="92" rx="6" fill="url(#shine)" />
    </>
  ),
  computer: (
    <>
      <ellipse cx="60" cy="97" rx="54" ry="5" fill="url(#floor)" />
      <rect x="20" y="24" width="80" height="58" rx="6" fill="url(#light)" {...edge} />
      <rect x="24" y="28" width="72" height="50" rx="3" fill="url(#dark)" />
      <rect x="24" y="28" width="72" height="50" rx="3" fill="url(#shine)" />
      <path d="M8 84h104l-5 9q-1 2-4 2H17q-3 0-4-2z" fill="url(#light)" {...edge} />
      <path d="M50 84h20l-2 3H52z" fill="#5c5c60" />
    </>
  ),
  audio: (
    <>
      <Floor width={38} />
      <path d="M27 72V58a33 33 0 0 1 66 0v14" fill="none" stroke="url(#dark)" strokeWidth="7" strokeLinecap="round" />
      <rect x="16" y="64" width="25" height="42" rx="12" fill="url(#light)" {...edge} />
      <rect x="79" y="64" width="25" height="42" rx="12" fill="url(#light)" {...edge} />
      <rect x="33" y="68" width="9" height="34" rx="4.5" fill="url(#dark)" />
      <rect x="78" y="68" width="9" height="34" rx="4.5" fill="url(#dark)" />
    </>
  ),
  accessory: (
    <>
      <Floor width={38} />
      <path d="M43 74v8c0 28 38 28 38 0V60" fill="none" stroke="#5c5c60" strokeWidth="5" strokeLinecap="round" />
      <path d="M34 14v18M52 14v18" stroke="url(#dark)" strokeWidth="6" strokeLinecap="round" fill="none" />
      <rect x="20" y="28" width="46" height="50" rx="11" fill="url(#light)" {...edge} />
      <rect x="75.5" y="22" width="11" height="16" rx="2" fill="#5c5c60" />
      <rect x="71" y="34" width="20" height="30" rx="6" fill="url(#dark)" />
    </>
  ),
  protection: (
    <>
      <Floor width={32} />
      <path d="M60 8 100 22v32c0 29-18 47-40 57-22-10-40-28-40-57V22z" fill="url(#light)" {...edge} />
      <path d="M60 17 92 28v26c0 23-14 38-32 47-18-9-32-24-32-47V28z" fill="url(#dark)" />
      <path d="m45 58 11 11 21-24" fill="none" stroke="#ffffff" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
}

export function Drawing({ type, name, className }: { type: ProductType; name?: string; className?: string }) {
  return (
    <svg viewBox="8 3 104 117" className={className} aria-hidden="true">
      {type === 'phone' ? <Phone name={name} /> : shapes[type]}
    </svg>
  )
}
