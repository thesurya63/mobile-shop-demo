// Dark drawn phones that copy no real product, with soft light behind. For a slide without a photo.
import type { Slide } from '../../lib/schema.ts'

function DarkPhone({ x, y, width = 118, turn = 0, name, back = false }: { x: number; y: number; width?: number; turn?: number; name?: string; back?: boolean }) {
  const height = width * 2.05
  const round = width * 0.19
  const lens = width * 0.13
  return (
    <g transform={`translate(${x} ${y}) rotate(${turn}) translate(${-width / 2} ${-height / 2})`}>
      <rect width={width} height={height} rx={round} fill="url(#night)" stroke="url(#rim)" strokeWidth="2" />
      {back ? (
        [0, 1].map((i) => (
          <g key={i}>
            <circle cx={width * 0.26} cy={width * 0.28 + i * lens * 2.5} r={lens} fill="#111111" stroke="url(#rim)" strokeWidth="1.5" />
            <circle cx={width * 0.23} cy={width * 0.25 + i * lens * 2.5} r={lens * 0.25} fill="#ffffff" fillOpacity="0.6" />
          </g>
        ))
      ) : (
        <>
          <rect x="5" y="5" width={width - 10} height={height - 10} rx={round - 4} fill="#111111" />
          <rect x="5" y="5" width={width - 10} height={height - 10} rx={round - 4} fill="url(#shine)" />
          {name && (
            <text x={width / 2} fill="#ffffff" textAnchor="middle">
              <tspan x={width / 2} y={height * 0.4} fontWeight="500" fontSize={width * 0.15}>{name.split(' ')[0]}</tspan>
              <tspan x={width / 2} y={height * 0.55} fontWeight="700" fontSize={width * 0.34}>{name.split(' ').slice(1).join(' ')}</tspan>
            </text>
          )}
        </>
      )}
    </g>
  )
}

const Light = ({ x = 180, y = 150, wide = 175, tall = 150 }) => <ellipse cx={x} cy={y} rx={wide} ry={tall} fill="url(#glow)" />
const Ground = ({ wide = 130 }) => <ellipse cx="180" cy="283" rx={wide} ry="9" fill="url(#glow)" />

const scenes: Record<Slide['drawing'], (name?: string) => React.ReactNode> = {
  phone: (name) => (
    <>
      <Light />
      <DarkPhone x={222} y={150} turn={12} back />
      <DarkPhone x={158} y={150} turn={-7} name={name} />
    </>
  ),
  phones: (name) => (
    <>
      <Light wide={190} tall={125} />
      <DarkPhone x={72} y={164} width={98} turn={-16} back />
      <DarkPhone x={288} y={164} width={98} turn={16} back />
      <DarkPhone x={180} y={150} width={122} name={name} />
    </>
  ),
  accessories: () => (
    <>
      <Light x={190} />
      {/* A case */}
      <g transform="rotate(-8 120 150)">
        <rect x="66" y="42" width="108" height="220" rx="24" fill="url(#night)" stroke="url(#rim)" strokeWidth="5" />
        <rect x="80" y="56" width="46" height="70" rx="18" fill="#111111" stroke="url(#rim)" strokeWidth="2" />
      </g>
      {/* A charger and its cable */}
      <path d="M262 190v26c0 60-62 66-62 26" fill="none" stroke="#5c5c60" strokeWidth="9" strokeLinecap="round" />
      <path d="M262 190v26c0 60-62 66-62 26" fill="none" stroke="#ffffff" strokeOpacity="0.35" strokeWidth="2" strokeLinecap="round" />
      <path fill="none" d="M243 66v34M281 66v34" stroke="#f4f4f5" strokeOpacity="0.8" strokeWidth="9" strokeLinecap="round" />
      <rect x="214" y="92" width="96" height="102" rx="24" fill="url(#night)" stroke="url(#rim)" strokeWidth="2" />
    </>
  ),
  'phone-side': (name) => (
    <>
      <Light x={236} y={130} wide={150} tall={140} />
      <DarkPhone x={180} y={150} width={126} turn={9} name={name} />
    </>
  ),
}

export function BannerArt({ drawing, name, className }: { drawing: Slide['drawing']; name?: string; className?: string }) {
  return (
    <svg viewBox="0 0 360 300" className={className} aria-hidden="true">
      <Ground />
      {scenes[drawing](name)}
    </svg>
  )
}
