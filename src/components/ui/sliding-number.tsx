/** An amount whose digits roll to their new place. Screen readers get the plain amount. */
export function SlidingNumber({ value }: { value: string }) {
  const parts = [...value]
  return (
    <span data-amount={value} className="inline-block whitespace-nowrap">
      <span className="sr-only">{value}</span>
      <span aria-hidden="true" className="inline-flex leading-[1.1] tabular-nums">
        {parts.map((part, i) => {
          // Counted from the end, so the last digit stays the last digit when the amount gets longer.
          const key = parts.length - i
          if (!/\d/.test(part)) return <span key={`${key}${part}`}>{part}</span>
          return (
            <span key={key} className="relative inline-block h-[1.1em] overflow-clip">
              <span className="invisible">{part}</span>
              <span
                className="absolute inset-x-0 top-0 grid motion-safe:transition-transform motion-safe:duration-300"
                style={{ transform: `translateY(${-10 * Number(part)}%)` }}
              >
                {Array.from({ length: 10 }, (_, n) => <span key={n} className="h-[1.1em]">{n}</span>)}
              </span>
            </span>
          )
        })}
      </span>
    </span>
  )
}
