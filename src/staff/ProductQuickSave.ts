import { useEffect, useRef, useState } from 'react'
import { change } from '../../lib/records.ts'
import type { Product, Variant } from '../../lib/schema.ts'
import { useStaff } from './api.tsx'

type Ask = { kind: 'variants'; id: string; part: Partial<Variant> } | { kind: 'products'; id: string; part: Partial<Product> }
export type QuickSave = ReturnType<typeof useQuickSave>

/** One tap saves. Fast taps wait in line, and each one is built on the newest data. */
export function useQuickSave() {
  const { catalog, save } = useStaff()
  const [line, setLine] = useState<(Ask & { done: (message: string | null) => void })[]>([])
  const busy = useRef(false)
  useEffect(() => {
    const [first] = line
    if (!first || busy.current) return
    busy.current = true
    const row = first.kind === 'variants' ? catalog.variants.find((v) => v.id === first.id) : catalog.products.find((p) => p.id === first.id)
    const sent = row ? save([change(first.kind, { ...row, ...first.part } as Product & Variant)]) : Promise.resolve(null)
    void sent.then((message) => {
      busy.current = false
      first.done(message)
      setLine((l) => l.slice(1))
    })
  }, [line, catalog, save])

  return {
    send: (ask: Ask) => new Promise<string | null>((done) => setLine((l) => [...l, { ...ask, done }])),
    /** The row as it will be once the waiting taps are saved. */
    soon: <T extends Product | Variant>(row: T): T => line.reduce((r, a) => (a.id === row.id && (a.kind === 'variants') === 'productId' in row ? { ...r, ...a.part } : r), row),
  }
}
