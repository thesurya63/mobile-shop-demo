import { useRef, useState } from 'react'
import { Notice } from '../components/Bits.tsx'
import { buttonStyle } from '../components/ui/button.tsx'
import { Link } from '../router.tsx'
import { useStaff, useWords } from './api.tsx'
import { ProductEdit } from './ProductEdit.tsx'
import { ProductList } from './ProductList.tsx'
import { useQuickSave } from './ProductQuickSave.ts'

export function ProductsPage({ rest }: { rest: string }) {
  const { catalog } = useStaff()
  const c = useWords('common')
  const t = useWords('products')
  // Kept here, so the list looks the same when staff come back to it.
  const [text, setText] = useState('')
  const [most, setMost] = useState(30)
  const opened = useRef<string | null>(null)
  const quick = useQuickSave()

  if (rest === '') return <ProductList text={text} setText={(next) => { setText(next); setMost(30) }} most={most} setMost={setMost} opened={opened} quick={quick} />
  const product = catalog.products.find((p) => p.id === rest)
  if (product || rest === 'new') return <ProductEdit key={rest} product={product ?? null} />
  return (
    <div className="grid max-w-[640px] gap-4">
      <h1>{t.title}</h1>
      <Notice title={t.missing} help={t.missingHelp}><Link href="/staff/products" className={buttonStyle({ look: 'strong' })}>{c.back}</Link></Notice>
    </div>
  )
}
