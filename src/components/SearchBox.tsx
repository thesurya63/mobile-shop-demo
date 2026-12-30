import { Search, X } from 'lucide-react'
import { useId, useState, type KeyboardEvent } from 'react'
import type { Found } from '../../lib/search.ts'
import { cn } from '@/lib'
import { productLink, variantsOf } from '../catalog.ts'
import { useLanguage } from '../language.tsx'
import { go } from '../router.tsx'
import { SampleMark } from './Bits.tsx'

type Props = { value: string; onChange: (value: string) => void; /** True after Enter, false when leaving the box or opening a suggestion. */
  onDone: (entered: boolean) => void; found: Found[] }

/** The list below follows the typing. Suggestions are a shortcut to one product. */
export function SearchBox({ value, onChange, onDone, found }: Props) {
  const { text } = useLanguage()
  const id = useId()
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const suggestions = value.trim() ? found.slice(0, 5) : []
  const showing = open && suggestions.length > 0

  const close = () => {
    setOpen(false)
    setActive(-1)
  }
  const visit = ({ product, variantIds }: Found) => {
    onDone(false)
    go(productLink(product, variantsOf(product.id).find((v) => v.id === variantIds[0])))
  }
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.nativeEvent.isComposing) return
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (!suggestions.length) return
      e.preventDefault()
      setOpen(true)
      const places = suggestions.length + 1 // the last place is the text box itself
      const step = e.key === 'ArrowDown' ? 1 : -1
      setActive((now) => ((now + 1 + step + places) % places) - 1)
    } else if (e.key === 'Enter') {
      const chosen = showing ? suggestions[active] : undefined
      if (chosen) visit(chosen)
      else {
        onDone(true)
        close()
      }
    } else if (e.key === 'Escape' && showing) {
      e.preventDefault()
      close()
    }
  }

  return (
    <div className="relative" onBlur={(e) => {
      if (e.currentTarget.contains(e.relatedTarget)) return
      onDone(false)
      close()
    }}>
      <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2" aria-hidden="true" />
      <input
        type="text"
        role="combobox"
        inputMode="search"
        enterKeyHint="search"
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        aria-label={text.search}
        aria-autocomplete="list"
        aria-expanded={showing}
        aria-controls={`${id}-list`}
        aria-activedescendant={showing && active >= 0 ? `${id}-${active}` : undefined}
        placeholder={text.searchHint}
        value={value}
        onChange={(e) => {
          onChange(e.target.value)
          setOpen(true)
          setActive(-1)
        }}
        onKeyDown={onKeyDown}
        className="min-h-13 w-full rounded-card border border-quiet bg-white pr-14 pl-12 text-body placeholder:text-quiet placeholder:opacity-100"
      />
      {value && (
        <button type="button" aria-label={text.clearSearch} onClick={() => { onChange(''); close() }} className="absolute top-0.5 right-1 grid size-12 place-items-center">
          <X className="size-5" aria-hidden="true" />
        </button>
      )}
      <ul
        id={`${id}-list`}
        role="listbox"
        aria-label={text.suggestions}
        hidden={!showing}
        className="absolute inset-x-0 top-full z-10 mt-2 rounded-track border border-quiet bg-white p-1.5"
      >
        {suggestions.map((item, i) => (
          <li
            key={item.product.id}
            id={`${id}-${i}`}
            role="option"
            aria-selected={i === active}
            onPointerDown={(e) => e.preventDefault()}
            onClick={() => visit(item)}
            className={cn('flex min-h-12 cursor-pointer items-center justify-between gap-3 rounded-card px-4 py-2 hover:bg-pale', i === active && 'bg-pale underline underline-offset-4')}
          >
            {item.product.name}
            {item.product.sample && <SampleMark />}
          </li>
        ))}
      </ul>
    </div>
  )
}
