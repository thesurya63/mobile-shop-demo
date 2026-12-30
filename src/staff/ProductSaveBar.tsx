import { useState } from 'react'
import { cn } from '@/lib'
import { Button } from '../components/ui/button.tsx'
import { useStaff, useWords } from './api.tsx'
import { Problem } from './ui.tsx'

/** Stays in reach at the bottom of the screen while there is something to save, above the Saved note. */
export function SaveBar({ faults, unsaved, save }: { faults: string[]; unsaved: string | null; save: () => Promise<void> }) {
  const { note } = useStaff()
  const c = useWords('common')
  const [busy, setBusy] = useState(false)
  return (
    <div className={cn('z-10 grid gap-3 bg-white py-3', unsaved && 'sticky border-t border-quiet/30', note ? 'bottom-24' : 'bottom-0')}>
      <Problem>{faults.length > 0 && <span className="block max-h-[35vh] overflow-y-auto">{faults.map((f, i) => <span key={i} className="block">{f}</span>)}</span>}</Problem>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button
          type="submit"
          look="strong"
          disabled={busy}
          className="min-h-14 min-w-40"
          onClick={async () => {
            setBusy(true)
            await save()
            setBusy(false)
          }}
        >
          {busy ? c.saving : c.save}
        </Button>
        {unsaved && <p className="text-quiet">{unsaved}</p>}
      </div>
    </div>
  )
}
