import { useState, type ReactNode } from 'react'
import type { Product, Variant } from '../../lib/schema.ts'
import { Button } from '../components/ui/button.tsx'
import { useWords } from './api.tsx'

const STEP = 30

export const nameWithOptions = (product: Pick<Product, 'name'>, variant: Pick<Variant, 'options'>) => [product.name, ...variant.options.map((o) => o.value)].join(', ')

/** 30 rows, then more on asking. */
export function ListRows<T>({ rows, children }: { rows: readonly T[]; children: (row: T) => ReactNode }) {
  const t = useWords('common')
  const [shown, setShown] = useState(STEP)
  return (
    <>
      <ul className="grid gap-3 *:min-w-0">{rows.slice(0, shown).map(children)}</ul>
      {rows.length > shown && <Button onClick={() => setShown(shown + STEP)} className="justify-self-start">{t.showMore}</Button>}
    </>
  )
}
