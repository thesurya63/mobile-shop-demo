import { useState } from 'react'
import { Download } from 'lucide-react'
import { exportFiles } from '../../lib/csv.ts'
import { Section } from '../components/Bits.tsx'
import { Button } from '../components/ui/button.tsx'
import { useStaff, useWords } from './api.tsx'
import { download } from './UploadFile.ts'

const kinds = ['products', 'offers', 'slides', 'fits', 'plans', 'shop'] as const

export function UploadExport() {
  const { catalog, today } = useStaff()
  const t = useWords('upload')
  const [busy, setBusy] = useState(false)
  const count = (kind: (typeof kinds)[number]) => (kind === 'products' ? catalog.variants.length : kind === 'shop' ? 1 : catalog[kind].length)
  const get = (kind: string) => download(`${kind}-${today}.csv`, exportFiles(catalog)[kind]!)
  return (
    <Section title={t.export}>
      <p>{t.exportHelp} {t.exportAgain}</p>
      <ul className="grid gap-2 md:grid-cols-2 lg:grid-cols-3">
        {kinds.map((kind) => (
          <li key={kind}>
            <Button disabled={count(kind) === 0} onClick={() => get(kind)} aria-label={`${t.download(t.files[kind]!)}, ${t.rows(count(kind))}`} className="min-h-15 w-full justify-between py-2 text-left disabled:text-quiet disabled:no-underline">
              <span><span className="block">{t.files[kind]}</span>{' '}<span className="block text-small text-quiet">{t.rows(count(kind))}</span></span>
              {count(kind) > 0 && <Download className="size-5 shrink-0" aria-hidden="true" />}
            </Button>
          </li>
        ))}
      </ul>
      <div className="grid justify-items-start gap-1.5">
        <Button
          look="strong"
          disabled={busy}
          onClick={async () => {
            setBusy(true)
            for (const kind of kinds.filter(count)) {
              get(kind)
              // Browsers drop downloads that start at the same moment.
              await new Promise((done) => setTimeout(done, 400))
            }
            setBusy(false)
          }}
        >
          {t.downloadAll}
        </Button>
        <p className="text-small text-quiet">{t.downloadAllHelp}</p>
      </div>
    </Section>
  )
}
