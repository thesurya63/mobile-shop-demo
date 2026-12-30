import { Share2 } from 'lucide-react'
import { useState } from 'react'
import { useLanguage } from '../language.tsx'
import { Button } from './ui/button.tsx'

export function ShareButton({ link, title }: { link: string; title: string }) {
  const { language, text } = useLanguage()
  const [result, setResult] = useState<{ link: string; copied: boolean } | null>(null)

  const share = async () => {
    const url = new URL(link, location.origin)
    if (language !== 'en') url.searchParams.set('lang', language)
    if (navigator.share) {
      try {
        await navigator.share({ title, url: url.href })
        return
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return
      }
    }
    try {
      await navigator.clipboard.writeText(url.href)
      setResult({ link: url.href, copied: true })
    } catch {
      setResult({ link: url.href, copied: false })
    }
  }

  return (
    <div>
      <Button onClick={share}><Share2 className="size-5" aria-hidden="true" />{text.share}</Button>
      <p role="status" className="mt-2 text-small empty:hidden">{result && (result.copied ? text.linkCopied : text.copyThis)}</p>
      {result && !result.copied && (
        <input readOnly aria-label={text.copyThis} value={result.link} onFocus={(e) => e.target.select()} className="min-h-12 w-full rounded-card border border-quiet px-3" />
      )}
    </div>
  )
}
